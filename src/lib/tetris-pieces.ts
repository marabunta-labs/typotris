/**
 * The 7 standard Tetris pieces (tetrominoes) with all rotation states.
 *
 * Each rotation is an array of [row, col] offsets from the piece's spawn origin.
 * Rotations follow the standard SRS (Super Rotation System) cell layout.
 *
 * Convention: offset [0,0] is the top-left of the bounding box.
 */

export interface Piece {
  name: string;
  color: string;
  rotations: [number, number][][];
}

// ─── I ────────────────────────────────────────────────────────────────────────
// Spawn: horizontal ████
const I: Piece = {
  name: "I",
  color: "#00f0f0",
  rotations: [
    [[0,0],[0,1],[0,2],[0,3]],   // horizontal
    [[0,0],[1,0],[2,0],[3,0]],   // vertical
  ],
};

// ─── O ────────────────────────────────────────────────────────────────────────
// Square — only 1 rotation
const O: Piece = {
  name: "O",
  color: "#f0f000",
  rotations: [
    [[0,0],[0,1],[1,0],[1,1]],
  ],
};

// ─── T ────────────────────────────────────────────────────────────────────────
//  ███
//   █
const T: Piece = {
  name: "T",
  color: "#a000f0",
  rotations: [
    [[0,0],[0,1],[0,2],[1,1]],   // spawn (flat top)
    [[0,0],[1,0],[2,0],[1,1]],   // rotated right
    [[1,0],[1,1],[1,2],[0,1]],   // upside down
    [[0,0],[1,0],[2,0],[1,-1]],  // rotated left
  ],
};

// ─── S ────────────────────────────────────────────────────────────────────────
//  ██
// ██
const S: Piece = {
  name: "S",
  color: "#00f000",
  rotations: [
    [[0,1],[0,2],[1,0],[1,1]],
    [[0,0],[1,0],[1,1],[2,1]],
  ],
};

// ─── Z ────────────────────────────────────────────────────────────────────────
// ██
//  ██
const Z: Piece = {
  name: "Z",
  color: "#f00000",
  rotations: [
    [[0,0],[0,1],[1,1],[1,2]],
    [[0,1],[1,0],[1,1],[2,0]],
  ],
};

// ─── L ────────────────────────────────────────────────────────────────────────
// █
// █
// ██
const L: Piece = {
  name: "L",
  color: "#f0a000",
  rotations: [
    [[0,0],[1,0],[2,0],[2,1]],   // spawn (vertical, foot right)
    [[0,0],[0,1],[0,2],[1,0]],   // flat, tail left
    [[0,0],[0,1],[1,1],[2,1]],   // vertical, head left
    [[0,2],[1,0],[1,1],[1,2]],   // flat, tail right
  ],
};

// ─── J ────────────────────────────────────────────────────────────────────────
//  █
//  █
// ██
const J: Piece = {
  name: "J",
  color: "#0000f0",
  rotations: [
    [[0,1],[1,1],[2,0],[2,1]],   // spawn (vertical, foot left)
    [[0,0],[1,0],[1,1],[1,2]],   // flat, tail right
    [[0,0],[0,1],[1,0],[2,0]],   // vertical, head right
    [[0,0],[0,1],[0,2],[1,2]],   // flat, tail left
  ],
};

export const PIECES: Piece[] = [I, O, T, S, Z, L, J];

/** Return a specific piece by name */
export function getPiece(name: string): Piece {
  return PIECES.find((p) => p.name === name) ?? PIECES[0];
}
