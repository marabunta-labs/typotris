/**
 * Precompute one recipe per character and write src/lib/recipes.generated.ts.
 *
 *     npm run recipes                  every character, writes the table
 *     npm run recipes -- A B HOLA      only these, printed, nothing written
 *     npm run recipes -- -v A          with a row-by-row trace of the search
 *
 * Nothing here ships to the browser. See unit-layout.ts for what a unit is and why
 * a recipe can be replayed at any height.
 */

import { FONT_CHARS } from "../src/lib/pixel-font";
import {
  unitRows, plinthRows, unitPlans, directCandidates, countCells,
  UNIT_ROWS, PLINTH_ROWS, type UnitShape,
} from "../src/lib/unit-layout";
import { buildUnit, type UnitBuild } from "../src/lib/builder-unit";
import { encodeMoves, type Recipe } from "../src/lib/recipe-codec";
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";

const SEEDS = 3;
const BUDGET = 200_000;

interface Attempt {
  build: UnitBuild;
  shape: UnitShape;
  rows: number;
}

/**
 * Search a character's recipe.
 *
 * Shapes come in order of how little they show, and within a shape the sets of
 * gravity-built rows in order of how few pieces they cost, so the first thing that
 * works is also the one to keep.
 */
function generate(ch: string, trace?: (m: string) => void): Attempt | null {
  for (const shape of unitPlans(ch)) {
    const rows = unitRows(ch, shape);
    const m = countCells(rows) / 2;
    const wantParity = ((rows.length - m) % 2 + 2) % 2;

    for (const direct of directCandidates(rows, wantParity)) {
      trace?.(`  shape ${JSON.stringify(shape)} direct {${[...direct].join(",")}}`);
      for (let seed = 0; seed < SEEDS; seed++) {
        const build = buildUnit({
          rows, onFloor: false, direct,
          seed: hash(ch) ^ (seed * 0x9e3779b9),
          budget: BUDGET,
          trace,
        });
        if (build) return { build, shape, rows: rows.length };
      }
    }
  }
  return null;
}

function generatePlinth(): UnitBuild | null {
  const rows = plinthRows();
  const m = countCells(rows) / 2;
  const wantParity = ((rows.length - m) % 2 + 2) % 2;

  for (const direct of directCandidates(rows, wantParity)) {
    for (let seed = 0; seed < SEEDS * 4; seed++) {
      const build = buildUnit({
        rows, onFloor: true, direct,
        seed: 0x5eed ^ (seed * 0x9e3779b9),
        budget: BUDGET,
      });
      if (build) return build;
    }
  }
  return null;
}

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function label(ch: string): string {
  return ch === " " ? "' '" : ` ${ch} `;
}

// ── Run ───────────────────────────────────────────────────────────────────────

const argv = process.argv.slice(2);
const verbose = argv.includes("-v");
const wanted = argv.filter((a) => a !== "-v").join("").toUpperCase();
const only = wanted.length > 0 ? [...new Set(wanted)] : null;
const chars = only ?? FONT_CHARS;
const trace = verbose ? (m: string) => console.log(`     ${m}`) : undefined;

const table: Record<string, Recipe> = {};
const failed: string[] = [];
const started = Date.now();

for (const ch of chars) {
  const t0 = Date.now();
  const got = generate(ch, trace);
  const ms = Date.now() - t0;

  if (!got) {
    failed.push(ch);
    console.log(`  ${label(ch)}  FAILED                            ${ms}ms`);
    continue;
  }

  const { build, shape, rows } = got;
  table[ch] = {
    extraSolid: shape.extraSolid,
    notches: shape.notches,
    rows,
    clears: build.clears,
    moves: encodeMoves(build.moves),
  };

  console.log(
    `  ${label(ch)}  ${String(build.moves.length).padStart(3)} pieces` +
    `  ${String(build.clears).padStart(2)} clears` +
    `  ${String(countCells(unitRows(ch, shape))).padStart(3)} cells` +
    `  ${rows} rows  ${shape.notches} notch` +
    `${shape.extraSolid ? ` +${shape.extraSolid} solid` : ""}` +
    `  ${ms}ms`
  );
}

let plinth: UnitBuild | null = null;
if (!only) {
  plinth = generatePlinth();
  console.log(
    plinth
      ? `  PLINTH  ${String(plinth.moves.length).padStart(3)} pieces  ${plinth.clears} clears`
      : `  PLINTH  FAILED`
  );
}

console.log(
  `\n${chars.length - failed.length}/${chars.length} characters in ` +
  `${((Date.now() - started) / 1000).toFixed(1)}s` +
  (failed.length ? `, missing: ${failed.map(label).join(" ")}` : "")
);

if (only) process.exit(failed.length ? 1 : 0);

if (failed.length || !plinth) {
  console.error("\nnot writing the table: every character and the plinth must build");
  process.exit(1);
}

const out = emit(table, plinth);
const path = resolve(import.meta.dirname, "../src/lib/recipes.generated.ts");
writeFileSync(path, out, "utf8");
console.log(`wrote ${path} (${(out.length / 1024).toFixed(1)} kB)`);

// ── Emit ──────────────────────────────────────────────────────────────────────

function emit(t: Record<string, Recipe>, plinthBuild: UnitBuild): string {
  const entries = Object.entries(t)
    .map(([ch, r]) =>
      `  ${JSON.stringify(ch)}: { extraSolid: ${r.extraSolid}, ` +
      `notches: ${r.notches}, rows: ${r.rows}, clears: ${r.clears},\n` +
      `    moves: ${JSON.stringify(r.moves)} },`
    )
    .join("\n");

  const drops = Object.values(t).reduce((n, r) => n + r.moves.length / 4, 0);

  return `/**
 * GENERATED FILE — do not edit by hand.
 *
 *     npm run recipes
 *
 * One recipe per character: the exact sequence of drops that builds that character as
 * a self-contained unit, standing on a whole divider row and leaving a whole divider
 * row behind. Rendering a message is a matter of stacking them, so nothing is
 * searched at runtime. See unit-layout.ts for the geometry, recipe-codec.ts for the
 * format, and recipes.ts for how a message is assembled.
 *
 * ${Object.keys(t).length} characters, ${drops} drops.
 */

import type { Recipe } from "./recipe-codec";

/** Whole rows at the bottom of the board, standing on the floor. Built once. */
export const PLINTH: Recipe = {
  extraSolid: 0, notches: 0, rows: ${PLINTH_ROWS}, clears: ${plinthBuild.clears},
  moves: ${JSON.stringify(encodeMoves(plinthBuild.moves))},
};

export const RECIPES: Record<string, Recipe> = {
${entries}
};

/** The geometry this table was generated against. Checked before it is used. */
export const GENERATED_UNIT_ROWS = ${UNIT_ROWS};
`;
}
