/**
 * Playing a message from the precomputed recipes.
 *
 * There is no search here. Each character's recipe is a fixed list of drops stored
 * as offsets from the row its unit stands on, so a message is built by stacking
 * units bottom-up and adding one number to every offset. What used to take tens of
 * seconds of solving now costs a single pass over a few hundred drops.
 *
 * The pass is still a real simulation: every drop is checked against the physics
 * rather than trusted. That is what makes the offsets safe to store. A recipe is
 * valid at any height because a line clear never moves the rows below it and a
 * piece never rests on anything deeper than the row it lands on, but both of those
 * are properties of the board, not of the table, so they are verified rather than
 * assumed. If a drop ever landed somewhere other than where the recipe says, the
 * result is reported as not ok and the caller falls back to the stencil builder.
 *
 * The rail is the one place where depth could matter: column 0 is open all the way
 * to the floor, so a piece dropped there would fall past the unit entirely. The
 * generator refuses any placement that reaches below the base row, so no recipe
 * contains one.
 */

import { PLINTH, RECIPES, GENERATED_UNIT_ROWS } from "./recipes.generated";
import { decodeMoves } from "./recipe-codec";
import { PIECES } from "./tetris-pieces";
import {
  createBoard, place, clearLines, getCells, dropOn, topFilled,
  COLS, type Board,
} from "./tetris-board";
import { FILL, GAP, hasCharGrid, type PixelGrid } from "./pixel-font";
import {
  unitRows, solidRow, WORKSPACE_ROWS, PLINTH_ROWS, UNIT_ROWS,
} from "./unit-layout";
import type { GameMove } from "./tetris-solver";

export interface RecipeSolve {
  moves: GameMove[];
  totalRows: number;
  target: PixelGrid;
  /** Mandatory cells left empty, or cells filled that should be clear. 0 when exact. */
  unfilled: number;
  ok: boolean;
  /** Missing bricks in the dividers, the price of keeping the glyphs exact. */
  notches: number;
}

/** Characters the table covers. Unknown ones are rendered as a blank. */
function normalise(text: string): string[] {
  return [...text.trim().toUpperCase()].map((ch) =>
    hasCharGrid(ch) && RECIPES[ch] ? ch : " "
  );
}

/**
 * Stack one unit per character and play them back.
 *
 * Bottom to top: the plinth, then the last character, then up to the first. Every
 * unit stands on the whole row the unit below it finished with, which is why the
 * same recipe works wherever it lands.
 */
export function solveFromRecipes(text: string): RecipeSolve | null {
  // The table is only valid for the geometry it was generated against. Changing the
  // layout without regenerating would put the units at the wrong offsets, so say so
  // instead and let the caller fall back.
  if (GENERATED_UNIT_ROWS !== UNIT_ROWS) return null;

  const chars = normalise(text);
  if (chars.length === 0) return null;

  const recipes = chars.map((ch) => RECIPES[ch]);
  if (recipes.some((r) => !r)) return null;

  const unitRowCount = recipes.reduce((n, r) => n + r.rows, 0);
  const H = WORKSPACE_ROWS + unitRowCount + PLINTH_ROWS;

  // Where each unit sits: `base` is the row it stands on, so it occupies the `rows`
  // rows directly above that. The plinth stands on the floor, one past the bottom.
  const plan: { base: number; recipe: typeof PLINTH; ch: string | null }[] = [
    { base: H, recipe: PLINTH, ch: null },
  ];
  let base = H - PLINTH_ROWS;
  for (let i = chars.length - 1; i >= 0; i--) {
    plan.push({ base, recipe: recipes[i], ch: chars[i] });
    base -= recipes[i].rows;
  }

  const target = buildTarget(plan, H);
  const board: Board = createBoard(H);
  const moves: GameMove[] = [];
  const top = new Int32Array(COLS);
  let ok = true;

  for (const { base: b, recipe } of plan) {
    for (const m of decodeMoves(recipe.moves)) {
      const piece = PIECES[m.p];
      const landRow = b - m.up;

      topFilled(board, top);
      if (dropOn(top, H, piece, m.rotation, m.col) !== landRow) {
        ok = false;
        break;
      }

      const cells = getCells(piece, m.rotation, landRow, m.col);
      place(board, piece, m.rotation, landRow, m.col);
      moves.push({
        piece, rotation: m.rotation, col: m.col, landRow, cells,
        clearedRows: clearLines(board),
      });
    }
    if (!ok) break;
  }

  let unfilled = 0;
  for (let r = 0; r < H; r++) {
    for (let c = 0; c < COLS; c++) {
      const filled = board[r][c] !== null;
      if ((target[r][c] === FILL) !== filled) unfilled++;
    }
  }

  return {
    moves,
    totalRows: H,
    target,
    unfilled,
    ok: ok && unfilled === 0,
    notches: recipes.reduce((n, r) => n + r.notches, 0),
  };
}

/** The picture the stack of units should add up to. */
function buildTarget(
  plan: { base: number; recipe: typeof PLINTH; ch: string | null }[],
  H: number
): PixelGrid {
  const target: PixelGrid = Array.from({ length: H }, () =>
    new Array<number>(COLS).fill(GAP)
  );

  for (const { base, recipe, ch } of plan) {
    const rows = ch === null
      ? Array.from({ length: recipe.rows }, () => solidRow())
      : unitRows(ch, { extraSolid: recipe.extraSolid, notches: recipe.notches });

    for (let i = 0; i < rows.length; i++) {
      target[base - rows.length + i] = [...rows[i]];
    }
  }

  return target;
}
