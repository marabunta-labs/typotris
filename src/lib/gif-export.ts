/**
 * The build, as an animated GIF.
 *
 * The same animation that is on screen: pieces falling, rows flashing before they go,
 * and the theme's own colours. What it does not do is record the canvas. At watchable
 * speed that would take minutes of real time, and a screen recording of a page is a
 * much bigger file than a picture made of flat cells.
 *
 * So a second stage plays the same game as fast as the loop turns, and every so many
 * ticks a frame is written straight out as palette indices. That is also why the cells
 * are painted flat here rather than through stage-draw.ts: a canvas would have to be
 * read back and quantised, and the antialiasing along every block edge would turn a
 * ten-colour picture into thousands.
 */

import { COLS } from "./tetris-board";
import { PIECES } from "./tetris-pieces";
import { Stage, pieceIndex, layoutStage, type Track, type StageLayout } from "./player";
import { encodeGif, type GifFrame } from "./gif";
import type { Theme } from "./themes";

/**
 * Cell size in the exported GIF, chosen from how big the stage is.
 *
 * Every frame is a full picture, so the file grows with area × frames: ten letters side
 * by side at a fixed five pixels a cell came to a megabyte. Sizing the cell to keep the
 * frame around forty thousand pixels holds the file near half that, and a single letter
 * gets the extra pixels instead of wasting them.
 */
export function gifCell(layout: StageLayout): number {
  const cells = Math.max(1, layout.cols * layout.rows);
  return Math.max(3, Math.min(5, Math.round(Math.sqrt(40_000 / cells))));
}

/**
 * Pixels the whole file is allowed to draw: frames × width × height.
 *
 * The frame count follows from this rather than being fixed, and that is what makes the
 * pieces read as falling. A fixed three hundred frames spread over two hundred pieces is
 * one and a half frames each, so a piece appears near the top in one frame and is part
 * of the stack in the next: it looks like pieces blinking into place rather than
 * dropping. Trading the budget for frames on short messages gives three or four frames
 * per piece, which is a fall. Long messages stay choppy, because there is no version of
 * a thousand-piece build that is both smooth and a reasonable download.
 */
const PIXEL_BUDGET = 8_000_000;

/** Frames a file may have, whatever the budget says. */
const MIN_FRAMES = 60;
const MAX_FRAMES = 600;

/**
 * Frame delay bounds, and how much slower than the screen the file plays.
 *
 * A little slower on purpose: on screen the message is something you glance at while it
 * builds, and a downloaded loop is something people watch.
 */
const MIN_DELAY = 25;
const MAX_DELAY = 90;
const SLOWER = 1.5;

/**
 * Roughly how long the file should play for.
 *
 * Without this the two knobs multiply: more frames for a smoother fall, each held longer
 * because the file plays slower than the screen, and a two-letter message came out as
 * forty-eight seconds. The delay gives way rather than the frame count, since the frames
 * are what make it a fall.
 */
const TARGET_MS = 24_000;

/** How long the finished message is held before the loop comes round. */
const FINAL_MS = 1400;

export interface GifResult {
  bytes: Uint8Array;
  frames: number;
  width: number;
  height: number;
  /** Milliseconds the whole thing plays for. */
  durationMs: number;
  /** Pixels per cell, chosen from the stage size. */
  cell: number;
}

// Palette slots. The pieces take one each, in PIECES order.
const BOARD = 0;
const FLASH = 1;
const PIECE0 = 2;
const OUTLINE = 9;
const PAGE = 10;

export interface GifRequest {
  tracks: Track[];
  /** One board per character rather than one board with the message stacked up it. */
  horizontal: boolean;
  /** Those boards played all at once rather than one after another. */
  parallel: boolean;
  theme: Theme;
  /** Milliseconds a tick takes on screen, so the file plays at a related speed. */
  tickMs: number;
}

export async function messageGif(
  { tracks, horizontal, parallel, theme, tickMs }: GifRequest,
  onProgress?: (done: number) => void
): Promise<GifResult> {
  const layout = layoutStage(tracks, horizontal);
  const cellPx = gifCell(layout);
  const width = layout.cols * cellPx;
  const height = layout.rows * cellPx;

  const palette = new Array<string>(11).fill(theme.board);
  palette[BOARD] = theme.board;
  palette[FLASH] = theme.flash;
  theme.blocks.forEach((c, i) => { palette[PIECE0 + i] = c; });
  palette[OUTLINE] = isLight(theme.board) ? "#ffffff" : "#000000";
  palette[PAGE] = theme.page;

  // Cells hold the colour of the piece that filled them, not the theme's, so they have
  // to be translated on the way out. See themeColour in stage-draw.ts.
  const slotOf = new Map<string, number>(
    PIECES.map((p, i) => [p.color, PIECE0 + i])
  );

  // How many ticks the whole thing takes, measured rather than guessed: a dry run with
  // no rendering is cheap, and it is the only way to sample evenly from the first frame.
  const ticks = countTicks(tracks, parallel);
  const budget = Math.floor(PIXEL_BUDGET / Math.max(1, width * height));
  const maxFrames = Math.max(MIN_FRAMES, Math.min(MAX_FRAMES, budget));
  const every = Math.max(1, Math.ceil(ticks / Math.max(1, maxFrames - 2)));
  const estimatedFrames = Math.ceil(ticks / every) + 2;
  const cap = Math.max(MIN_DELAY, Math.floor(TARGET_MS / estimatedFrames));
  const delayMs = Math.round(
    Math.min(cap, MAX_DELAY, Math.max(MIN_DELAY, every * tickMs * SLOWER))
  );

  const stage = new Stage(tracks, false, parallel);
  const frames: GifFrame[] = [];

  frames.push({ pixels: paint(stage, layout, slotOf, cellPx), delayMs });

  for (let t = 1; !stage.finished && t <= ticks + 8; t++) {
    stage.step();
    if (t % every !== 0) continue;

    frames.push({ pixels: paint(stage, layout, slotOf, cellPx), delayMs });
    onProgress?.(Math.min(1, t / ticks));
    // Let the browser breathe: this runs on the main thread.
    if (frames.length % 10 === 0) await new Promise((r) => setTimeout(r, 0));
  }

  // Hold the finished message: that is the frame people actually want.
  frames.push({ pixels: paint(stage, layout, slotOf, cellPx), delayMs: FINAL_MS });

  return {
    bytes: encodeGif({ width, height, palette, frames }),
    frames: frames.length,
    width,
    height,
    durationMs: (frames.length - 1) * delayMs + FINAL_MS,
    cell: cellPx,
  };
}

/** Play the stage with nothing attached, to find out how long it runs. */
function countTicks(tracks: Track[], parallel: boolean): number {
  const stage = new Stage(tracks, false, parallel);
  const cap = tracks.reduce((n, t) => n + t.moves.length, 0) * 24 + 4096;
  let ticks = 0;
  while (stage.step() && ticks < cap) ticks++;
  return Math.max(1, ticks);
}

/** One frame, as palette indices. */
function paint(
  stage: Stage,
  layout: StageLayout,
  slotOf: Map<string, number>,
  cellPx: number
): Uint8Array {
  const width = layout.cols * cellPx;
  const height = layout.rows * cellPx;
  const px = new Uint8Array(width * height).fill(PAGE);

  const set = (row: number, col: number, index: number) => {
    for (let dy = 0; dy < cellPx; dy++) {
      const base = (row * cellPx + dy) * width + col * cellPx;
      px.fill(index, base, base + cellPx);
    }
  };

  /** A cell with a one-pixel outline, so the pieces are still visible one-coloured. */
  const cell = (row: number, col: number, index: number) => {
    set(row, col, index);
    const x0 = col * cellPx;
    const y0 = row * cellPx;
    for (let i = 0; i < cellPx; i++) {
      px[y0 * width + x0 + i] = OUTLINE;
      px[(y0 + cellPx - 1) * width + x0 + i] = OUTLINE;
      px[(y0 + i) * width + x0] = OUTLINE;
      px[(y0 + i) * width + x0 + cellPx - 1] = OUTLINE;
    }
  };

  layout.boards.forEach((box, i) => {
    const player = stage.players[i];
    if (!player) return;

    for (let r = 0; r < box.rows; r++) {
      for (let c = 0; c < COLS; c++) set(box.y + r, box.x + c, BOARD);
    }

    // Same frame the canvas draws, for the same reason: with several boards side by side
    // the letters have to look like separate games.
    if (layout.boards.length > 1) {
      const x0 = box.x * cellPx;
      const y0 = box.y * cellPx;
      const x1 = x0 + COLS * cellPx - 1;
      const y1 = y0 + box.rows * cellPx - 1;
      for (let x = x0; x <= x1; x++) {
        px[y0 * width + x] = OUTLINE;
        px[y1 * width + x] = OUTLINE;
      }
      for (let y = y0; y <= y1; y++) {
        px[y * width + x0] = OUTLINE;
        px[y * width + x1] = OUTLINE;
      }
    }

    const flashing = new Set(player.clearing());
    const lit = player.flashOn;
    const all = stage.flashAll;

    for (let r = 0; r < box.rows; r++) {
      for (let c = 0; c < COLS; c++) {
        const colour = player.board[r][c];
        if (!colour) continue;
        const index = all || (flashing.has(r) && lit)
          ? FLASH
          : slotOf.get(colour) ?? PIECE0;
        cell(box.y + r, box.x + c, index);
      }
    }

    const air = player.falling();
    if (!air) return;
    const index = PIECE0 + pieceIndex(air.piece);
    for (const [r, c] of air.cells) {
      if (r < 0 || r >= box.rows || c < 0 || c >= COLS) continue;
      cell(box.y + r, box.x + c, index);
    }
  });

  return px;
}

function isLight(hex: string): boolean {
  const h = hex.replace("#", "");
  const v = h.length === 3 ? h.split("").map((c) => c + c).join("") : h;
  const r = parseInt(v.slice(0, 2), 16);
  const g = parseInt(v.slice(2, 4), 16);
  const b = parseInt(v.slice(4, 6), 16);
  return (r * 299 + g * 587 + b * 114) / 1000 > 128;
}
