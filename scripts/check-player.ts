/**
 * Check the parts between the solved move list and the screen.
 *
 *     npm run player:check
 *
 * Four things, none of which the recipe check covers:
 *
 * The player has its own copy of the line clear, because it applies the rows the solver
 * already worked out rather than working them out again. If those two ever disagree the
 * animation would drift away from the picture it is supposed to draw, so the finished
 * board is compared against the target cell by cell.
 *
 * The horizontal layout plays one board per character, so each of those has to end up
 * holding that character's own picture.
 *
 * The loop has to leave the boards exactly as it found them, or a second run would build
 * the message on top of leftovers.
 *
 * And the GIF export is decoded back, so a broken frame shows up here rather than in
 * whatever the file is opened with.
 */

import { solve } from "../src/lib/tetris-solver";
import { Stage, layoutStage, type Track } from "../src/lib/player";
import { WORKSPACE_ROWS, PLINTH_ROWS } from "../src/lib/unit-layout";
import { messageGif } from "../src/lib/gif-export";
import { THEMES } from "../src/lib/themes";
import { FILL, GAP } from "../src/lib/pixel-font";
import { COLS } from "../src/lib/tetris-board";
import type { PixelGrid } from "../src/lib/pixel-font";
import { decodeGif } from "./gif-decode";

let failures = 0;

function fail(what: string, why: string): void {
  console.log(`  ${what.padEnd(28)} FAILED  ${why}`);
  failures++;
}

/** Run a stage to a standstill, or until it is clearly not going to stop. */
function run(stage: Stage, limit: number): boolean {
  for (let i = 0; i < limit; i++) if (!stage.step()) return true;
  return false;
}

/**
 * Cells that came out wrong.
 *
 * FILL has to be filled and GAP has to be empty. FLEX is neither: those are the spare
 * rows above the message that the stencil builder is allowed to spill its leftovers
 * into, so counting them either way would be counting something that was never decided.
 */
function cellsWrong(board: (string | null)[][], target: PixelGrid, rows: number): number {
  let wrong = 0;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < COLS; c++) {
      const filled = board[r][c] !== null;
      if (target[r][c] === FILL && !filled) wrong++;
      if (target[r][c] === GAP && filled) wrong++;
    }
  }
  return wrong;
}

// ── Vertical: one board draws the whole picture ───────────────────────────────

console.log("\nvertical, one board");

for (const text of ["OK", "HOLA", "A1", "▚♥", "↑↓←→", "TYPOTRIS"]) {
  for (const mode of ["clears", "stencil"] as const) {
    const r = solve(text, mode);
    const tracks: Track[] = [{ label: text, moves: r.moves, rows: r.totalRows }];
    const stage = new Stage(tracks, false);
    const ticks = r.moves.length * 24 + 4096;
    const what = `${text} · ${mode}`;

    if (!run(stage, ticks)) { fail(what, `still going after ${ticks} ticks`); continue; }

    const wrong = cellsWrong(stage.players[0].board, r.target, r.totalRows);
    if (wrong > 0) { fail(what, `${wrong} cells differ from the target`); continue; }

    const { points, lines, pieces } = stage.score;
    console.log(
      `  ${what.padEnd(28)} ok  ${String(pieces).padStart(4)} pieces` +
      `  ${String(lines).padStart(3)} lines  ${points.toLocaleString("en-GB").padStart(9)} pts`
    );
  }
}

// ── Horizontal: one board per character ───────────────────────────────────────

console.log("\nhorizontal, one board per character");

for (const text of ["OK", "HOLA", "▚♥"]) {
  const chars = [...text];
  const solved = chars.map((ch) => solve(ch, "clears"));
  const tracks: Track[] = solved.map((r, i) => ({
    label: chars[i], moves: r.moves, rows: r.totalRows,
  }));
  const stage = new Stage(tracks, false);
  const ticks = tracks.reduce((n, t) => n + t.moves.length, 0) * 24 + 4096;

  if (!run(stage, ticks)) { fail(text, `still going after ${ticks} ticks`); continue; }

  let wrong = 0;
  solved.forEach((r, i) => {
    wrong += cellsWrong(stage.players[i].board, r.target, r.totalRows);
  });
  if (wrong > 0) { fail(text, `${wrong} cells differ across the boards`); continue; }

  const layout = layoutStage(tracks, true);
  console.log(
    `  ${text.padEnd(28)} ok  ${tracks.length} boards` +
    `  ${layout.cols}x${layout.rows} cells  ${stage.score.pieces} pieces`
  );
}

// ── Reading upwards ───────────────────────────────────────────────────────────

/**
 * A vertical message read from the floor up is the same message with its characters in
 * the other order, and that is the whole implementation: the board is built from the
 * bottom, so whatever goes in last ends up on top.
 *
 * What that leans on is that the bottom unit of a message really is the last character's,
 * unchanged from the character on its own. So: build "OK" backwards and check the unit
 * sitting on the plinth is exactly the one "O" builds by itself.
 */
console.log("\nreading upwards");
{
  const text = "OK";
  const first = [...text][0];
  const reversed = [...text].reverse().join("");

  const alone = solve(first, "clears");
  const message = solve(reversed, "clears");

  // A single character's board is headroom, the unit, then the plinth.
  const unitRowCount = alone.totalRows - WORKSPACE_ROWS - PLINTH_ROWS;
  const aloneTop = WORKSPACE_ROWS;
  const messageTop = message.totalRows - PLINTH_ROWS - unitRowCount;

  let wrong = 0;
  for (let i = 0; i < unitRowCount; i++) {
    for (let c = 0; c < COLS; c++) {
      if (alone.target[aloneTop + i][c] !== message.target[messageTop + i][c]) wrong++;
    }
  }

  if (wrong) fail(`${text} upwards`, `${wrong} cells differ from "${first}" on its own`);
  else {
    console.log(
      `  ${`${text} upwards`.padEnd(28)} ok  "${first}" is the unit on the plinth`
    );
  }
}

// ── All boards at once ────────────────────────────────────────────────────────

console.log("\nparallel, every board at once");

for (const text of ["OK", "HOLA"]) {
  const chars = [...text];
  const solved = chars.map((ch) => solve(ch, "clears"));
  const tracks: Track[] = solved.map((r, i) => ({
    label: chars[i], moves: r.moves, rows: r.totalRows,
  }));

  const parallel = new Stage(tracks, false, true);
  const sequential = new Stage(tracks, false, false);
  const cap = tracks.reduce((n, t) => n + t.moves.length, 0) * 24 + 4096;

  let ticksParallel = 0;
  while (parallel.step() && ticksParallel < cap) ticksParallel++;
  let ticksSequential = 0;
  while (sequential.step() && ticksSequential < cap) ticksSequential++;

  let wrong = 0;
  solved.forEach((r, i) => {
    wrong += cellsWrong(parallel.players[i].board, r.target, r.totalRows);
  });

  if (wrong > 0) { fail(`${text} · parallel`, `${wrong} cells differ`); continue; }
  // The point of playing them together is that it takes as long as the slowest board
  // rather than the sum of all of them.
  if (ticksParallel >= ticksSequential) {
    fail(`${text} · parallel`, `${ticksParallel} ticks is no quicker than ${ticksSequential}`);
    continue;
  }

  console.log(
    `  ${`${text} · parallel`.padEnd(28)} ok  ${ticksParallel} ticks` +
    ` against ${ticksSequential} one at a time`
  );
}

// ── Handing the board over ────────────────────────────────────────────────────

console.log("\nclearing out for a new message");
{
  const r = solve("HOLA", "clears");
  const tracks: Track[] = [{ label: "HOLA", moves: r.moves, rows: r.totalRows }];
  const stage = new Stage(tracks, true);

  // Part way through, ask for the boards to be cleared and check they end up empty and
  // stay that way rather than looping round again.
  for (let i = 0; i < r.moves.length * 4; i++) stage.step();
  stage.clearOut();

  let ticks = 0;
  while (stage.step() && ticks < 4096) ticks++;

  const empty = stage.players.every((p) => p.board.every((row) => row.every((c) => !c)));
  if (!empty) fail("clearOut", "boards are not empty");
  else if (!stage.finished) fail("clearOut", "stage did not settle");
  else console.log(`  ${"HOLA, handed over".padEnd(28)} ok  cleared in ${ticks} ticks`);
}

// ── Looping leaves nothing behind ─────────────────────────────────────────────

console.log("\nloop clears the boards between runs");

for (const horizontal of [false, true]) {
  const text = "OK";
  const chars = horizontal ? [...text] : [text];
  const solved = chars.map((ch) => solve(ch, "clears"));
  const tracks: Track[] = solved.map((r, i) => ({
    label: chars[i], moves: r.moves, rows: r.totalRows,
  }));

  const stage = new Stage(tracks, true);
  const ticks = tracks.reduce((n, t) => n + t.moves.length, 0) * 24 + 8192;
  const what = `${text} · ${horizontal ? "horizontal" : "vertical"}`;

  let sawEmpty = false;
  let ok = false;
  for (let i = 0; i < ticks * 3; i++) {
    stage.step();
    if (stage.runs === 1 && !sawEmpty) {
      sawEmpty = stage.players.every((p) => p.board.every((row) => row.every((c) => !c)));
      if (!sawEmpty) { fail(what, "second run started on a dirty board"); break; }
    }
    // Settled, not "last piece landed": the rows that piece completes go a few ticks
    // later, so comparing any earlier would compare a half-cleared board.
    if (stage.runs === 1 && sawEmpty && stage.settled) { ok = true; break; }
  }

  if (!ok) { fail(what, "never came round to a settled second run"); continue; }

  let wrong = 0;
  solved.forEach((r, i) => {
    wrong += cellsWrong(stage.players[i].board, r.target, r.totalRows);
  });
  if (wrong) fail(what, `${wrong} cells differ on the second run`);
  else console.log(`  ${what.padEnd(28)} ok  run 2 rebuilt the same picture`);
}

// ── The GIF is a GIF, and it moves ────────────────────────────────────────────

console.log("\ngif export");

const GIF_CASES = [
  { theme: 0, horizontal: false, parallel: false },
  { theme: 3, horizontal: false, parallel: false },
  { theme: 0, horizontal: true, parallel: false },
  { theme: 0, horizontal: true, parallel: true },
] as const;

for (const c of GIF_CASES) {
  const theme = THEMES[c.theme];
  const text = "OK";
  const chars = c.horizontal ? [...text] : [text];
  const solved = chars.map((ch) => solve(ch, "clears"));
  const tracks: Track[] = solved.map((r, i) => ({
    label: chars[i], moves: r.moves, rows: r.totalRows,
  }));

  const gif = await messageGif({
    tracks, horizontal: c.horizontal, parallel: c.parallel, theme, tickMs: 20,
  });
  const layoutOf = c.horizontal;
  const what = `${text} · ${theme.label} · ` +
    (c.parallel ? "at once" : c.horizontal ? "horiz" : "vert");

  try {
    const back = decodeGif(gif.bytes);
    const layout = layoutStage(tracks, layoutOf);

    if (back.width !== layout.cols * gif.cell || back.height !== layout.rows * gif.cell) {
      throw new Error(`came back ${back.width}x${back.height}`);
    }
    if (back.frames.length !== gif.frames) {
      throw new Error(`${back.frames.length} frames, wrote ${gif.frames}`);
    }
    if (back.loops !== 0) throw new Error("does not loop");

    // The point of this export is that it animates, so the middle frames must differ
    // from each other rather than the file being one picture repeated.
    const digest = (i: number) => back.frames[i].pixels.reduce((n, v) => n + v, 0);
    const first = digest(0);
    const mid = digest(Math.floor(back.frames.length / 2));
    const last = digest(back.frames.length - 1);
    if (first === mid || mid === last) {
      throw new Error("frames do not change: the animation is static");
    }

    console.log(
      `  ${what.padEnd(28)} ok  ${back.frames.length} frames` +
      `  ${(gif.bytes.length / 1024).toFixed(0)} kB` +
      `  ${back.width}x${back.height}` +
      `  ${(gif.durationMs / 1000).toFixed(1)}s`
    );
  } catch (err) {
    fail(what, (err as Error).message);
  }
}

console.log(failures === 0 ? "\nall good\n" : `\n${failures} failures\n`);
process.exit(failures === 0 ? 0 : 1);
