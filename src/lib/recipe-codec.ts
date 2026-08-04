/**
 * Recipe codec — how a precomputed unit is stored.
 *
 * A recipe is a list of drops, each one four characters:
 *
 *     p  piece index into PIECES        0-6
 *     r  rotation                       0-3
 *     c  column                         0-9
 *     d  rows above the base row        base 36, so one character up to 35
 *
 * Nothing else is stored. The cells a piece covers follow from the piece, the
 * rotation and where it lands, and which rows a drop clears follows from the board,
 * so both are recomputed while the moves are being emitted. That keeps the table
 * small and, more usefully, keeps it impossible for the stored clears to disagree
 * with what the physics actually does.
 */

const DIGITS = "0123456789abcdefghijklmnopqrstuvwxyz";

/** One drop, as an offset from the row the unit stands on. */
export interface RecipeMove {
  /** Index into PIECES. */
  p: number;
  rotation: number;
  col: number;
  /** Rows above the base row. Always positive. */
  up: number;
}

export interface Recipe {
  /** Extra separator rows this unit needed. 0 for every character. */
  extraSolid: number;
  /** Missing bricks in the bottom separator row. 0 for every character. */
  notches: number;
  /** Rows the unit occupies. */
  rows: number;
  /** Rows this recipe clears while it builds. */
  clears: number;
  /** Encoded moves. */
  moves: string;
}

export function encodeMoves(
  moves: { p: number; rotation: number; col: number; d: number }[]
): string {
  return moves
    .map((m) => {
      const up = -m.d;
      if (up < 1 || up >= DIGITS.length) {
        throw new Error(`move offset out of range: ${up}`);
      }
      return `${m.p}${m.rotation}${m.col}${DIGITS[up]}`;
    })
    .join("");
}

export function decodeMoves(s: string): RecipeMove[] {
  const out: RecipeMove[] = new Array(s.length / 4);
  for (let i = 0, j = 0; i < s.length; i += 4, j++) {
    out[j] = {
      p: s.charCodeAt(i) - 48,
      rotation: s.charCodeAt(i + 1) - 48,
      col: s.charCodeAt(i + 2) - 48,
      up: DIGITS.indexOf(s[i + 3]),
    };
  }
  return out;
}
