/**
 * Gravity builder — the shared engine both modes use.
 *
 * Given a target grid, produce the sequence of piece drops that fills every
 * FILL cell and leaves every GAP cell empty, using nothing but real Tetris
 * physics: pieces fall straight down and rest on what is already there.
 *
 * ── Why a plain greedy is not enough ─────────────────────────────────────────
 *
 * Filling the lowest cell with whatever piece scores best paints the search into
 * corners: it leaves 1-cell notches with a gap on either side and a gap above,
 * which no tetromino can reach. The fix is a depth-first search that can undo a
 * placement and try another.
 *
 * ── The search ───────────────────────────────────────────────────────────────
 *
 * At every step the pivot is the lowest, then leftmost, empty FILL cell. The next
 * piece must cover the pivot. That single rule keeps the frontier tight, keeps
 * the branching factor at a handful of candidates, and makes the search order
 * naturally bottom-up.
 *
 * Two rules prune the tree, and both are sound — neither can discard a reachable
 * solution:
 *
 *   No piece may cover a GAP cell.
 *     A GAP is part of a letter. Covering it destroys the message.
 *
 *   No placement may bury an empty FILL cell.
 *     A piece descends as a rigid body, so each of its cells travels straight
 *     down its own column. Once any block sits above an empty cell in the same
 *     column, nothing can ever reach that cell again. So burying one is always
 *     a dead end, never a detour.
 *
 * The pivot rule is also complete: support in Tetris only ever comes from below,
 * and every row below the pivot is already settled, so no piece placed later can
 * change whether the pivot is reachable now.
 */

import { GAP, FILL, FLEX, type PixelGrid } from "./pixel-font";
import {
  createBoard, dropOn, topFilled, getCells, place, type Board, COLS,
} from "./tetris-board";
import { PIECES, type Piece } from "./tetris-pieces";

export interface Placement {
  piece: Piece;
  rotation: number;
  col: number;
  landRow: number;
  cells: [number, number][];
}

export interface BuildOptions {
  /** Deterministic shuffling, so replays differ but the picture does not. */
  rng: () => number;
  /** Search node budget before giving up. */
  budget?: number;
  /** Highest row a piece may occupy. Pieces may not rest above this. */
  ceilingRow?: number;
  /**
   * Highest row this pass is responsible for filling. Cells above it are left to
   * a later pass, but pieces may still poke up there.
   *
   * The gap between `ceilingRow` and `pivotTop` is what lets a block be solved on
   * its own. A block rarely holds an exact multiple of four cells, so the last
   * piece has to stick out into the block above; without that slack every block
   * boundary would be a parity dead end.
   */
  pivotTop?: number;
  /** Board to continue building on. A fresh empty board is used if omitted. */
  board?: Board;
  /**
   * How much to charge for reusing a piece this pass has already used.
   *
   * Purely about how the result looks; see the scoring in `search`. Zero leaves the
   * old behaviour, which builds straight-edged characters almost entirely out of I
   * pieces. The recipe generator uses a few points.
   */
  variety?: number;
  /**
   * How many rows below `pivotTop` the feasibility check needs to look at.
   *
   * The check floods the pockets of cells still waiting to be filled, and by
   * default it sweeps to the floor. When the caller already knows everything below
   * a certain depth is finished, as the row builder does, that sweep is pure waste
   * repeated on every node: for a ten-character message it walks about four hundred
   * settled cells each time.
   */
  scanDepth?: number;
}

export interface BuildResult {
  placements: Placement[];
  board: Board;
  ok: boolean;
  /** FILL cells still empty. 0 when the picture is exact. */
  unfilled: number;
  nodes: number;
}

// ── Public entry ──────────────────────────────────────────────────────────────

export function buildByGravity(
  target: PixelGrid,
  totalRows: number,
  opts: BuildOptions
): BuildResult {
  const board = opts.board ?? createBoard(totalRows);
  const budget = opts.budget ?? 400_000;
  const ceilingRow = opts.ceilingRow ?? 0;
  const pivotTop = opts.pivotTop ?? ceilingRow;
  const placements: Placement[] = [];
  const state = {
    nodes: 0,
    budget,
    // How many of each piece this pass has placed, kept up to date as the search
    // places and takes back. See the `variety` term in the scoring below.
    used: new Int32Array(PIECES.length),
    variety: opts.variety ?? 0,
  };

  const scanTo = opts.scanDepth === undefined
    ? totalRows
    : Math.min(totalRows, pivotTop + opts.scanDepth);

  // When the ceiling sits on the top row this pass owns, nothing can poke out above
  // it, and the feasibility check has to be that much stricter. See `feasible`.
  const sealed = ceilingRow >= pivotTop;

  const ok = search(
    board, target, totalRows, ceilingRow, pivotTop, scanTo, sealed,
    placements, opts.rng, state
  );

  return {
    placements,
    board,
    ok,
    unfilled: countUnfilled(board, target, totalRows, pivotTop),
    nodes: state.nodes,
  };
}

// ── Depth-first search ────────────────────────────────────────────────────────

function search(
  board: Board,
  target: PixelGrid,
  totalRows: number,
  ceilingRow: number,
  pivotTop: number,
  scanTo: number,
  sealed: boolean,
  out: Placement[],
  rng: () => number,
  state: SearchState
): boolean {
  if (state.nodes++ > state.budget) return false;

  const pivot = findPivot(board, target, totalRows, pivotTop);
  if (!pivot) return true; // this pass has filled everything it owns

  const candidates = candidatesCovering(board, target, totalRows, ceilingRow, pivot);
  if (candidates.length === 0) return false;

  // Prefer placements that waste no flex cells and sit low, and lean against pieces
  // this pass has already leaned on.
  //
  // The last part is only about how it looks. Filling a whole row means four cells in
  // a line, and a flat I does that in one piece, so left alone the search builds the
  // straight-edged characters — I, T, the exclamation mark — almost entirely out of
  // I pieces, and it reads as a stack of planks rather than a game. Charging a small
  // amount for repeating a piece spreads the work across the set without touching
  // which placements are legal: the pivot rule still decides what is possible, this
  // only reorders what gets tried first.
  for (const c of candidates) {
    c.score =
      -c.flexCovered * 50 +
      c.rowSum +
      -state.used[c.pieceIndex] * state.variety +
      rng() * 6;
  }
  candidates.sort((a, b) => b.score - a.score);

  for (const cand of candidates) {
    place(board, cand.piece, cand.rotation, cand.landRow, cand.col);
    state.used[cand.pieceIndex]++;
    out.push(cand);

    if (
      feasible(board, target, scanTo, pivotTop, sealed) &&
      search(
        board, target, totalRows, ceilingRow, pivotTop, scanTo, sealed,
        out, rng, state
      )
    ) return true;

    out.pop();
    state.used[cand.pieceIndex]--;
    unplace(board, cand);
  }

  return false;
}

interface SearchState {
  nodes: number;
  budget: number;
  used: Int32Array;
  variety: number;
}

/**
 * Cheap proof that the rest of the board is already hopeless.
 *
 * Every piece covers exactly four cells, and a piece can only occupy cells that
 * are empty and connected to each other. So take each connected pocket of cells
 * still waiting to be filled: if the pocket is made purely of mandatory cells and
 * its size is not a multiple of four, no set of pieces can ever finish it.
 *
 * Pockets that include a flex cell are exempt, because flex cells may be left
 * empty and can absorb any remainder.
 *
 * This prune is what makes the search practical. Without it the narrow one-column
 * channels in letters like O send it into deep dead ends before it notices.
 */
// Reused across calls. This check runs on every node of the search, and building a
// fresh two-dimensional array of flags each time was dominating the cost: hundreds
// of thousands of allocations per message, all of them garbage immediately. A flat
// buffer stamped with a generation counter needs no allocation and no clearing.
let seenBuf = new Int32Array(0);
let seenGen = 0;

function feasible(
  board: Board,
  target: PixelGrid,
  scanTo: number,
  pivotTop: number,
  sealed: boolean
): boolean {
  const need = scanTo * COLS;
  if (seenBuf.length < need) seenBuf = new Int32Array(need);
  const seen = seenBuf;
  const gen = ++seenGen;

  for (let r0 = pivotTop; r0 < scanTo; r0++) {
    for (let c0 = 0; c0 < COLS; c0++) {
      if (seen[r0 * COLS + c0] === gen) continue;
      if (board[r0][c0] !== null) continue;
      const t0 = target[r0][c0];
      if (t0 !== FILL && t0 !== FLEX) continue;

      // Flood the pocket of empty, fillable cells.
      let size = 0;
      let hasFlex = false;
      let touchesTop = false;
      const stack: number[] = [r0 * COLS + c0];
      seen[r0 * COLS + c0] = gen;

      while (stack.length) {
        const idx = stack.pop()!;
        const r = (idx / COLS) | 0;
        const c = idx - r * COLS;
        size++;
        if (target[r][c] === FLEX) hasFlex = true;
        if (r === pivotTop) touchesTop = true;

        for (let d = 0; d < 4; d++) {
          const nr = r + (d === 0 ? 1 : d === 1 ? -1 : 0);
          const nc = c + (d === 2 ? 1 : d === 3 ? -1 : 0);
          if (nr < pivotTop || nr >= scanTo || nc < 0 || nc >= COLS) continue;
          const ni = nr * COLS + nc;
          if (seen[ni] === gen || board[nr][nc] !== null) continue;
          const t = target[nr][nc];
          if (t !== FILL && t !== FLEX) continue;
          seen[ni] = gen;
          stack.push(ni);
        }
      }

      // A pocket reaching the top of this pass can be finished by a piece that
      // sticks out above it, and a pocket holding a flex cell can leave the
      // remainder empty. Neither is bound by the multiple-of-four rule.
      //
      // Unless the ceiling is right there. Then nothing can poke out and the rule
      // applies to the top row like any other, which matters a great deal: a band
      // puts its carry on exactly that row, and without this the search cannot see
      // that a carry cell has just been walled off until it has explored everything
      // underneath it. Measured on the letter A: fails after 900,000 nodes with the
      // exemption, succeeds in a few thousand without it.
      if (!hasFlex && (sealed || !touchesTop) && size % 4 !== 0) return false;
    }
  }

  return true;
}

// ── Candidate generation ──────────────────────────────────────────────────────

interface Candidate extends Placement {
  pieceIndex: number;
  flexCovered: number;
  rowSum: number;
  score: number;
}

// Reused across calls, like `seenBuf` below: one profile per node, shared by every
// candidate placement generated from it.
const topBuf = new Int32Array(COLS);

function candidatesCovering(
  board: Board,
  target: PixelGrid,
  totalRows: number,
  ceilingRow: number,
  pivot: [number, number]
): Candidate[] {
  const [pr, pc] = pivot;
  const out: Candidate[] = [];
  const top = topFilled(board, topBuf);

  for (let pieceIndex = 0; pieceIndex < PIECES.length; pieceIndex++) {
    const piece = PIECES[pieceIndex];
    for (let rot = 0; rot < piece.rotations.length; rot++) {
      const offsets = piece.rotations[rot];
      let minDc = Infinity, maxDc = -Infinity;
      for (const [, dc] of offsets) {
        if (dc < minDc) minDc = dc;
        if (dc > maxDc) maxDc = dc;
      }

      // The piece has to cover the pivot, so only a handful of columns can work:
      // one per distinct horizontal offset. Deriving them beats scanning all ten.
      const cols = new Set<number>();
      for (const [, dc] of offsets) {
        const col = pc - dc;
        if (col >= -minDc && col < COLS - maxDc) cols.add(col);
      }

      for (const col of cols) {
        const landRow = dropOn(top, board.length, piece, rot, col);
        if (landRow < 0) continue;

        const cells = getCells(piece, rot, landRow, col);

        let coversPivot = false;
        let legal = true;
        let flexCovered = 0;
        let rowSum = 0;

        for (const [r, c] of cells) {
          if (r < ceilingRow || r >= totalRows || c < 0 || c >= COLS) { legal = false; break; }
          if (board[r][c] !== null) { legal = false; break; }
          const t = target[r][c];
          if (t === GAP) { legal = false; break; }   // would erase a letter
          if (t === FLEX) flexCovered++;
          if (r === pr && c === pc) coversPivot = true;
          rowSum += r;
        }
        if (!legal || !coversPivot) continue;
        if (buries(board, target, totalRows, cells)) continue;

        out.push({
          piece, pieceIndex, rotation: rot, col, landRow, cells,
          flexCovered, rowSum, score: 0,
        });
      }
    }
  }

  return out;
}

// ── Rules ─────────────────────────────────────────────────────────────────────

/**
 * Would this placement leave an empty FILL cell with a block above it in the
 * same column? Such a cell is unreachable forever, so the placement is a dead
 * end. Only the columns the piece occupies can change.
 */
function buries(
  board: Board,
  target: PixelGrid,
  totalRows: number,
  cells: [number, number][]
): boolean {
  const byCol = new Map<number, number>(); // column -> topmost row of the piece
  for (const [r, c] of cells) {
    const cur = byCol.get(c);
    if (cur === undefined || r < cur) byCol.set(c, r);
  }

  for (const [c, top] of byCol) {
    for (let r = top + 1; r < totalRows; r++) {
      if (board[r][c] !== null) continue;
      if (target[r][c] !== FILL) continue;
      // is this cell part of the piece itself?
      let isPiece = false;
      for (const [cr, cc] of cells) if (cr === r && cc === c) { isPiece = true; break; }
      if (!isPiece) return true;
    }
  }

  return false;
}

// ── Helpers ───────────────────────────────────────────────────────────────────

/** Lowest, then leftmost, empty FILL cell this pass is responsible for. */
function findPivot(
  board: Board,
  target: PixelGrid,
  totalRows: number,
  pivotTop: number
): [number, number] | null {
  for (let r = totalRows - 1; r >= pivotTop; r--) {
    for (let c = 0; c < COLS; c++) {
      if (target[r][c] === FILL && board[r][c] === null) return [r, c];
    }
  }
  return null;
}

function countUnfilled(
  board: Board,
  target: PixelGrid,
  totalRows: number,
  ceilingRow: number
): number {
  let n = 0;
  for (let r = ceilingRow; r < totalRows; r++)
    for (let c = 0; c < COLS; c++)
      if (target[r][c] === FILL && board[r][c] === null) n++;
  return n;
}

function unplace(board: Board, p: Placement): void {
  for (const [r, c] of p.cells) board[r][c] = null;
}
