/**
 * Painting a stage.
 *
 * One function, used by the live canvas and by the GIF export, so that what gets
 * downloaded is what was on screen. The only difference between the two is the cell
 * size and whether the bevels and grid lines are worth drawing at that size.
 */

import { COLS } from "./tetris-board";
import { PIECES } from "./tetris-pieces";
import { pieceIndex, type Stage, type StageLayout } from "./player";
import type { Theme } from "./themes";

/**
 * The board stores each cell as the colour of the piece that filled it, because that
 * is what the physics hands back. A theme therefore cannot be applied by drawing what
 * is in the cell: it has to be translated. Missing this is why the themes used to
 * repaint only the piece in the air and leave the whole stack in arcade colours.
 */
const palettes = new WeakMap<Theme, Map<string, string>>();

export function themeColour(theme: Theme, stored: string): string {
  let map = palettes.get(theme);
  if (!map) {
    map = new Map(PIECES.map((p, i) => [p.color, theme.blocks[i]]));
    palettes.set(theme, map);
  }
  return map.get(stored) ?? stored;
}

export interface DrawOptions {
  cell: number;
  layout: StageLayout;
  theme: Theme;
  /** Grid lines and bevels are dropped below this cell size: they turn to mud. */
  detail?: boolean;
}

export function drawStage(
  ctx: CanvasRenderingContext2D,
  stage: Stage,
  { cell, layout, theme, detail = true }: DrawOptions
): void {
  const w = layout.cols * cell;
  const h = layout.rows * cell;

  ctx.fillStyle = theme.page;
  ctx.fillRect(0, 0, w, h);

  layout.boards.forEach((box, i) => {
    const player = stage.players[i];
    if (!player) return;

    const ox = box.x * cell;
    const oy = box.y * cell;
    const bw = COLS * cell;
    const bh = box.rows * cell;

    ctx.fillStyle = theme.board;
    ctx.fillRect(ox, oy, bw, bh);

    // Each board gets its own frame when there is more than one, so a letter reads as
    // its own screen. Without it a row clearing on one board looks like it belongs to
    // the letter beside it.
    if (layout.boards.length > 1) {
      ctx.strokeStyle = `${theme.accent}55`;
      ctx.lineWidth = 1;
      ctx.strokeRect(ox - 0.5, oy - 0.5, bw + 1, bh + 1);
    }

    if (detail && cell >= 7) {
      ctx.strokeStyle = theme.grid;
      ctx.lineWidth = 0.5;
      for (let r = 0; r <= box.rows; r++) {
        ctx.beginPath();
        ctx.moveTo(ox, oy + r * cell);
        ctx.lineTo(ox + COLS * cell, oy + r * cell);
        ctx.stroke();
      }
      for (let c = 0; c <= COLS; c++) {
        ctx.beginPath();
        ctx.moveTo(ox + c * cell, oy);
        ctx.lineTo(ox + c * cell, oy + box.rows * cell);
        ctx.stroke();
      }
    }

    const flashing = new Set(player.clearing());
    const lit = player.flashOn;
    const all = stage.flashAll;

    for (let r = 0; r < box.rows; r++) {
      for (let c = 0; c < COLS; c++) {
        const stored = player.board[r][c];
        if (!stored) continue;
        block(
          ctx, ox + c * cell, oy + r * cell, cell,
          all || (flashing.has(r) && lit) ? theme.flash : themeColour(theme, stored),
          theme, detail
        );
      }
    }

    const air = player.falling();
    if (!air) return;

    const colour = theme.blocks[pieceIndex(air.piece)];
    if (detail && cell >= 9) {
      for (const [r, c] of air.ghost) {
        ctx.strokeStyle = `${theme.accent}33`;
        ctx.lineWidth = 1;
        ctx.strokeRect(ox + c * cell + 1.5, oy + r * cell + 1.5, cell - 3, cell - 3);
      }
    }
    for (const [r, c] of air.cells) {
      if (r < 0 || r >= box.rows || c < 0 || c >= COLS) continue;
      block(ctx, ox + c * cell, oy + r * cell, cell, colour, theme, detail);
    }
  });
}

function block(
  ctx: CanvasRenderingContext2D,
  x: number, y: number, size: number,
  colour: string, theme: Theme, detail: boolean
): void {
  const inset = detail && size >= 10 ? 1 : 0;
  const s = size - inset * 2;

  ctx.fillStyle = colour;
  ctx.fillRect(x + inset, y + inset, s, s);

  // With one colour for every piece the outline is not decoration: it is the only
  // thing that shows the wall was built out of pieces.
  if (theme.stroke && size >= 4) {
    ctx.strokeStyle = theme.stroke;
    ctx.lineWidth = 1;
    ctx.strokeRect(x + inset + 0.5, y + inset + 0.5, s - 1, s - 1);
  }

  if (detail && theme.bevel && size >= 10) {
    const edge = Math.max(1, Math.floor(size / 12));
    ctx.fillStyle = "rgba(255,255,255,0.26)";
    ctx.fillRect(x + inset, y + inset, s, edge);
    ctx.fillRect(x + inset, y + inset, edge, s);
    ctx.fillStyle = "rgba(0,0,0,0.38)";
    ctx.fillRect(x + inset, y + inset + s - edge, s, edge);
    ctx.fillRect(x + inset + s - edge, y + inset, edge, s);
  }
}
