/**
 * Unit layout — the geometry that makes a character a stackable, precomputable block.
 *
 * ── What has to be true for a character to be precomputed ────────────────────
 *
 * A recipe is a fixed list of drops. Replaying it at a different height only works
 * if the surface it starts from is always the same and it always leaves the same
 * surface behind. Two things make that hold.
 *
 * A line clear removes its row and shifts everything above it down by one. Rows
 * *below* it never move. Every clear a unit uses happens above the row it stands
 * on, so that row's index never changes while the unit is being built, and the
 * finished units below it are never touched. So a recipe stored as offsets from
 * that row replays identically wherever it is applied.
 *
 * And a piece only ever comes to rest on what is beneath it, so the deepest thing
 * a recipe can depend on is the row it stands on. Column 0 is the one exception,
 * the rail is open all the way to the floor, so a piece dropped there would fall
 * past the unit entirely. The generator refuses any placement that reaches below
 * the base row, which rules that out.
 *
 * ── The unit ─────────────────────────────────────────────────────────────────
 *
 * Both the surface a unit starts from and the surface it leaves have to be the same
 * pattern, and the only rows that are identical for every character are the solid
 * separators. One separator cannot be both, so a unit carries one of each: a solid
 * row at the bottom, the nine glyph rows, a solid row at the top.
 *
 *      ────────────  top solid row      ← the surface the next unit stands on
 *       #.####..#
 *       #.####..#    nine glyph rows
 *          ...
 *      ─────.──────  bottom solid row, with the parity notch
 *      ────────────  the unit below's top row
 *
 * Stacked, that reads as a two-row divider between characters, which is the spacing
 * the message had before.
 *
 * ── The parity notch ─────────────────────────────────────────────────────────
 *
 * Every piece covers four cells and a cleared row removes ten, so for a unit to use
 * a whole number of pieces:
 *
 *     cells(unit) + 10·clears ≡ 0  (mod 4)
 *
 * Ten is 2 mod 4, so 10·clears is always even. An odd cell count can therefore
 * never be closed, whatever else is done: a unit has to hold an even number of
 * cells. Thirty of the forty-two characters in the font hold an odd number, so most
 * of them need one cell taken out somewhere.
 *
 * It comes out of the bottom separator row, one missing brick in the divider. The
 * frame column around the glyph was tried first and is much worse: the row builder
 * leans on it for support and for its closing channel, so removing it breaks the
 * rows it was meant to fix. The divider has no such job, and the row above the
 * notch still has support one column away on both sides.
 *
 * The notch cannot go in the *top* separator row, because that is the surface the
 * next unit stands on and every unit expects it whole.
 *
 * With the count even, the remaining freedom is the parity of the clears, and that
 * is what `directCandidates` is for: a separator row can be built with a clearing
 * band or with plain gravity, and switching one row between the two moves the total
 * by three.
 */

import {
  BOARD_COLS, CHAR_H, CHAR_W, LETTER_COL, RAIL_COL,
  GAP, FILL, getCharGrid, type PixelGrid,
} from "./pixel-font";

/** Solid rows a unit owns: one at the top, one at the bottom. */
export const UNIT_SOLID_ROWS = 2;

/** Rows in a unit with no extra padding: two solid rows plus the glyph. */
export const UNIT_ROWS = CHAR_H + UNIT_SOLID_ROWS;

/** Solid rows at the very bottom of the board, standing on the floor. */
export const PLINTH_ROWS = 2;

/**
 * Empty rows kept above the picture.
 *
 * A clearing band is four rows tall and drops its carry one row higher, so a unit
 * reaches five rows above the row it is finishing, and the topmost row it finishes
 * is the top of the message. Six rows of headroom covers that with a row to spare.
 */
export const WORKSPACE_ROWS = 6;

/**
 * Where the missing bricks go, by how many are needed.
 *
 * Symmetric, and spread out: it reads as a perforated line rather than damage, and
 * every cell of the row above still has support within one column.
 */
const NOTCH_COLS: number[][] = [[], [5], [3, 7], [3, 5, 7]];

/** Most missing bricks a divider row will take. */
export const MAX_NOTCHES = NOTCH_COLS.length - 1;

/** A separator row: filled everywhere except the rail and any missing bricks. */
export function solidRow(notches = 0): number[] {
  const row = new Array<number>(BOARD_COLS).fill(FILL);
  row[RAIL_COL] = GAP;
  for (const c of NOTCH_COLS[notches]) row[c] = GAP;
  return row;
}

/** The nine rows of a glyph, widened to the full board: rail, letter, border. */
export function glyphRows(ch: string): PixelGrid {
  return getCharGrid(ch).map((fontRow) => {
    const row = new Array<number>(BOARD_COLS).fill(FILL);
    for (let c = 0; c < CHAR_W; c++) {
      row[LETTER_COL + c] = fontRow[c] === 0 ? GAP : FILL;
    }
    row[RAIL_COL] = GAP;
    return row;
  });
}

export interface UnitShape {
  /** Extra solid rows above the bottom separator. 0 unless a character needs slack. */
  extraSolid: number;
  /** Missing bricks in the bottom separator row, 0 to MAX_NOTCHES. */
  notches: number;
}

/** Cells a row of the picture asks to be filled. */
export function countCells(rows: PixelGrid): number {
  let n = 0;
  for (const row of rows) for (const v of row) if (v === FILL) n++;
  return n;
}

/**
 * The rows of one unit, top to bottom.
 *
 *   0                    top separator, always whole
 *   1 .. CHAR_H          the glyph
 *   CHAR_H+1 .. +extra   extra separator rows, when a character needs slack
 *   last                 bottom separator, with the missing bricks
 */
export function unitRows(ch: string, shape: UnitShape): PixelGrid {
  const rows: PixelGrid = [solidRow()];
  rows.push(...glyphRows(ch));
  for (let i = 0; i < shape.extraSolid; i++) rows.push(solidRow());
  rows.push(solidRow(shape.notches));
  return rows;
}


/** Rows of the plinth, top to bottom. Whole, and it stands on the floor. */
export function plinthRows(): PixelGrid {
  return Array.from({ length: PLINTH_ROWS }, () => solidRow());
}

/** Most extra separator rows a unit will take, as a last resort. */
export const MAX_EXTRA_SOLID = 2;

/**
 * How a character's unit can be shaped so its arithmetic closes, best first.
 *
 * A unit has to hold an even number of cells, or nothing can close it: every piece
 * covers four and every cleared row removes ten, so the clears contribute an even
 * number however many there are. Two things can move that count by one, and they
 * pull in opposite directions.
 *
 *   A brick missing from the divider takes one cell away.
 *   An extra divider row adds nine, which is also odd.
 *
 *     cells = glyph + 9·(2 + extra) − notches,   cells even
 *     ⟹  notches ≡ glyph + extra  (mod 2)
 *
 * So an odd glyph is even either with one brick missing and a two-row divider, or
 * with no bricks missing and a three-row divider. Both are one cell of difference;
 * one shows as a hole under the letter and the other as a slightly deeper gap, which
 * is why extra rows come first here and missing bricks are the fallback.
 *
 * ── Why the spacing is not uniform, and what it would take ───────────────────
 *
 * Glyphs come in both parities, so whatever divider height is chosen, some characters
 * land on the wrong side of it: uniform spacing and whole dividers cannot both be had
 * from a unit that closes its own count.
 *
 * The way out is for a unit not to close it: leave a few cells in the row above and
 * expect a few in its own bottom row, so that
 *
 *     cells − in + 10·clears + out ≡ 0  (mod 4)
 *
 * which any parity can satisfy. That was built and measured, and it does not work,
 * for a reason worth recording. The handover has to sit in fixed columns, since it is
 * part of the surface every unit expects, and the arithmetic then decides how many
 * cells it is rather than the builder. Sparse glyph rows cannot take what they are
 * given: the crossbar of an A is three cells wide, so a row three short of a piece
 * has nowhere to put its carry, and the handover the letter needs to produce becomes
 * unreachable. Roughly half of the character-and-handover combinations came out
 * unbuildable, and a table with holes in it means messages silently falling back to
 * the stencil builder.
 *
 * What did come out of the attempt is the sealed-ceiling prune in builder.ts, which
 * is a genuine fix, and the stricter rule in `directableRows` below.
 */
export function unitPlans(ch: string): UnitShape[] {
  const glyph = countCells(glyphRows(ch));
  const out: UnitShape[] = [];

  for (let notches = 0; notches <= MAX_NOTCHES; notches++) {
    for (let extraSolid = 0; extraSolid <= MAX_EXTRA_SOLID; extraSolid++) {
      if ((glyph + extraSolid) % 2 !== notches % 2) continue;
      out.push({ extraSolid, notches });
    }
  }

  return out;
}

/**
 * Rows a unit can hope to fill with plain gravity instead of a clearing band.
 *
 * Gravity needs two things: the row must be whole apart from the rail, so there is
 * no shape to preserve and nothing narrower than a piece, and every cell must have
 * a block directly beneath it, so nothing has to float. A row that fails either has
 * to be built inside a band and dropped into place by a clear.
 *
 * The bottom separator row always qualifies: it stands on the row the unit was
 * given, which is whole by definition. The top separator rarely does, because the
 * glyph underneath it is full of holes.
 */
export function directableRows(rows: PixelGrid): number[] {
  const out: number[] = [];

  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];

    // Gravity builds a row two rows deep: the row itself, and the carry it leaves
    // above. No piece bridges a gap, so each unbroken run of cells has to be closed
    // on its own, and a run of length L needs (−L mod 4) cells above it. The carry
    // is never more than three cells, so a row whose runs ask for more than that
    // cannot be built this way at all. The letter Z is the clearest case: a run of
    // five and a run of three want three cells and one, and four is one too many.
    //
    // Short runs are a risk rather than a bar. A row whose runs are two or three
    // cells long is only buildable while the carry from the row below lands
    // somewhere harmless, since a single cell dropped into a two-cell run splits it
    // into pieces nothing can close. `chooseCarry` checks for exactly that before
    // committing, so such rows are still offered here and the check further down the
    // line is what keeps them honest.
    let needAbove = 0;
    for (let c = 0; c < BOARD_COLS; c++) {
      if (row[c] !== FILL || (c > 0 && row[c - 1] === FILL)) continue;
      let end = c;
      while (end + 1 < BOARD_COLS && row[end + 1] === FILL) end++;
      needAbove += (4 - (end - c + 1) % 4) % 4;
    }
    if (needAbove > 3) continue;

    let ok = true;

    // Nothing may need to float. A cell over a gap is fine as long as a piece can
    // bridge to it, which means an anchor within three columns along the row: the
    // same reach rule the stencil repairs use.
    const below = i + 1 < rows.length ? rows[i + 1] : solidRow();
    for (let c = 0; c < BOARD_COLS && ok; c++) {
      if (row[c] !== FILL) continue;
      let reach = Infinity;
      for (let d = -3; d <= 3 && reach === Infinity; d++) {
        const n = c + d;
        if (n < 0 || n >= BOARD_COLS) continue;
        if (row[n] === FILL && below[n] === FILL) reach = Math.abs(d);
      }
      if (reach === Infinity) ok = false;
    }
    if (ok) out.push(i);
  }

  // Row 0 is left out on purpose. It is the unit's last row, so it has to carry
  // nothing at all, and a whole row with no carry only tiles when the row below
  // happens to hand it exactly the right head start. A band always manages it.
  return out;
}

/**
 * Is this a row gravity can only fill with flat I pieces?
 *
 * A row built by gravity is two rows deep: the row itself and the carry it leaves
 * above. When every run in it is already a multiple of four there is no carry, so every
 * piece has to lie flat inside the row, and the only tetromino that lies flat in four
 * cells is the I. Rows like `.####.####` therefore come out as nothing but planks,
 * which is why the straight-edged characters used to be almost entirely I pieces.
 *
 * Not a bar, a preference: `directCandidates` tries the sets without them first, and
 * still falls back, because for some characters these rows are the only way to get the
 * parity of the clears right. I and Z both fail outright without that fallback.
 */
export function plankRow(row: number[]): boolean {
  for (let c = 0; c < BOARD_COLS; c++) {
    if (row[c] !== FILL || (c > 0 && row[c - 1] === FILL)) continue;
    let end = c;
    while (end + 1 < BOARD_COLS && row[end + 1] === FILL) end++;
    if ((end - c + 1) % 4 !== 0) return false;
  }
  return true;
}

/**
 * Which rows to build with plain gravity, best first.
 *
 * The plan pins how many of them there are, or rather the parity of how many, so
 * dropping one row from a set flips it and there is always another option. Most
 * sets come out with a single element, the bottom separator row, since that is
 * usually the only row gravity can reach. Characters made largely of whole rows,
 * `.` and `-` and the space, get several, and each one saves seven pieces.
 */
export function directCandidates(
  rows: PixelGrid,
  /**
   * Parity the number of gravity-built rows has to have, when the caller needs a
   * particular handover out of the unit. Only the plinth does; a character takes
   * whatever handover falls out, so it passes null and gets every set.
   */
  wantParity: number | null
): Set<number>[] {
  const all = directableRows(rows);
  // Rows gravity could only fill with planks are worth giving to a band instead, so the
  // sets that leave them out are tried first.
  const varied = all.filter((i) => !plankRow(rows[i]));

  const seen = new Set<string>();
  const out: Set<number>[] = [];
  let limit = 10;

  const add = (list: number[]) => {
    if (out.length >= limit) return;
    if (wantParity !== null && list.length % 2 !== wantParity) return;
    const key = list.join(",");
    if (seen.has(key)) return;
    seen.add(key);
    out.push(new Set(list));
  };

  // Everything gravity could take, then progressively less. Dropping the bottom
  // separator matters more than it looks: it is the first row built and the only one
  // whose carry has nowhere to come from, so when a character's own bottom row is
  // narrow, as the bar of a 1 is, gravity's three-cell carry cannot fit there and the
  // row has to go back to being a band.
  // Pools in order of how many plank rows they allow: none first, then one, and so on.
  // Some characters have no other way to get the parity of the clears right — the
  // letter I is nothing but plank rows — so the graded pools are what let those still
  // build while everything else stays varied.
  const planks = all.filter((i) => plankRow(rows[i]));
  const pools = planks.map((_, k) => [...varied, ...planks.slice(0, k + 1)].sort((a, b) => a - b));

  for (const pool of [varied, ...pools]) {
    const bottom = pool.length ? pool[pool.length - 1] : -1;
    add(pool);
    add(pool.filter((i) => i !== bottom));
    for (const drop of [...pool].reverse()) add(pool.filter((i) => i !== drop));
    for (const drop of [...pool].reverse()) {
      add(pool.filter((i) => i !== drop && i !== bottom));
    }
  }

  // Fall back to the separators alone, then to bands for everything. These are always
  // kept: bands are the strategy that works when nothing else does, so the cap above
  // must never be what discards them.
  limit = Infinity;
  const seps = varied.filter((i) => i > CHAR_H);
  add(seps);
  for (const drop of [...seps].reverse()) add(seps.filter((i) => i !== drop));
  add(all.filter((i) => i > CHAR_H));
  add([]);

  return out;
}
