/**
 * Pixel font — single source of truth for letter shapes.
 *
 * Convention: 0 = GAP (the letter shape), 1 = BLOCK (filled by tetris pieces)
 * Each letter is CHAR_W x CHAR_H, centered in a 10-column board with 1-col
 * border on each side (so letters are 8 wide).
 *
 * The full board column width is BOARD_COLS = 10.
 */

export const BOARD_COLS = 10;
export const CHAR_W = 8;   // letter occupies columns 1..8
export const CHAR_H = 9;   // rows per character
/**
 * Separator rows between characters.
 *
 * Two, not one, and the reason is the seam rather than the spacing. A row rarely
 * holds a multiple of four cells, so its last piece leaves a carry of one to three
 * cells in the row above, and for a character's top row that lands in the separator.
 * With a single separator the parity of the whole chain is fixed by the glyph's row
 * counts and there is nothing to steer: if the carry lands in the column the next
 * band needs open, that character cannot start. A second separator row gives the
 * chain somewhere to absorb the remainder.
 */
export const SEP_H = 2;

/**
 * RAIL_COL is permanently EMPTY.
 *
 * This is a hard physical requirement, not decoration: in Tetris a row with all
 * 10 columns filled is immediately cleared. So a target grid containing any
 * complete row can never be a final resting state. Reserving one always-empty
 * column guarantees no row can ever complete, which makes the whole picture a
 * stable final state and removes the need for line clears entirely.
 *
 * Visually it reads as the open column a player leaves while waiting for an
 * I-piece. Letters live in columns 1..8, column 9 is the right border, so the
 * rail never touches a letter (font column 0 is always filled).
 */
export const RAIL_COL = 0;

/**
 * Measured note, so the idea is not retried blindly: widening the rail to two
 * columns looks like it should help the clears builder, because it gives the rail
 * horizontal access and removes the one-wide filled strip in column 1. It was
 * tried and it is worse: 4 of 41 characters versus 12. Letters lose their border
 * column, so row cell counts change and most rows stop satisfying the band parity
 * condition. Whatever the fix is, it is not this.
 */
export const RAIL_COLS = [0] as const;

export function isRail(c: number): boolean {
  return c === RAIL_COL;
}

/** First column a letter may use. */
export const LETTER_COL = 1;

/**
 * Rows at the top of the board that are "don't care" (FLEX).
 *
 * Every tetromino covers exactly 4 cells and no lines ever clear, so the number
 * of cells we must fill has to be a multiple of 4. Message sizes are arbitrary,
 * so we need slack somewhere. These top rows may be filled or left empty as the
 * solver needs, absorbing the remainder. They sit above the message, so leftover
 * blocks there just look like the top of the stack.
 */
export const FLEX_ROWS = 6;

// Target cell values
export const GAP  = 0; // must stay EMPTY (letter shape, rail)
export const FILL = 1; // must be FILLED by a block
export const FLEX = 2; // may be either (top region only)

export type PixelGrid = number[][]; // [row][col], values: GAP | FILL | FLEX

// ── Helpers ──────────────────────────────────────────────────────────────────
// W = whole row filled, _ = whole row empty (neither used in letters, kept for
// readability when designing). Letters use inline arrays.


// ── Font data ─────────────────────────────────────────────────────────────────
// Each entry: 9 rows × 8 cols. Col 0 and col 7 are the border (almost always 1).
// Columns 1-6 form the letter body.
//
// shorthand: B=[1,1,1,1,1,1,1,1] (border/full row), kept inline for compactness

const FONT: Record<string, PixelGrid> = {
  A: [
    [1,1,0,0,0,0,1,1],
    [1,0,1,1,1,1,0,1],
    [1,0,1,1,1,1,0,1],
    [1,0,1,1,1,1,0,1],
    [1,0,0,0,0,0,0,1],
    [1,0,1,1,1,1,0,1],
    [1,0,1,1,1,1,0,1],
    [1,0,1,1,1,1,0,1],
    [1,0,1,1,1,1,0,1],
  ],
  B: [
    [1,0,0,0,0,0,1,1],
    [1,0,1,1,1,1,0,1],
    [1,0,1,1,1,1,0,1],
    [1,0,1,1,1,1,0,1],
    [1,0,0,0,0,0,1,1],
    [1,0,1,1,1,1,0,1],
    [1,0,1,1,1,1,0,1],
    [1,0,1,1,1,1,0,1],
    [1,0,0,0,0,0,1,1],
  ],
  C: [
    [1,1,0,0,0,0,0,1],
    [1,0,1,1,1,1,1,1],
    [1,0,1,1,1,1,1,1],
    [1,0,1,1,1,1,1,1],
    [1,0,1,1,1,1,1,1],
    [1,0,1,1,1,1,1,1],
    [1,0,1,1,1,1,1,1],
    [1,0,1,1,1,1,1,1],
    [1,1,0,0,0,0,0,1],
  ],
  D: [
    [1,0,0,0,0,0,1,1],
    [1,0,1,1,1,1,0,1],
    [1,0,1,1,1,1,0,1],
    [1,0,1,1,1,1,0,1],
    [1,0,1,1,1,1,0,1],
    [1,0,1,1,1,1,0,1],
    [1,0,1,1,1,1,0,1],
    [1,0,1,1,1,1,0,1],
    [1,0,0,0,0,0,1,1],
  ],
  E: [
    [1,0,0,0,0,0,0,1],
    [1,0,1,1,1,1,1,1],
    [1,0,1,1,1,1,1,1],
    [1,0,1,1,1,1,1,1],
    [1,0,0,0,0,1,1,1],
    [1,0,1,1,1,1,1,1],
    [1,0,1,1,1,1,1,1],
    [1,0,1,1,1,1,1,1],
    [1,0,0,0,0,0,0,1],
  ],
  F: [
    [1,0,0,0,0,0,0,1],
    [1,0,1,1,1,1,1,1],
    [1,0,1,1,1,1,1,1],
    [1,0,1,1,1,1,1,1],
    [1,0,0,0,0,1,1,1],
    [1,0,1,1,1,1,1,1],
    [1,0,1,1,1,1,1,1],
    [1,0,1,1,1,1,1,1],
    [1,0,1,1,1,1,1,1],
  ],
  G: [
    [1,1,0,0,0,0,0,1],
    [1,0,1,1,1,1,1,1],
    [1,0,1,1,1,1,1,1],
    [1,0,1,1,1,1,1,1],
    [1,0,1,1,0,0,0,1],
    [1,0,1,1,1,1,0,1],
    [1,0,1,1,1,1,0,1],
    [1,0,1,1,1,1,0,1],
    [1,1,0,0,0,0,0,1],
  ],
  H: [
    [1,0,1,1,1,1,0,1],
    [1,0,1,1,1,1,0,1],
    [1,0,1,1,1,1,0,1],
    [1,0,1,1,1,1,0,1],
    [1,0,0,0,0,0,0,1],
    [1,0,1,1,1,1,0,1],
    [1,0,1,1,1,1,0,1],
    [1,0,1,1,1,1,0,1],
    [1,0,1,1,1,1,0,1],
  ],
  I: [
    [1,0,0,0,0,0,0,1],
    [1,1,1,1,0,1,1,1],
    [1,1,1,1,0,1,1,1],
    [1,1,1,1,0,1,1,1],
    [1,1,1,1,0,1,1,1],
    [1,1,1,1,0,1,1,1],
    [1,1,1,1,0,1,1,1],
    [1,1,1,1,0,1,1,1],
    [1,0,0,0,0,0,0,1],
  ],
  J: [
    [1,1,0,0,0,0,0,1],
    [1,1,1,1,1,0,1,1],
    [1,1,1,1,1,0,1,1],
    [1,1,1,1,1,0,1,1],
    [1,1,1,1,1,0,1,1],
    [1,0,1,1,1,0,1,1],
    [1,0,1,1,1,0,1,1],
    [1,0,1,1,1,0,1,1],
    [1,1,0,0,0,1,1,1],
  ],
  K: [
    [1,0,1,1,1,0,1,1],
    [1,0,1,1,0,1,1,1],
    [1,0,1,0,1,1,1,1],
    [1,0,0,1,1,1,1,1],
    [1,0,0,1,1,1,1,1],
    [1,0,1,0,1,1,1,1],
    [1,0,1,1,0,1,1,1],
    [1,0,1,1,1,0,1,1],
    [1,0,1,1,1,1,0,1],
  ],
  L: [
    [1,0,1,1,1,1,1,1],
    [1,0,1,1,1,1,1,1],
    [1,0,1,1,1,1,1,1],
    [1,0,1,1,1,1,1,1],
    [1,0,1,1,1,1,1,1],
    [1,0,1,1,1,1,1,1],
    [1,0,1,1,1,1,1,1],
    [1,0,1,1,1,1,1,1],
    [1,0,0,0,0,0,0,1],
  ],
  M: [
    [1,0,1,1,1,1,0,1],
    [1,0,0,1,1,0,0,1],
    [1,0,1,0,0,1,0,1],
    [1,0,1,1,1,1,0,1],
    [1,0,1,1,1,1,0,1],
    [1,0,1,1,1,1,0,1],
    [1,0,1,1,1,1,0,1],
    [1,0,1,1,1,1,0,1],
    [1,0,1,1,1,1,0,1],
  ],
  N: [
    [1,0,1,1,1,1,0,1],
    [1,0,0,1,1,1,0,1],
    [1,0,0,1,1,1,0,1],
    [1,0,1,0,1,1,0,1],
    [1,0,1,1,0,1,0,1],
    [1,0,1,1,0,1,0,1],
    [1,0,1,1,1,0,0,1],
    [1,0,1,1,1,0,0,1],
    [1,0,1,1,1,1,0,1],
  ],
  O: [
    [1,1,0,0,0,0,1,1],
    [1,0,1,1,1,1,0,1],
    [1,0,1,1,1,1,0,1],
    [1,0,1,1,1,1,0,1],
    [1,0,1,1,1,1,0,1],
    [1,0,1,1,1,1,0,1],
    [1,0,1,1,1,1,0,1],
    [1,0,1,1,1,1,0,1],
    [1,1,0,0,0,0,1,1],
  ],
  P: [
    [1,0,0,0,0,0,1,1],
    [1,0,1,1,1,1,0,1],
    [1,0,1,1,1,1,0,1],
    [1,0,1,1,1,1,0,1],
    [1,0,0,0,0,0,1,1],
    [1,0,1,1,1,1,1,1],
    [1,0,1,1,1,1,1,1],
    [1,0,1,1,1,1,1,1],
    [1,0,1,1,1,1,1,1],
  ],
  Q: [
    [1,1,0,0,0,0,1,1],
    [1,0,1,1,1,1,0,1],
    [1,0,1,1,1,1,0,1],
    [1,0,1,1,1,1,0,1],
    [1,0,1,1,1,1,0,1],
    [1,0,1,1,0,1,0,1],
    [1,0,1,0,1,1,0,1],
    [1,0,1,1,1,1,0,1],
    [1,1,0,0,0,0,1,0],
  ],
  R: [
    [1,0,0,0,0,0,1,1],
    [1,0,1,1,1,1,0,1],
    [1,0,1,1,1,1,0,1],
    [1,0,1,1,1,1,0,1],
    [1,0,0,0,0,0,1,1],
    [1,0,1,0,1,1,1,1],
    [1,0,1,1,0,1,1,1],
    [1,0,1,1,1,0,1,1],
    [1,0,1,1,1,1,0,1],
  ],
  S: [
    [1,1,0,0,0,0,0,1],
    [1,0,1,1,1,1,1,1],
    [1,0,1,1,1,1,1,1],
    [1,0,1,1,1,1,1,1],
    [1,1,0,0,0,0,1,1],
    [1,1,1,1,1,1,0,1],
    [1,1,1,1,1,1,0,1],
    [1,1,1,1,1,1,0,1],
    [1,0,0,0,0,0,1,1],
  ],
  T: [
    [1,0,0,0,0,0,0,1],
    [1,1,1,1,0,1,1,1],
    [1,1,1,1,0,1,1,1],
    [1,1,1,1,0,1,1,1],
    [1,1,1,1,0,1,1,1],
    [1,1,1,1,0,1,1,1],
    [1,1,1,1,0,1,1,1],
    [1,1,1,1,0,1,1,1],
    [1,1,1,1,0,1,1,1],
  ],
  U: [
    [1,0,1,1,1,1,0,1],
    [1,0,1,1,1,1,0,1],
    [1,0,1,1,1,1,0,1],
    [1,0,1,1,1,1,0,1],
    [1,0,1,1,1,1,0,1],
    [1,0,1,1,1,1,0,1],
    [1,0,1,1,1,1,0,1],
    [1,0,1,1,1,1,0,1],
    [1,1,0,0,0,0,1,1],
  ],
  V: [
    [1,0,1,1,1,1,0,1],
    [1,0,1,1,1,1,0,1],
    [1,0,1,1,1,1,0,1],
    [1,0,1,1,1,1,0,1],
    [1,0,1,1,1,1,0,1],
    [1,1,0,1,1,0,1,1],
    [1,1,0,1,1,0,1,1],
    [1,1,1,0,0,1,1,1],
    [1,1,1,0,0,1,1,1],
  ],
  W: [
    [1,0,1,1,1,1,0,1],
    [1,0,1,1,1,1,0,1],
    [1,0,1,1,1,1,0,1],
    [1,0,1,1,1,1,0,1],
    [1,0,1,0,0,1,0,1],
    [1,0,1,0,0,1,0,1],
    [1,0,0,1,1,0,0,1],
    [1,0,0,1,1,0,0,1],
    [1,0,1,1,1,1,0,1],
  ],
  X: [
    [1,0,1,1,1,1,0,1],
    [1,0,1,1,1,1,0,1],
    [1,1,0,1,1,0,1,1],
    [1,1,0,1,1,0,1,1],
    [1,1,1,0,0,1,1,1],
    [1,1,0,1,1,0,1,1],
    [1,1,0,1,1,0,1,1],
    [1,0,1,1,1,1,0,1],
    [1,0,1,1,1,1,0,1],
  ],
  Y: [
    [1,0,1,1,1,1,0,1],
    [1,0,1,1,1,1,0,1],
    [1,1,0,1,1,0,1,1],
    [1,1,0,1,1,0,1,1],
    [1,1,1,0,0,1,1,1],
    [1,1,1,0,0,1,1,1],
    [1,1,1,0,0,1,1,1],
    [1,1,1,0,0,1,1,1],
    [1,1,1,0,0,1,1,1],
  ],
  Z: [
    [1,0,0,0,0,0,0,1],
    [1,1,1,1,1,1,0,1],
    [1,1,1,1,1,0,1,1],
    [1,1,1,1,0,1,1,1],
    [1,1,1,0,1,1,1,1],
    [1,1,0,1,1,1,1,1],
    [1,0,1,1,1,1,1,1],
    [1,0,1,1,1,1,1,1],
    [1,0,0,0,0,0,0,1],
  ],
  "0": [
    [1,1,0,0,0,0,1,1],
    [1,0,1,1,1,1,0,1],
    [1,0,1,1,1,0,0,1],
    [1,0,1,1,0,1,0,1],
    [1,0,1,1,0,1,0,1],
    [1,0,1,0,1,1,0,1],
    [1,0,0,1,1,1,0,1],
    [1,0,1,1,1,1,0,1],
    [1,1,0,0,0,0,1,1],
  ],
  "1": [
    [1,1,1,0,0,1,1,1],
    [1,1,0,0,0,1,1,1],
    [1,1,1,0,0,1,1,1],
    [1,1,1,0,0,1,1,1],
    [1,1,1,0,0,1,1,1],
    [1,1,1,0,0,1,1,1],
    [1,1,1,0,0,1,1,1],
    [1,1,1,0,0,1,1,1],
    [1,0,0,0,0,0,0,1],
  ],
  "2": [
    [1,1,0,0,0,0,1,1],
    [1,0,1,1,1,1,0,1],
    [1,1,1,1,1,1,0,1],
    [1,1,1,1,1,0,1,1],
    [1,1,1,1,0,1,1,1],
    [1,1,1,0,1,1,1,1],
    [1,1,0,1,1,1,1,1],
    [1,0,1,1,1,1,1,1],
    [1,0,0,0,0,0,0,1],
  ],
  "3": [
    [1,0,0,0,0,0,1,1],
    [1,1,1,1,1,1,0,1],
    [1,1,1,1,1,1,0,1],
    [1,1,1,1,1,1,0,1],
    [1,1,0,0,0,0,1,1],
    [1,1,1,1,1,1,0,1],
    [1,1,1,1,1,1,0,1],
    [1,1,1,1,1,1,0,1],
    [1,0,0,0,0,0,1,1],
  ],
  "4": [
    [1,0,1,1,1,1,0,1],
    [1,0,1,1,1,1,0,1],
    [1,0,1,1,1,1,0,1],
    [1,0,1,1,1,1,0,1],
    [1,0,0,0,0,0,0,1],
    [1,1,1,1,1,1,0,1],
    [1,1,1,1,1,1,0,1],
    [1,1,1,1,1,1,0,1],
    [1,1,1,1,1,1,0,1],
  ],
  "5": [
    [1,0,0,0,0,0,0,1],
    [1,0,1,1,1,1,1,1],
    [1,0,1,1,1,1,1,1],
    [1,0,1,1,1,1,1,1],
    [1,0,0,0,0,0,1,1],
    [1,1,1,1,1,1,0,1],
    [1,1,1,1,1,1,0,1],
    [1,1,1,1,1,1,0,1],
    [1,0,0,0,0,0,1,1],
  ],
  "6": [
    [1,1,0,0,0,0,0,1],
    [1,0,1,1,1,1,1,1],
    [1,0,1,1,1,1,1,1],
    [1,0,1,1,1,1,1,1],
    [1,0,0,0,0,0,1,1],
    [1,0,1,1,1,1,0,1],
    [1,0,1,1,1,1,0,1],
    [1,0,1,1,1,1,0,1],
    [1,1,0,0,0,0,1,1],
  ],
  "7": [
    [1,0,0,0,0,0,0,1],
    [1,1,1,1,1,1,0,1],
    [1,1,1,1,1,0,1,1],
    [1,1,1,1,0,1,1,1],
    [1,1,1,0,1,1,1,1],
    [1,1,1,0,1,1,1,1],
    [1,1,1,0,1,1,1,1],
    [1,1,1,0,1,1,1,1],
    [1,1,1,0,1,1,1,1],
  ],
  "8": [
    [1,1,0,0,0,0,1,1],
    [1,0,1,1,1,1,0,1],
    [1,0,1,1,1,1,0,1],
    [1,0,1,1,1,1,0,1],
    [1,1,0,0,0,0,1,1],
    [1,0,1,1,1,1,0,1],
    [1,0,1,1,1,1,0,1],
    [1,0,1,1,1,1,0,1],
    [1,1,0,0,0,0,1,1],
  ],
  "9": [
    [1,1,0,0,0,0,1,1],
    [1,0,1,1,1,1,0,1],
    [1,0,1,1,1,1,0,1],
    [1,0,1,1,1,1,0,1],
    [1,1,0,0,0,0,0,1],
    [1,1,1,1,1,1,0,1],
    [1,1,1,1,1,1,0,1],
    [1,1,1,1,1,1,0,1],
    [1,0,0,0,0,0,1,1],
  ],
  " ": [
    [1,1,1,1,1,1,1,1],
    [1,1,1,1,1,1,1,1],
    [1,1,1,1,1,1,1,1],
    [1,1,1,1,1,1,1,1],
    [1,1,1,1,1,1,1,1],
    [1,1,1,1,1,1,1,1],
    [1,1,1,1,1,1,1,1],
    [1,1,1,1,1,1,1,1],
    [1,1,1,1,1,1,1,1],
  ],
  "!": [
    [1,1,1,1,0,1,1,1],
    [1,1,1,1,0,1,1,1],
    [1,1,1,1,0,1,1,1],
    [1,1,1,1,0,1,1,1],
    [1,1,1,1,0,1,1,1],
    [1,1,1,1,0,1,1,1],
    [1,1,1,1,1,1,1,1],
    [1,1,1,1,0,1,1,1],
    [1,1,1,1,0,1,1,1],
  ],
  "?": [
    [1,1,0,0,0,0,1,1],
    [1,0,1,1,1,1,0,1],
    [1,1,1,1,1,1,0,1],
    [1,1,1,1,1,0,1,1],
    [1,1,1,1,0,1,1,1],
    [1,1,1,1,0,1,1,1],
    [1,1,1,1,1,1,1,1],
    [1,1,1,1,0,1,1,1],
    [1,1,1,1,0,1,1,1],
  ],
  ".": [
    [1,1,1,1,1,1,1,1],
    [1,1,1,1,1,1,1,1],
    [1,1,1,1,1,1,1,1],
    [1,1,1,1,1,1,1,1],
    [1,1,1,1,1,1,1,1],
    [1,1,1,1,1,1,1,1],
    [1,1,1,1,1,1,1,1],
    [1,1,1,0,0,1,1,1],
    [1,1,1,0,0,1,1,1],
  ],
  "-": [
    [1,1,1,1,1,1,1,1],
    [1,1,1,1,1,1,1,1],
    [1,1,1,1,1,1,1,1],
    [1,1,1,1,1,1,1,1],
    [1,0,0,0,0,0,0,1],
    [1,1,1,1,1,1,1,1],
    [1,1,1,1,1,1,1,1],
    [1,1,1,1,1,1,1,1],
    [1,1,1,1,1,1,1,1],
  ],
  ":": [
    [1,1,1,1,1,1,1,1],
    [1,1,1,0,0,1,1,1],
    [1,1,1,0,0,1,1,1],
    [1,1,1,1,1,1,1,1],
    [1,1,1,1,1,1,1,1],
    [1,1,1,0,0,1,1,1],
    [1,1,1,0,0,1,1,1],
    [1,1,1,1,1,1,1,1],
    [1,1,1,1,1,1,1,1],
  ],

  // ── Ornaments ──────────────────────────────────────────────────────────────
  //
  // Not letters, but they go through exactly the same machinery: the gaps are the
  // drawing and the blocks are what the pieces have to build around. They are here
  // because they show off what the clears mode is for. Every block the checkerboard
  // leaves is fenced in by gaps on all four sides, and the only way a falling piece
  // ever ends up somewhere like that is to be built on a row that is then cleared
  // out from under it.
  //
  // Typing them is not expected: the presets put them in.

  "↑": [
    [1,1,1,0,0,1,1,1],
    [1,1,0,0,0,0,1,1],
    [1,0,0,0,0,0,0,1],
    [1,1,1,0,0,1,1,1],
    [1,1,1,0,0,1,1,1],
    [1,1,1,0,0,1,1,1],
    [1,1,1,0,0,1,1,1],
    [1,1,1,0,0,1,1,1],
    [1,1,1,0,0,1,1,1],
  ],
  "↓": [
    [1,1,1,0,0,1,1,1],
    [1,1,1,0,0,1,1,1],
    [1,1,1,0,0,1,1,1],
    [1,1,1,0,0,1,1,1],
    [1,1,1,0,0,1,1,1],
    [1,1,1,0,0,1,1,1],
    [1,0,0,0,0,0,0,1],
    [1,1,0,0,0,0,1,1],
    [1,1,1,0,0,1,1,1],
  ],
  "←": [
    [1,1,1,1,1,1,1,1],
    [1,1,1,1,0,0,0,1],
    [1,1,1,0,0,0,0,1],
    [1,1,0,0,0,0,0,1],
    [1,0,0,0,0,0,0,1],
    [1,1,0,0,0,0,0,1],
    [1,1,1,0,0,0,0,1],
    [1,1,1,1,0,0,0,1],
    [1,1,1,1,1,1,1,1],
  ],
  "→": [
    [1,1,1,1,1,1,1,1],
    [1,0,0,0,1,1,1,1],
    [1,0,0,0,0,1,1,1],
    [1,0,0,0,0,0,1,1],
    [1,0,0,0,0,0,0,1],
    [1,0,0,0,0,0,1,1],
    [1,0,0,0,0,1,1,1],
    [1,0,0,0,1,1,1,1],
    [1,1,1,1,1,1,1,1],
  ],
  "▚": [
    [1,0,0,1,1,0,0,1],
    [1,0,0,1,1,0,0,1],
    [1,1,1,0,0,1,1,1],
    [1,1,1,0,0,1,1,1],
    [1,0,0,1,1,0,0,1],
    [1,0,0,1,1,0,0,1],
    [1,1,1,0,0,1,1,1],
    [1,1,1,0,0,1,1,1],
    [1,0,0,1,1,0,0,1],
  ],
  "♥": [
    [1,1,1,1,1,1,1,1],
    [1,0,0,1,1,0,0,1],
    [1,0,0,0,0,0,0,1],
    [1,0,0,0,0,0,0,1],
    [1,0,0,0,0,0,0,1],
    [1,1,0,0,0,0,1,1],
    [1,1,1,0,0,1,1,1],
    [1,1,1,1,1,1,1,1],
    [1,1,1,1,1,1,1,1],
  ],
};

/** Ornaments, in the order the presets offer them. */
export const ORNAMENTS = ["↑", "↓", "←", "→", "▚", "♥"] as const;


// ── Public API ────────────────────────────────────────────────────────────────

/**
 * Get the 8×9 pixel grid for a single character.
 * Falls back to FONT[" "] for unknown chars.
 */
export function getCharGrid(ch: string): PixelGrid {
  const key = ch.toUpperCase();
  return FONT[key] ?? FONT[" "];
}

/** Every character the font draws. The recipe generator walks this list. */
export const FONT_CHARS: string[] = Object.keys(FONT);

/** Is this character drawn by the font, or would it fall back to a blank? */
export function hasCharGrid(ch: string): boolean {
  return ch.toUpperCase() in FONT;
}

/**
 * Build the full target board for `text`, as one continuous picture.
 *
 * This is the stencil mode's layout. Clears mode builds a message out of
 * precomputed per-character units instead, and never comes through here.
 *
 * Layout (10 cols, top to bottom):
 *   - FLEX_ROWS rows of FLEX (solver may fill or not — absorbs the mod-4 remainder)
 *   - 1 FILL row: the cap
 *   - For each character: CHAR_H rows — letter in cols 1..8, col 9 = FILL border
 *   - SEP_H FILL rows between characters
 *   - 1 FILL row at the bottom (floor border)
 *
 * The cap is there for the same reason the floor border is. Every character's block
 * borrows a few rows above itself to absorb the remainder of its own cell count, and
 * for the topmost character that lands in the flex region, where leftover blocks used
 * to read as a half-finished row sitting on top of the message. With a cap the
 * message's own top edge is a whole line and the leftovers rest on it, which is what
 * the top of a real stack looks like.
 *
 * Column RAIL_COL is forced to GAP on every row, so no row can ever complete.
 */
export function buildTargetGrid(
  text: string,
  sepH: number = SEP_H
): {
  grid: PixelGrid;
  totalRows: number;
  charSlices: { charIndex: number; startRow: number }[];
  firstMessageRow: number;
  /** Cells converted from GAP to FILL to keep the picture buildable (stencil only). */
  stencilCells: [number, number][];
} {
  const chars = text.toUpperCase().split("");
  const n = chars.length;

  // +1 for the cap on top, +1 for the floor border underneath.
  const messageRows = 1 + n * CHAR_H + Math.max(0, n - 1) * sepH + 1;
  const totalRows = FLEX_ROWS + messageRows;

  // Start with every cell FILL, then carve out letters and the rail
  const grid: PixelGrid = Array.from({ length: totalRows }, () =>
    Array(BOARD_COLS).fill(FILL)
  );

  // Top flex region
  for (let r = 0; r < FLEX_ROWS; r++) {
    for (let c = 0; c < BOARD_COLS; c++) grid[r][c] = FLEX;
  }

  const charSlices: { charIndex: number; startRow: number }[] = [];

  let rowOffset = FLEX_ROWS + 1; // past the cap
  for (let i = 0; i < n; i++) {
    const charGrid = getCharGrid(chars[i]);
    charSlices.push({ charIndex: i, startRow: rowOffset });

    for (let r = 0; r < CHAR_H; r++) {
      for (let c = 0; c < CHAR_W; c++) {
        grid[rowOffset + r][LETTER_COL + c] = charGrid[r][c] === 0 ? GAP : FILL;
      }
    }

    rowOffset += CHAR_H;
    if (i < n - 1) rowOffset += sepH;
  }

  // The rail overrides everything, on every row. This is what keeps the final
  // picture from ever containing a complete row, so it is a stable end state, and
  // what gives the closing pieces a way in.
  for (let r = 0; r < totalRows; r++)
    for (const c of RAIL_COLS) grid[r][c] = GAP;

  // ── Note on the stackable-unit idea ────────────────────────────────────────
  //
  // This grid is the stencil mode's layout: one continuous picture, solved as a
  // whole. The clears mode does not use it. There, a character is a self-contained
  // unit that starts on a whole row and ends on a whole row with nothing left over,
  // so a message is assembled by stacking precomputed units. See unit-layout.ts.
  //
  // The arithmetic that makes it work is worth knowing here too, because it
  // constrains the font. Every piece covers four cells and a cleared row removes
  // ten, so a unit needs
  //
  //     cells(character) + 9·separator + 10·(rows cleared) ≡ 0  (mod 4)
  //
  // Ten is 2 mod 4, so the clears contribute an even number whatever their count: a
  // unit holding an odd number of cells can never be closed. Thirty of the
  // forty-two characters here are odd, so a cell has to come out somewhere.
  //
  // Taking it from the outer frame column was tried and it is much worse: 1 of 8
  // words versus 7. The frame is not decoration, the builder leans on it for support
  // and for its closing channel. It comes out of the separator row instead, one
  // missing brick in the divider, which has no such job.

  // The grid is returned raw. Each builder decides what to repair, because the
  // two modes need different things: stencil has to satisfy both physical rules
  // up front, while clears keeps its enclosed counters pixel-perfect and fixes
  // only what its sacrificial rows cannot cover.
  return {
    grid,
    totalRows,
    charSlices,
    firstMessageRow: FLEX_ROWS,
    stencilCells: [],
  };
}

/**
 * Apply both buildability rules until the picture stops changing.
 *
 * Bridging an island can strand a cell out of reach, and adding a foothold for
 * reach can strand a new island, so the two repairs have to be run to a fixed
 * point rather than once each.
 */
export function settleRepairs(
  grid: PixelGrid,
  totalRows: number,
  exemptRows: Set<number> = new Set(),
  /**
   * Islands the caller creates by other means, keyed by the row directly below
   * them. Bridging these would fuse the counter to the outside of the letter and
   * defeat the purpose, so they are left floating.
   */
  protectedIslands: Set<number> = new Set()
): [number, number][] {
  const added: [number, number][] = [];

  for (let i = 0; i < 12; i++) {
    const islands = makeGravityBuildable(grid, totalRows, protectedIslands);
    const reach = ensureReachable(grid, totalRows, exemptRows);
    added.push(...islands, ...reach);
    if (islands.length === 0 && reach.length === 0) break;
  }

  return added;
}

// ── Gravity analysis ─────────────────────────────────────────────────────────

/** Build strategy for a message. */
export type BuildMode =
  /** Pure gravity. Letters get 1-cell stencil breaks so nothing floats. */
  | "stencil"
  /** Pixel-perfect letters. Floating blocks are created with line clears. */
  | "clears";

export interface Component {
  cells: [number, number][];
  touchesFloor: boolean;
  minRow: number;
  maxRow: number;
}

/**
 * 4-connected components of FILL cells.
 *
 * A stack built by dropping pieces is only stable if every component of blocks
 * is supported from below, which means it must reach the floor row: two touching
 * groups are by definition the same component. So any component that does not
 * touch the floor is a floating island, and no sequence of falling pieces alone
 * can produce it.
 */
export function findComponents(grid: PixelGrid, totalRows: number): Component[] {
  const seen: boolean[][] = Array.from({ length: totalRows }, () =>
    Array(BOARD_COLS).fill(false)
  );
  const comps: Component[] = [];

  for (let r0 = 0; r0 < totalRows; r0++) {
    for (let c0 = 0; c0 < BOARD_COLS; c0++) {
      if (grid[r0][c0] !== FILL || seen[r0][c0]) continue;

      const cells: [number, number][] = [];
      const stack: [number, number][] = [[r0, c0]];
      seen[r0][c0] = true;
      let touchesFloor = false;
      let minRow = totalRows, maxRow = -1;

      while (stack.length) {
        const [r, c] = stack.pop()!;
        cells.push([r, c]);
        if (r === totalRows - 1) touchesFloor = true;
        if (r < minRow) minRow = r;
        if (r > maxRow) maxRow = r;

        for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
          const nr = r + dr, nc = c + dc;
          if (nr < 0 || nr >= totalRows || nc < 0 || nc >= BOARD_COLS) continue;
          if (grid[nr][nc] !== FILL || seen[nr][nc]) continue;
          seen[nr][nc] = true;
          stack.push([nr, nc]);
        }
      }

      comps.push({ cells, touchesFloor, minRow, maxRow });
    }
  }

  return comps;
}

/** Floating islands: components that never reach the floor. */
export function findFloatingIslands(grid: PixelGrid, totalRows: number): Component[] {
  return findComponents(grid, totalRows).filter((c) => !c.touchesFloor);
}

/**
 * Turn the minimum number of GAP cells into FILL so that nothing floats.
 *
 * For each island we look straight down from every column it occupies, find the
 * shortest run of GAP cells that reaches solid material, and fill that run. One
 * cell is usually enough. The result is a stencil letter: the enclosed counters
 * are tied to the outside by a hairline bridge, exactly like the letters painted
 * on crates or road surfaces.
 *
 * Returns the cells that were converted, so callers can report the cost.
 */
export function makeGravityBuildable(
  grid: PixelGrid,
  totalRows: number,
  /** Islands to leave alone, keyed by the row directly below them. */
  protectedIslands: Set<number> = new Set()
): [number, number][] {
  const added: [number, number][] = [];

  // Connecting one island can merge it into another island, so iterate.
  for (let guard = 0; guard < BOARD_COLS * totalRows; guard++) {
    const islands = findFloatingIslands(grid, totalRows)
      .filter((i) => !protectedIslands.has(i.maxRow + 1));
    if (islands.length === 0) break;

    // Lowest island first: it is closest to solid ground.
    islands.sort((a, b) => b.maxRow - a.maxRow);
    const island = islands[0];

    const colsOf = new Set(island.cells.map(([, c]) => c));
    const centre =
      [...colsOf].reduce((a, c) => a + c, 0) / colsOf.size;

    let best: { run: [number, number][]; dist: number } | null = null;

    for (const c of colsOf) {
      // lowest cell of the island in this column
      let bottom = -1;
      for (const [r, cc] of island.cells) if (cc === c && r > bottom) bottom = r;

      // walk down through the gap
      const run: [number, number][] = [];
      let r = bottom + 1;
      while (r < totalRows && grid[r][c] === GAP) { run.push([r, c]); r++; }

      if (r >= totalRows) continue;         // ran off the board, no anchor
      if (run.length === 0) continue;       // already touching something
      if (grid[r][c] !== FILL && grid[r][c] !== FLEX) continue;

      const dist = Math.abs(c - centre);
      if (
        best === null ||
        run.length < best.run.length ||
        (run.length === best.run.length && dist < best.dist)
      ) {
        best = { run, dist };
      }
    }

    if (!best) break; // cannot be rescued downward; leave it for the caller

    if (best.run.some(([, c]) => isRail(c))) break; // never bridge through the rail

    for (const [r, c] of best.run) {
      grid[r][c] = FILL;
      added.push([r, c]);
    }
  }

  return added;
}

/**
 * Second buildability rule: reach.
 *
 * A component touching the floor is not enough. A tetromino spans at most four
 * columns, and it only rests if one of its own cells has something directly
 * beneath it. So a filled cell hanging over a gap has to be within three columns
 * of a supported cell, along an unbroken stretch of filled cells in its row.
 *
 * The letter E is the clearest failure. Its lower arm is a six-wide gap, and the
 * row above it must be filled from column 3 to column 8. The only support is
 * column 8, so columns 3, 4 and 5 sit five, four and three columns past the
 * reach of any piece and can never be filled:
 *
 *      .#.?????##     ? = must be filled, unreachable
 *      .#......##     only columns 1, 8, 9 offer support
 *      .#########
 *
 * The repair is the same idea as the island bridge: fill one gap cell underneath
 * the stranded stretch so a piece has something to stand on. `exemptRows` lists
 * rows that get their support from a sacrificial row instead, which is how the
 * clears builder keeps its islands pixel-perfect.
 *
 * Returns the cells that were converted.
 */
export function ensureReachable(
  grid: PixelGrid,
  totalRows: number,
  exemptRows: Set<number> = new Set()
): [number, number][] {
  const added: [number, number][] = [];
  const MAX_REACH = 3; // a horizontal I covers four columns

  for (let guard = 0; guard < totalRows * BOARD_COLS; guard++) {
    let fixedSomething = false;

    // Bottom-up: fixing a low row can change what the row above needs.
    for (let r = totalRows - 1; r >= 0 && !fixedSomething; r--) {
      if (exemptRows.has(r)) continue;
      if (r + 1 >= totalRows) continue; // floor row is supported by the floor

      // Which filled cells in this row have something directly beneath them?
      const supported: boolean[] = [];
      for (let c = 0; c < BOARD_COLS; c++) {
        supported[c] = grid[r][c] === FILL && grid[r + 1][c] === FILL;
      }

      // Walk each unbroken stretch of filled cells.
      const runs: [number, number][] = [];
      let c = 0;
      while (c < BOARD_COLS) {
        if (grid[r][c] !== FILL) { c++; continue; }
        const start = c;
        while (c < BOARD_COLS && grid[r][c] === FILL) c++;
        runs.push([start, c - 1]);
      }

      for (const [start, end] of runs) {
        const anchors: number[] = [];
        for (let i = start; i <= end; i++) if (supported[i]) anchors.push(i);

        // Farthest cell from any anchor in this stretch.
        let worst = -1, worstDist = -1;
        for (let i = start; i <= end; i++) {
          let d = Infinity;
          for (const a of anchors) d = Math.min(d, Math.abs(i - a));
          if (d > worstDist) { worstDist = d; worst = i; }
        }

        if (worstDist <= MAX_REACH) continue; // already within reach

        // Put a foothold directly under the stranded cell.
        if (isRail(worst)) continue;                   // never touch the rail
        if (grid[r + 1][worst] !== GAP) continue;      // nothing to convert
        grid[r + 1][worst] = FILL;
        added.push([r + 1, worst]);
        fixedSomething = true;
        break;
      }
    }

    if (!fixedSomething) break;
  }

  return added;
}

/**
 * Pin down the cell count before building.
 *
 * Every piece covers exactly four cells and nothing is ever removed in stencil
 * mode, so the number of cells to fill has to be a multiple of four. Leaving that
 * to the flex rows sounds fine but wrecks the search: flex cells sit at the very
 * top and are only reachable at the very end, so a parity mismatch stays
 * invisible until the last piece and then forces the solver to unwind the entire
 * message. Multi-character messages take minutes.
 *
 * Instead, decide the remainder up front. Promote as many cells as needed in the
 * row just above the message to real blocks, then mark every remaining flex cell
 * as a gap. Now the target is exact, so the connectivity prune can reject a dead
 * branch as soon as it appears instead of at the end.
 *
 * The promoted cells show up as a few leftover blocks resting on top of the
 * message, which is what the top of a real stack looks like anyway.
 */
export function padParity(
  grid: PixelGrid,
  totalRows: number,
  firstMessageRow: number
): [number, number][] {
  let fill = 0;
  for (let r = 0; r < totalRows; r++)
    for (let c = 0; c < BOARD_COLS; c++)
      if (grid[r][c] === FILL) fill++;

  const need = (4 - (fill % 4)) % 4;
  const padRow = Math.max(0, firstMessageRow - 1);
  const chosen: [number, number][] = [];

  // Prefer columns that already have a block underneath: guaranteed support.
  for (let c = 0; c < BOARD_COLS && chosen.length < need; c++) {
    if (isRail(c)) continue;
    if (grid[padRow][c] === FILL) continue;
    if (padRow + 1 < totalRows && grid[padRow + 1][c] === FILL) {
      grid[padRow][c] = FILL;
      chosen.push([padRow, c]);
    }
  }
  for (let c = 0; c < BOARD_COLS && chosen.length < need; c++) {
    if (isRail(c) || grid[padRow][c] === FILL) continue;
    grid[padRow][c] = FILL;
    chosen.push([padRow, c]);
  }

  // Anything still flexible must now stay empty.
  for (let r = 0; r < totalRows; r++)
    for (let c = 0; c < BOARD_COLS; c++)
      if (grid[r][c] === FLEX) grid[r][c] = GAP;

  return chosen;
}
