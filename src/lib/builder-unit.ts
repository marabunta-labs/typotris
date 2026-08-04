/**
 * Unit builder — the offline search that turns one character into a recipe.
 *
 * This never runs in the browser. It runs once, from `scripts/gen-recipes.ts`, and
 * its output is baked into `recipes.generated.ts`. At runtime the recipes are only
 * concatenated.
 *
 * ── What it produces ─────────────────────────────────────────────────────────
 *
 * A list of drops, each stored as an offset from the row the unit stands on. See
 * unit-layout.ts for why offsets from that row are enough to replay a recipe at any
 * height.
 *
 * ── How a row is built ───────────────────────────────────────────────────────
 *
 * Bottom-up, one row of the picture at a time, with two strategies per row.
 *
 * A clearing band handles rows gravity cannot: build four rows, keep one, complete
 * the other three so they clear. One column is left open the whole way down the
 * band and a vertical I closes it, completing all three throwaway rows at once. Its
 * fourth cell lands in the row being kept, which is the point: the open column is
 * chosen where the row wants a block, so the surviving cell is exactly the one no
 * other piece could reach. If the row has to hang over a gap, the fourth row of the
 * band goes underneath it as a platform and is cleared away from under it.
 *
 * Plain gravity handles the separator rows, which are solid and rest on a solid row.
 * It costs three pieces instead of ten, and switching a row between the two
 * strategies moves the clear count by three, which is how the unit's arithmetic is
 * closed. See `directCandidates`.
 *
 * ── The carry ────────────────────────────────────────────────────────────────
 *
 * The search places whole pieces, so each row has to account for a multiple of four
 * cells. It rarely does, so a row deliberately places one to three cells into the
 * row above, taken from cells that row wants filled. Bands drop their carry four
 * rows up, where the three clears bring it down to land directly above the row that
 * placed it.
 *
 * The unit's last row must carry nothing, or the recipe would leave blocks above the
 * unit and stop being stackable. That closes automatically: the total is a multiple
 * of four by construction, so whatever is left for the last carry is 0 mod 4, and a
 * carry is never more than three.
 */

import { GAP, FILL, BOARD_COLS, type PixelGrid } from "./pixel-font";
import {
  createBoard, cloneBoard, drop, place, clearLines, type Board,
} from "./tetris-board";
import { PIECES, getPiece } from "./tetris-pieces";
import { buildByGravity } from "./builder";
import { WORKSPACE_ROWS, solidRow } from "./unit-layout";

const I_PIECE = getPiece("I");
const I_VERTICAL = 1; // [[0,0],[1,0],[2,0],[3,0]] — origin is the top cell
const BAND = 4;

/** Search nodes a single row attempt gets, doubling on every retry of that row. */
const BASE_BUDGET = 1_200;

/** Carry placements tried per row before the row is considered stuck. */
const CARRY_CHOICES = 3;

/**
 * How much the search is charged for reusing a piece within one row.
 *
 * Cosmetic, and it earns its keep. Filling a row means four cells in a line and a flat
 * I does that in one piece, so with no charge at all the straight-edged characters come
 * out as almost nothing but I pieces. A few points spreads the work across the set.
 * Much more than this and the search starts refusing the piece a row actually needs and
 * spends its budget backtracking to it.
 */
const VARIETY = 6;

/** Colour used for the pre-filled base row. Never leaves the generator. */
const BASE_COLOR = "#2a2a2a";

/** One drop, as an offset from the row the unit stands on. */
export interface RelMove {
  /** Index into PIECES. */
  p: number;
  rotation: number;
  col: number;
  /** landRow − baseRow. Always negative: the unit is above its base. */
  d: number;
}

export interface UnitBuild {
  moves: RelMove[];
  clears: number;
}

export interface UnitOptions {
  /** The unit's rows, top to bottom. */
  rows: PixelGrid;
  /** True for the plinth, which stands on the board floor instead of a solid row. */
  onFloor: boolean;
  /** Rows (indices into `rows`) to build with plain gravity instead of a band. */
  direct: Set<number>;
  seed: number;
  /** Search nodes before giving up on the whole unit. */
  budget?: number;
  /** Diagnostics for the generator. Never set in the browser. */
  trace?: (msg: string) => void;
}

function mulberry32(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ── Entry point ───────────────────────────────────────────────────────────────

export function buildUnit(opts: UnitOptions): UnitBuild | null {
  const N = opts.rows.length;
  const H = WORKSPACE_ROWS + N + (opts.onFloor ? 0 : 1);

  // The row the unit stands on. For the plinth that is the floor, which is not a
  // row, so the offsets are taken from the first position past the bottom.
  const base = opts.onFloor ? H : H - 1;
  const topRow = base - N;

  // The finished picture on the mini board: empty headroom, the unit, and the row it
  // stands on. Everything the recipe must leave empty is GAP here, which is what the
  // final check leans on.
  const ft: PixelGrid = Array.from({ length: H }, () =>
    new Array<number>(BOARD_COLS).fill(GAP)
  );
  for (let i = 0; i < N; i++) ft[topRow + i] = [...opts.rows[i]];
  if (!opts.onFloor) ft[base] = solidRow();

  const board = createBoard(H);
  if (!opts.onFloor) {
    for (let c = 0; c < BOARD_COLS; c++) {
      if (ft[base][c] === FILL) board[base][c] = BASE_COLOR;
    }
  }

  const moves: RelMove[] = [];
  const work = { nodes: 0, budget: opts.budget ?? 400_000 };
  let clears = 0;

  // Bottom-up, backtracking a whole row at a time.
  const order: number[] = [];
  for (let i = N - 1; i >= 0; i--) order.push(i);

  const snapBoard = new Map<number, Board>();
  const snapMoves = new Map<number, number>();
  const snapClears = new Map<number, number>();
  const attempts = new Map<number, number>();

  const MAX_PER_ROW = 3;
  let at = 0;
  let steps = 0;

  while (at < order.length && steps < order.length * MAX_PER_ROW * 4) {
    steps++;
    if (work.nodes > work.budget) return null;

    const i = order[at];
    if (!snapBoard.has(i)) {
      snapBoard.set(i, cloneBoard(board));
      snapMoves.set(i, moves.length);
      snapClears.set(i, clears);
    }

    const tries = attempts.get(i) ?? 0;

    // Out of attempts on this row. Undo the row below and let it come out
    // differently: what usually blocks a row is where the row below left its carry,
    // and nothing this row can do will change that.
    if (tries >= MAX_PER_ROW) {
      attempts.set(i, 0);
      snapBoard.delete(i);
      at--;
      if (at < 0) return null;
      const prev = order[at];
      restore(board, snapBoard.get(prev)!);
      moves.length = snapMoves.get(prev)!;
      clears = snapClears.get(prev)!;
      attempts.set(prev, (attempts.get(prev) ?? 0) + 1);
      continue;
    }
    const used = buildRow(
      board, ft, H, base, topRow + i,
      i === 0,
      opts.direct.has(i),
      opts.direct.has(i - 1),
      opts.seed ^ (i * 0x9e3779b9) ^ (tries * 0x85ebca6b),
      // A row that works usually works within a few dozen nodes: the choice that
      // matters is which column is left open, not how long the tiling is searched
      // for. So the first pass keeps every attempt short and gets through all the
      // columns cheaply, and only a row that defeats all of them is given room.
      BASE_BUDGET << tries,
      // Retries move the carry along. What blocks a row is nearly always where the
      // row below left its carry, so a retry that only reshuffles the tiling search
      // walks into the same wall; moving the carry changes the problem.
      tries,
      moves, work
    );

    opts.trace?.(
      `row ${String(i).padStart(2)}  ${opts.direct.has(i) ? "direct" : "band  "}  ` +
      `try ${tries}  ${used === null ? "fail" : `ok +${used} clears`}  ` +
      `nodes ${work.nodes}  ` +
      board
        .slice(Math.max(0, topRow + i - 2), base)
        .map((row) => row.map((c) => (c ? "#" : ".")).join(""))
        .join(" ")
    );

    if (used !== null) {
      clears += used;
      at++;
      continue;
    }

    restore(board, snapBoard.get(i)!);
    moves.length = snapMoves.get(i)!;
    clears = snapClears.get(i)!;
    attempts.set(i, tries + 1);
  }

  if (at < order.length) return null;

  // The whole point of a unit: the picture is exact and nothing is left over
  // anywhere else on the board, so the next unit starts from a known surface.
  for (let r = 0; r < H; r++) {
    for (let c = 0; c < BOARD_COLS; c++) {
      const want = ft[r][c] === FILL;
      const got = board[r][c] !== null;
      if (want !== got) return null;
    }
  }

  return { moves, clears };
}

// ── One row ───────────────────────────────────────────────────────────────────

/** Clears used, or null when the row could not be built. */
function buildRow(
  board: Board,
  ft: PixelGrid,
  H: number,
  base: number,
  R: number,
  isTop: boolean,
  direct: boolean,
  aboveDirect: boolean,
  seed: number,
  budget: number,
  carryShift: number,
  moves: RelMove[],
  work: { nodes: number; budget: number }
): number | null {
  const snapshot = cloneBoard(board);
  const mark = moves.length;

  // The row below may have handed over enough to finish this row outright. Then there
  // is nothing to build and nothing to clear: it is already part of the picture.
  let short = false;
  for (let c = 0; c < BOARD_COLS && !short; c++) {
    if (ft[R][c] === FILL && board[R][c] === null) short = true;
  }
  if (!short) return 0;

  const attempt = (fn: () => boolean): boolean => {
    if (fn()) return true;
    restore(board, snapshot);
    moves.length = mark;
    return false;
  };

  if (direct) {
    const carryAt = R - 1;
    const carryNeeded = shortfall(board, stageDirect(ft, H, R, []), H);
    if (isTop && carryNeeded !== 0) return null;

    for (let k = 0; k < CARRY_CHOICES; k++) {
      const rotate = k + carryShift * CARRY_CHOICES;
      const carry = chooseCarry(
        board, ft, H, R, carryAt, -1, carryNeeded, rotate, aboveDirect
      );
      if (!carry) break;


      const done = attempt(() => {
        const stage = stageDirect(ft, H, R, carry);
        const res = buildByGravity(stage, H, {
          rng: mulberry32(seed ^ (k * 0x27d4eb2d)),
          board,
          pivotTop: Math.max(0, carryAt),
          ceilingRow: Math.max(0, carryAt),
          budget,
          variety: VARIETY,
          scanDepth: 4,
        });
        work.nodes += res.nodes;
        if (!res.ok) return false;
        for (const p of res.placements) {
          moves.push({ p: PIECES.indexOf(p.piece), rotation: p.rotation, col: p.col, d: p.landRow - base });
        }
        return true;
      });
      if (done) return 0;
    }
    return null;
  }

  const carryAt = R - BAND;
  const prefer = needsPlatform(ft, R, H);

  for (const platform of prefer ? [true, false] : [false, true]) {
    // A channel has to be open in the row being kept, so columns the row below
    // handed over are out.
    for (const w of channels(ft, R, H).filter((c) => board[R][c] === null)) {
      if (work.nodes > work.budget) return null;
      // Size the carry from what is actually missing: the row below already
      // dropped its own carry in here, so the row's cell count is the wrong number
      // to reason from.
      const carryNeeded = shortfall(board, stageBand(ft, H, R, platform, w, []), H);
      if (isTop && carryNeeded !== 0) continue;

      for (let k = 0; k < CARRY_CHOICES; k++) {
        const rotate = k + carryShift * CARRY_CHOICES;
        const carry = chooseCarry(
          board, ft, H, R, carryAt, w, carryNeeded, rotate, aboveDirect
        );
        if (!carry) break;

        const done = attempt(() =>
          tryBand(
            board, ft, H, base, R, platform, w, carry, budget,
            mulberry32(seed ^ (w * 0x85ebca6b) ^ (k * 0x27d4eb2d)),
            moves, work
          )
        );
        if (done) return BAND - 1;
      }
    }
  }

  return null;
}

function tryBand(
  board: Board,
  ft: PixelGrid,
  H: number,
  base: number,
  R: number,
  platform: boolean,
  w: number,
  carry: number[],
  budget: number,
  rng: () => number,
  moves: RelMove[],
  work: { nodes: number; budget: number }
): boolean {
  const top = R - BAND + 1;
  const stage = stageBand(ft, H, R, platform, w, carry);

  const res = buildByGravity(stage, H, {
    rng, board,
    pivotTop: Math.max(0, top - 1),
    ceilingRow: Math.max(0, top - 1),
    budget,
    variety: VARIETY,
    // The band is five rows tall and everything under it is finished, so there is
    // nothing deeper for the feasibility check to find.
    scanDepth: 8,
  });
  work.nodes += res.nodes;
  if (!res.ok) return false;

  for (const p of res.placements) {
    moves.push({ p: PIECES.indexOf(p.piece), rotation: p.rotation, col: p.col, d: p.landRow - base });
  }

  // Close the channel. The vertical I spans the whole band, so its origin sits on
  // the band's top row.
  const landRow = drop(board, I_PIECE, I_VERTICAL, w);
  if (landRow !== top) return false;

  place(board, I_PIECE, I_VERTICAL, landRow, w);
  const clearedRows = clearLines(board);

  // Three of the four band rows must go, and the row being kept must not be one.
  const kept = platform ? R - 1 : R;
  if (clearedRows.length !== BAND - 1) return false;
  if (clearedRows.includes(kept)) return false;

  moves.push({ p: PIECES.indexOf(I_PIECE), rotation: I_VERTICAL, col: w, d: landRow - base });
  return true;
}

// ── Stages ────────────────────────────────────────────────────────────────────

/**
 * The band, as the board must look the instant before the closing I lands.
 *
 * With a platform the kept row sits second from the bottom, so clearing the row
 * beneath drops it onto the stack and leaves it hanging over whatever gaps are down
 * there. Without one the kept row is the bottom of the band and stays put, with
 * three throwaway rows above it.
 *
 * The channel column is left open in every band row: the closing piece supplies it.
 */
function stageBand(
  ft: PixelGrid,
  H: number,
  R: number,
  platform: boolean,
  w: number,
  carry: number[]
): PixelGrid {
  const C = settled(ft, H, R);

  const filler = () => {
    const f = new Array<number>(BOARD_COLS).fill(FILL);
    f[w] = GAP;
    return f;
  };
  const kept = () => {
    const k = [...ft[R]];
    k[w] = GAP; // the closing piece supplies this cell
    return k;
  };

  if (platform) {
    C[R] = filler();        // cleared out from under the row above it
    C[R - 1] = kept();
    C[R - 2] = filler();
    C[R - 3] = filler();
  } else {
    C[R] = kept();
    C[R - 1] = filler();
    C[R - 2] = filler();
    C[R - 3] = filler();
  }

  const carryAt = R - BAND;
  if (carryAt >= 0) for (const c of carry) if (c !== w) C[carryAt][c] = FILL;

  return C;
}

/** One row built by plain gravity, with its carry in the row directly above. */
function stageDirect(ft: PixelGrid, H: number, R: number, carry: number[]): PixelGrid {
  const C = settled(ft, H, R);
  C[R] = [...ft[R]];
  if (R - 1 >= 0) for (const c of carry) C[R - 1][c] = FILL;
  return C;
}

/**
 * A blank stage with everything below row R copied from the picture.
 *
 * GAP means "nothing may come to rest here", which is what keeps pieces out of the
 * headroom and out of the rail shaft below the unit.
 */
function settled(ft: PixelGrid, H: number, R: number): PixelGrid {
  const C: PixelGrid = Array.from({ length: H }, () =>
    new Array<number>(BOARD_COLS).fill(GAP)
  );
  for (let r = R + 1; r < H; r++) C[r] = [...ft[r]];
  return C;
}

/** Cells the stage wants that the board has not got yet, mod 4. */
function shortfall(board: Board, stage: PixelGrid, H: number): number {
  let missing = 0;
  for (let r = 0; r < H; r++)
    for (let c = 0; c < BOARD_COLS; c++)
      if (stage[r][c] === FILL && board[r][c] === null) missing++;
  return (4 - (missing % 4)) % 4;
}

// ── Analysis ──────────────────────────────────────────────────────────────────

/** Does this row hold a cell with a gap directly beneath it? */
function needsPlatform(ft: PixelGrid, R: number, H: number): boolean {
  if (R + 1 >= H) return false; // the floor holds it up
  for (let c = 0; c < BOARD_COLS; c++) {
    if (ft[R][c] === FILL && ft[R + 1][c] !== FILL) return true;
  }
  return false;
}

/**
 * Columns that can serve as the band's open channel, best first.
 *
 * The closing I leaves one cell in the kept row, so the column has to be a cell
 * that row wants filled, and it needs something beneath the band to stop the piece
 * at the right height.
 *
 * Isolated cells come first: they are the ones nothing else can reach, so handing
 * them to the closing piece is the whole point.
 */
function channels(ft: PixelGrid, R: number, H: number): number[] {
  const row = ft[R];
  const onFloor = R + 1 >= H;
  const below = onFloor ? null : ft[R + 1];

  const isolated: number[] = [];
  const rest: number[] = [];

  for (let c = 0; c < BOARD_COLS; c++) {
    if (row[c] !== FILL) continue;
    if (!onFloor && below![c] !== FILL) continue; // nothing to land on

    const leftGap = c === 0 || row[c - 1] !== FILL;
    const rightGap = c === BOARD_COLS - 1 || row[c + 1] !== FILL;
    if (leftGap && rightGap) isolated.push(c); else rest.push(c);
  }

  return [...isolated, ...rest];
}

/**
 * Pick exactly `need` cells for the carry row.
 *
 * A carry cell has to be one the row it lands on wants filled, so it is still part
 * of the picture, and it must not sit in the column that row wants to leave open,
 * which would cost it its closing piece.
 *
 * The last part is not a preference. A row with only two or three cells in it, the
 * bar at the bottom of an I for instance, can have every one of them taken by the
 * carry, and then there is no column left to close and the row is unbuildable. So
 * one channel is always kept clear, and if that cannot be done the caller has to
 * find another way to fill this row instead.
 */
function chooseCarry(
  board: Board,
  ft: PixelGrid,
  H: number,
  R: number,
  carryAt: number,
  w: number,
  need: number,
  rotate: number,
  aboveDirect: boolean
): number[] | null {
  if (need === 0) return [];
  if (carryAt < 0) return null;

  // A band's carry is dropped four rows up and the three clears bring it down to
  // the row directly above R, which is where it has to be a cell of the picture.
  const lands = R - 1;
  if (lands < 0) return null;
  const above = ft[lands];

  // Filling the row above outright is the one case where taking every column is
  // fine: a finished row needs no channel, because there is nothing left to close.
  // Sparse rows depend on this. The crossbar of an A is three cells wide, and any
  // row beneath it that is three short of a piece has nowhere else to put them.
  const free: number[] = [];
  for (let c = 0; c < BOARD_COLS; c++) {
    if (above[c] === FILL && board[lands][c] === null) free.push(c);
  }
  if (need === free.length) return free;

  const nextChannels = channels(ft, lands, H);
  const risky = new Set(nextChannels);

  const safe: number[] = [];
  const spare: number[] = [];
  for (let c = 0; c < BOARD_COLS; c++) {
    if (c === w) continue;
    if (above[c] !== FILL) continue;
    if (risky.has(c)) spare.push(c); else safe.push(c);
  }

  // Leave the row above at least one column to close with.
  const usable = Math.max(0, nextChannels.length - 1);
  const pool = [...safe, ...spare.slice(0, usable)];
  if (pool.length < need) return null;

  // Walk the rotations from here, taking the first choice the row above can live
  // with. Where the carry lands decides whether that row is buildable at all, and
  // by the time it turns out not to be, this row is already committed.
  for (let attempt = 0; attempt < pool.length; attempt++) {
    const start = (rotate + attempt) % pool.length;
    const picked: number[] = [];
    for (let i = 0; i < pool.length && picked.length < need; i++) {
      picked.push(pool[(start + i) % pool.length]);
    }
    if (picked.length !== need) return null;

    // Taking every channel would leave the row above nothing to close with.
    if (nextChannels.length && nextChannels.every((c) => picked.includes(c))) continue;
    if (aboveDirect && !leavesTileableRow(above, picked)) continue;
    return picked;
  }

  return null;
}

/**
 * Would this carry leave the row above in a state gravity can finish?
 *
 * A row built by gravity is two rows deep, so each unbroken run of cells has to be
 * closed on its own and a run of length L needs (−L mod 4) cells above it, with only
 * three cells of carry to go round. Carry cells break the row into runs as surely as
 * gaps do, so where they land decides whether the row can be tiled: one cell dropped
 * in the middle of a nine-cell row splits it into three and five, which want one
 * cell and three, and four is one too many.
 */
function leavesTileableRow(above: number[], carry: number[]): boolean {
  const taken = new Set(carry);
  let needAbove = 0;
  let run = 0;
  for (let c = 0; c <= BOARD_COLS; c++) {
    const open = c < BOARD_COLS && above[c] === FILL && !taken.has(c);
    if (open) { run++; continue; }
    if (run) needAbove += (4 - (run % 4)) % 4;
    run = 0;
  }
  return needAbove <= 3;
}

// ── Helpers ───────────────────────────────────────────────────────────────────

/** Copy in place, so references held elsewhere stay valid. */
function restore(into: Board, from: Board): void {
  for (let r = 0; r < from.length; r++)
    for (let c = 0; c < BOARD_COLS; c++) into[r][c] = from[r][c];
}
