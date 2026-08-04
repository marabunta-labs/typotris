/**
 * Replay the precomputed recipes through the real physics and compare the result
 * against the picture they are supposed to draw.
 *
 *     npm run recipes:check
 *
 * Every character on its own, then messages that stack several, then messages long
 * enough to be worth timing. A recipe is only correct if the simulated end state has
 * every cell the picture wants filled and every cell it wants clear empty, so that
 * is what is checked, cell by cell.
 */

import { solve, verify } from "../src/lib/tetris-solver";
import { solveFromRecipes } from "../src/lib/recipes";
import { FONT_CHARS, FILL, GAP } from "../src/lib/pixel-font";

let failures = 0;

function check(label: string, text: string, show = false): void {
  const t0 = performance.now();
  const r = solveFromRecipes(text);
  const ms = performance.now() - t0;

  if (!r) {
    console.log(`  ${label.padEnd(14)} NO RECIPE`);
    failures++;
    return;
  }

  // Independent replay, so a bug in the emitting pass cannot hide itself.
  const v = verify({
    moves: r.moves, totalRows: r.totalRows, target: r.target,
    mode: "clears", ok: r.ok, unfilled: r.unfilled, stencilCells: [], notches: r.notches,
  });

  const good = r.ok && v.ok && r.unfilled === 0;
  if (!good) failures++;

  console.log(
    `  ${label.padEnd(14)} ${good ? "ok  " : "FAIL"}` +
    `  ${String(r.moves.length).padStart(4)} drops` +
    `  ${String(v.clears).padStart(3)} clears` +
    `  ${String(r.totalRows).padStart(3)} rows` +
    `  ${String(r.notches).padStart(2)} notches` +
    `  ${ms.toFixed(1)}ms` +
    (good ? "" : `  missing ${v.missing.length} overfilled ${v.overfilled.length}`)
  );

  if (show) {
    for (let row = 0; row < r.totalRows; row++) {
      const built = v.board[row].map((c) => (c ? "#" : ".")).join("");
      const want = r.target[row]
        .map((t) => (t === FILL ? "#" : t === GAP ? "." : "?")).join("");
      console.log(`      ${String(row).padStart(3)} ${built}  ${built === want ? " " : "!"} ${want}`);
    }
  }
}

console.log("\nevery character");
for (const ch of FONT_CHARS) {
  // A lone space is not a message: it trims away to nothing. Check it between two
  // characters, which is where it is ever used.
  if (ch === " ") check("'A A'", "A A");
  else check(ch, ch);
}

console.log("\nmessages");
for (const text of ["OK", "NO", "HOLA", "SI!", "A1", "2026", "TYPOTRIS", "HOLA MUNDO"]) {
  check(text, text);
}

console.log("\nlonger, timed");
for (const text of ["ABCDEFGHIJ", "0123456789"]) check(text, text);

// The rail has to stay clear on every row of the finished picture, or a row could
// complete on its own and the whole scheme comes apart.
{
  const r = solveFromRecipes("TYPOTRIS")!;
  let railCells = 0;
  let fullRows = 0;
  for (let row = 0; row < r.totalRows; row++) {
    if (r.target[row][0] === FILL) railCells++;
    if (r.target[row].every((t) => t === FILL)) fullRows++;
  }
  console.log(`\nrail cells in the picture: ${railCells}  complete rows: ${fullRows}`);
  if (railCells || fullRows) failures++;
}

// What the whole thing is for: the solver must not search.
{
  const t0 = performance.now();
  const r = solve("HOLA MUNDO", "clears");
  const ms = performance.now() - t0;
  console.log(
    `solve("HOLA MUNDO", "clears"): ${ms.toFixed(1)}ms, ` +
    `${r.moves.length} drops, ok=${r.ok}, mode=${r.mode}`
  );
  if (!r.ok || r.mode !== "clears") failures++;
}

console.log(failures === 0 ? "\nall good\n" : `\n${failures} failures\n`);
process.exit(failures === 0 ? 0 : 1);
