/**
 * Typotris solver — turns a message into a playable sequence of piece drops.
 *
 * Two modes, selectable by the caller:
 *
 *   "stencil"  Pure gravity. Every enclosed counter is tied to the outside with
 *              a hairline bridge so nothing floats. Letters pick up a 1-cell
 *              break, like stencil lettering. No line clears. Solved on demand.
 *
 *   "clears"   Pixel-perfect letters. Floating blocks are produced the only way
 *              Tetris allows: build them on a sacrificial row, then complete that
 *              row so it clears. A line clear shifts the rows above straight
 *              down without applying gravity, so the block stays put and ends up
 *              hanging over a gap.
 *
 *              This mode does not search. Every character was solved once, offline,
 *              as a self-contained unit that stands on a whole row and leaves a
 *              whole row behind, so a message is assembled by stacking units and
 *              offsetting their drops. See recipes.ts, and unit-layout.ts for why
 *              the units stack. The search that produced them is in builder-unit.ts
 *              and is only ever run by scripts/gen-recipes.ts.
 */

import {
  buildTargetGrid, settleRepairs,
  GAP, FILL, BOARD_COLS, CHAR_H,
  type BuildMode, type PixelGrid,
} from "./pixel-font";
import {
  createBoard, cloneBoard, place, clearLines, type Board, COLS,
} from "./tetris-board";
import { buildByGravity, type Placement } from "./builder";
import { solveFromRecipes } from "./recipes";
import { type Piece } from "./tetris-pieces";

export type { BuildMode };

// ── Types ─────────────────────────────────────────────────────────────────────

export interface GameMove {
  piece: Piece;
  rotation: number;
  col: number;
  landRow: number;
  cells: [number, number][];
  /** Rows cleared right after this piece landed (always empty in stencil mode). */
  clearedRows: number[];
}

export interface SolveResult {
  moves: GameMove[];
  totalRows: number;
  mode: BuildMode;
  ok: boolean;
  /** Mandatory cells left empty. 0 means the message renders exactly. */
  unfilled: number;
  /** Cells sacrificed to keep the picture buildable (stencil mode only). */
  stencilCells: [number, number][];
  /** Missing bricks in the dividers, the price of exact glyphs (clears mode only). */
  notches: number;
  target: PixelGrid;
}

// ── Deterministic RNG ─────────────────────────────────────────────────────────

function mulberry32(seed: number) {
  let s = seed >>> 0;
  return function rng() {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashText(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

// ── Entry point ───────────────────────────────────────────────────────────────

export function solve(
  text: string,
  mode: BuildMode = "stencil",
  seed = 0
): SolveResult {
  const trimmed = text.trim().toUpperCase();

  if (!trimmed) {
    const empty = buildTargetGrid(" ");
    return {
      moves: [], totalRows: empty.totalRows, mode, ok: true,
      unfilled: 0, stencilCells: [], notches: 0, target: empty.grid,
    };
  }

  if (mode === "clears") {
    // Precomputed. One recipe per character, stacked and replayed: no search, no
    // waiting, and the same message always comes out the same way.
    const r = solveFromRecipes(trimmed);
    if (r?.ok) {
      return {
        moves: r.moves,
        totalRows: r.totalRows,
        mode,
        ok: true,
        unfilled: 0,
        stencilCells: [],
        notches: r.notches,
        target: r.target,
      };
    }
    // Fall through to the gravity build rather than show an empty board. This only
    // happens for a character with no recipe, which the generator does not allow.
  }

  // Stencil mode, and the fallback when clears scheduling fails.
  const fresh = buildTargetGrid(trimmed);
  const built = stencilBuild(
    fresh.grid, fresh.totalRows, fresh.charSlices,
    hashText(trimmed) ^ (seed * 0x9e3779b9)
  );

  return {
    moves: built.placements.map((p) => ({ ...p, clearedRows: [] })),
    totalRows: fresh.totalRows,
    mode: "stencil",
    ok: built.ok,
    unfilled: built.unfilled,
    stencilCells: built.bridges,
    notches: 0,
    target: built.grid,
  };
}

/**
 * Stencil build, one character at a time.
 *
 * Solving the whole message as a single tiling problem does not scale. Parity only
 * becomes visible when the search reaches the top, so a mismatch anywhere forces
 * it to unwind the entire message, and multi-character messages take minutes.
 *
 * The layout already contains the fix. Characters are separated by solid rows, so
 * every character block stands on a full platform. That makes each block an
 * independent problem: ten rows, nine columns, roughly twenty pieces. Solve them
 * bottom-up with the ceiling pinned to the top of the current block and the search
 * stays small, and a failure is local instead of global.
 *
 * Parity is handled per block for the same reason. A block whose cell count is not
 * a multiple of four can never be tiled, so cells are nicked from the outer border
 * column until it is. The nick lands on the frame around the glyph rather than the
 * glyph itself.
 *
 * One-cell bridges through letters like B and 8 leave a throat a single column
 * wide. Pieces crossing it consume cells on both sides and strand both, which no
 * static check catches, so a failed block is retried with the bridge widened.
 */
function stencilBuild(
  raw: PixelGrid,
  totalRows: number,
  charSlices: { charIndex: number; startRow: number }[],
  seed: number
): {
  placements: Placement[];
  grid: PixelGrid;
  bridges: [number, number][];
  ok: boolean;
  unfilled: number;
} {
  // Each block owns its nine letter rows plus the solid row beneath them, and the
  // topmost one takes the cap as well, so the message finishes on a whole line.
  const topChar = Math.min(...charSlices.map((s) => s.startRow));
  const stages = charSlices
    .map((s) => ({
      top: s.startRow === topChar ? s.startRow - 1 : s.startRow,
      bottom: s.startRow + CHAR_H,
    }))
    .sort((a, b) => b.top - a.top); // bottom of the board first

  let best: {
    placements: Placement[]; grid: PixelGrid;
    bridges: [number, number][]; ok: boolean; unfilled: number;
  } | null = null;

  const SPILL = 4; // rows a block may borrow from the block above

  for (let widen = 0; widen <= 2; widen++) {
    const grid: PixelGrid = raw.map((row) => [...row]);
    const bridges = settleRepairs(grid, totalRows);

    for (let i = 0; i < Math.min(widen, bridges.length); i++) {
      const [r, c] = bridges[i];
      for (const nc of [c + 1, c - 1]) {
        if (nc > 0 && nc < BOARD_COLS && grid[r][nc] === GAP) {
          grid[r][nc] = FILL;
          bridges.push([r, nc]);
          break;
        }
      }
    }
    if (widen > 0) bridges.push(...settleRepairs(grid, totalRows));

    // Build block by block from the floor up, backtracking a whole block at a
    // time when one turns out to be impossible.
    //
    // The spill that gives a block its parity slack is also a hazard: it can fill
    // the columns of the row above that offered the only support, stranding the
    // cells between them. Nothing inside the failing block can fix that, because
    // the damage was done by the block below. So on failure the previous block is
    // rebuilt with different randomisation, which lands its spill elsewhere.
    const board = createBoard(totalRows);
    const placements: Placement[] = [];
    const snapshots: { board: Board; count: number }[] = [];
    const attempts = new Array(stages.length).fill(0);

    const MAX_PER_STAGE = 5;
    let i = 0;
    let totalBuilds = 0;

    while (i < stages.length && totalBuilds < 120) {
      if (!snapshots[i]) {
        snapshots[i] = { board: cloneBoard(board), count: placements.length };
      }

      const st = stages[i];
      const rng = mulberry32(
        seed ^ (widen * 0x85ebca6b) ^ (st.top * 0x27d4eb2d) ^ (attempts[i] * 0x165667b1)
      );
      totalBuilds++;

      // The topmost block spills into the flex region, where the leftovers are on
      // show, so it is given one row rather than four and only handed more if it
      // cannot manage. Everything below spills into the next character's rows, where
      // the cells are part of the picture anyway and nobody sees the difference.
      const isTop = i === stages.length - 1;
      const spill = isTop ? 1 + Math.min(attempts[i], SPILL - 1) : SPILL;

      const res = buildByGravity(grid, totalRows, {
        rng, board,
        pivotTop: st.top,
        ceilingRow: Math.max(0, st.top - spill),
        budget: 12_000,
      });

      if (res.ok) {
        placements.push(...res.placements);
        i++;
        continue;
      }

      // Roll this block back and try again, or step back a block.
      attempts[i]++;
      const snap = snapshots[i];
      restore(board, snap.board);
      placements.length = snap.count;

      if (attempts[i] >= MAX_PER_STAGE) {
        attempts[i] = 0;
        snapshots[i] = undefined as unknown as { board: Board; count: number };
        i--;
        if (i < 0) break;
        attempts[i]++;
        const prev = snapshots[i];
        restore(board, prev.board);
        placements.length = prev.count;
      }
    }

    const unfilled = countUnfilledCells(board, grid, totalRows);
    if (unfilled === 0) {
      return { placements, grid, bridges, ok: true, unfilled: 0 };
    }
    if (!best || unfilled < best.unfilled) {
      best = { placements, grid, bridges, ok: false, unfilled };
    }
  }

  return best!;
}

/** Copy `from` into `into` in place, so held references stay valid. */
function restore(into: Board, from: Board): void {
  for (let r = 0; r < from.length; r++)
    for (let c = 0; c < COLS; c++) into[r][c] = from[r][c];
}

function countUnfilledCells(board: Board, grid: PixelGrid, totalRows: number): number {
  let n = 0;
  for (let r = 0; r < totalRows; r++)
    for (let c = 0; c < COLS; c++)
      if (grid[r][c] === FILL && board[r][c] === null) n++;
  return n;
}

// ── Verification ──────────────────────────────────────────────────────────────

/**
 * Replay the moves on a fresh board with real physics and compare against the
 * target. This is the check that matters: a build only counts if the simulated
 * end state has every FILL cell filled and every GAP cell empty.
 */
export function verify(result: SolveResult): {
  ok: boolean;
  missing: [number, number][];
  overfilled: [number, number][];
  clears: number;
  board: Board;
} {
  const { moves, totalRows, target } = result;
  const board = createBoard(totalRows);
  let clears = 0;

  for (const m of moves) {
    place(board, m.piece, m.rotation, m.landRow, m.col);
    clears += clearLines(board).length;
  }

  const missing: [number, number][] = [];
  const overfilled: [number, number][] = [];
  for (let r = 0; r < totalRows; r++) {
    for (let c = 0; c < COLS; c++) {
      const filled = board[r][c] !== null;
      if (target[r][c] === FILL && !filled) missing.push([r, c]);
      if (target[r][c] === GAP && filled) overfilled.push([r, c]);
    }
  }

  return {
    ok: missing.length === 0 && overfilled.length === 0,
    missing, overfilled, clears, board,
  };
}
