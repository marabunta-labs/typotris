/**
 * Core Tetris board physics.
 *
 * A Board is a 2D array: board[row][col].
 * null  = empty cell
 * string = filled cell (color hex)
 *
 * Row 0 is the TOP of the board (off-screen spawn zone is above row 0).
 * Row (board.length - 1) is the FLOOR.
 */

import { type Piece } from "./tetris-pieces";

export type Cell = string | null;
export type Board = Cell[][];

export const COLS = 10;

// ── Construction ──────────────────────────────────────────────────────────────

export function createBoard(rows: number): Board {
  return Array.from({ length: rows }, () => Array<Cell>(COLS).fill(null));
}

export function cloneBoard(board: Board): Board {
  return board.map((row) => [...row]);
}

// ── Geometry ──────────────────────────────────────────────────────────────────

/**
 * Absolute [row, col] cells for a piece placed with its origin at (row, col),
 * using the given rotation index.
 */
export function getCells(
  piece: Piece,
  rotation: number,
  row: number,
  col: number
): [number, number][] {
  const rot = ((rotation % piece.rotations.length) + piece.rotations.length) % piece.rotations.length;
  return piece.rotations[rot].map(([dr, dc]) => [row + dr, col + dc]);
}

// ── Collision ─────────────────────────────────────────────────────────────────

/**
 * Returns true if the piece fits at (row, col) with the given rotation:
 * all cells are within bounds and land on empty squares.
 * Cells above the board (r < 0) are allowed during descent.
 */
export function fits(
  board: Board,
  piece: Piece,
  rotation: number,
  row: number,
  col: number
): boolean {
  const rows = board.length;
  return getCells(piece, rotation, row, col).every(([r, c]) => {
    if (c < 0 || c >= COLS) return false;
    if (r >= rows) return false;
    if (r < 0) return true; // above board is fine while spawning
    return board[r][c] === null;
  });
}

// ── Drop ──────────────────────────────────────────────────────────────────────

/**
 * Row of the topmost filled cell in each column, or `board.length` when the whole
 * column is empty.
 *
 * This is all a drop needs to know. A piece starts above the board, so each of its
 * cells travels down its own column and stops just short of the first block it
 * meets from above — never anything deeper, whatever overhangs are down there.
 *
 * Pass `out` to reuse a buffer. The search calls this once per node and then drops
 * seventy candidate placements against it, which is the difference between a few
 * hundred operations per node and a few thousand.
 */
export function topFilled(board: Board, out?: Int32Array): Int32Array {
  const rows = board.length;
  const top = out ?? new Int32Array(COLS);
  for (let c = 0; c < COLS; c++) {
    let r = 0;
    while (r < rows && board[r][c] === null) r++;
    top[c] = r;
  }
  return top;
}

/**
 * Landing row for a piece dropped in `col`, given a `topFilled` profile.
 * Returns -1 when the piece cannot come to rest inside the board.
 */
export function dropOn(
  top: Int32Array,
  rows: number,
  piece: Piece,
  rotation: number,
  col: number
): number {
  const offsets = piece.rotations[
    ((rotation % piece.rotations.length) + piece.rotations.length) % piece.rotations.length
  ];

  let row = Infinity;
  for (let i = 0; i < offsets.length; i++) {
    const c = col + offsets[i][1];
    if (c < 0 || c >= COLS) return -1;
    const limit = top[c] - 1 - offsets[i][0];
    if (limit < row) row = limit;
  }

  // Every cell has to end up on the board. Cells cannot collide: each one sits
  // above the first filled cell in its column, and everything above that is empty.
  for (let i = 0; i < offsets.length; i++) {
    const r = row + offsets[i][0];
    if (r < 0 || r >= rows) return -1;
  }

  return row;
}

/**
 * Simulate dropping a piece from the top of the board in a given column
 * with a given rotation. Returns the landing row (origin row) or -1 if
 * the piece cannot be placed at all (column is blocked from the top).
 */
export function drop(
  board: Board,
  piece: Piece,
  rotation: number,
  col: number
): number {
  return dropOn(topFilled(board), board.length, piece, rotation, col);
}

// ── Placement ─────────────────────────────────────────────────────────────────

/** Place a piece on the board (mutates). */
export function place(
  board: Board,
  piece: Piece,
  rotation: number,
  row: number,
  col: number
): void {
  for (const [r, c] of getCells(piece, rotation, row, col)) {
    board[r][c] = piece.color;
  }
}

// ── Line clears ───────────────────────────────────────────────────────────────

/**
 * Find and clear all complete rows. Returns the indices (pre-clear) of cleared
 * rows, sorted ascending. The board is mutated: cleared rows are removed and
 * empty rows are prepended at the top.
 */
export function clearLines(board: Board): number[] {
  // Find every complete row first, then rebuild.
  //
  // Removing rows one at a time as they are found reports the wrong indices: each
  // removal shifts everything above it down, so later rows are reported at their
  // shifted position rather than where they actually were. Clearing three rows
  // could come back as [16, 16, 17] instead of [14, 15, 17], which silently
  // corrupts anything that reasons about which rows went.
  const full: number[] = [];
  for (let r = 0; r < board.length; r++) {
    if (board[r].every((c) => c !== null)) full.push(r);
  }
  if (full.length === 0) return [];

  const fullSet = new Set(full);
  const kept = board.filter((_, r) => !fullSet.has(r));

  board.length = 0;
  for (let i = 0; i < full.length; i++) board.push(Array<Cell>(COLS).fill(null));
  for (const row of kept) board.push(row);

  return full; // original indices, ascending
}

// ── Helpers ───────────────────────────────────────────────────────────────────

/**
 * Bounding box of a rotation: { minR, maxR, minC, maxC, height, width }
 */
export function bbox(piece: Piece, rotation: number) {
  const rot = ((rotation % piece.rotations.length) + piece.rotations.length) % piece.rotations.length;
  const offsets = piece.rotations[rot];
  const rows = offsets.map(([r]) => r);
  const cols = offsets.map(([, c]) => c);
  const minR = Math.min(...rows);
  const maxR = Math.max(...rows);
  const minC = Math.min(...cols);
  const maxC = Math.max(...cols);
  return { minR, maxR, minC, maxC, height: maxR - minR + 1, width: maxC - minC + 1 };
}

/**
 * Column heights: for each column, the number of filled rows counted from
 * the bottom up (i.e. the height of the stack in that column).
 */
export function columnHeights(board: Board): number[] {
  const rows = board.length;
  return Array.from({ length: COLS }, (_, c) => {
    for (let r = 0; r < rows; r++) {
      if (board[r][c] !== null) return rows - r;
    }
    return 0;
  });
}
