/**
 * The player — everything that happens between the solved move list and the screen.
 *
 * No React and no canvas: it owns the board, which piece is in the air, the score and
 * the loop, and it moves forward one tick at a time. That keeps the drawing code to
 * drawing, and it means the GIF export can run a second player as fast as it likes
 * and get frame-for-frame the same game.
 *
 * ── Spinning pieces ──────────────────────────────────────────────────────────
 *
 * A recipe says which rotation a piece lands in, nothing about how it got there. In a
 * real game you see it turn on the way down, so that is what is drawn: the piece
 * spawns a few quarter-turns short of its landing rotation and turns as it falls,
 * arriving in the right one with a row or two to spare. It is honest about the physics
 * — only the landing rotation ever touches the board — and it is the difference
 * between watching a game and watching a list being read out.
 */

import { PIECES, type Piece } from "./tetris-pieces";
import {
  createBoard, place, COLS, type Board,
} from "./tetris-board";
import type { GameMove } from "./tetris-solver";

/**
 * Rows a piece falls before landing.
 *
 * The single biggest lever on how long a message takes to watch, because it is paid once
 * per piece and a message is hundreds of pieces: every row here is a row of falling for
 * every piece in the message. Six is a drop you can follow; seven made a two-letter
 * message run for eighty-six seconds at the old default speed, which is why nobody ever
 * saw the loop come round.
 */
export const SPAWN_GAP = 10;

/** Ticks a completed row flashes before it goes. */
const FLASH_TICKS = 4;

/** Ticks the finished message is held before a looping run takes it apart. */
const HOLD_TICKS = 45;

/**
 * The changeover, in ticks: a flash over the whole picture, then it is erased.
 *
 * Rows are removed at whatever rate clears the board in `WIPE_TICKS`, rather than at a
 * fixed number of rows, so a two-letter board and a ten-letter one take the same time to
 * hand over. A fixed eight rows a tick cleared a short message in seven ticks, which at
 * any watchable speed is a hundred milliseconds: the picture did not wipe, it vanished.
 */
const WIPE_FLASH_TICKS = 8;
const WIPE_TICKS = 34;

export type WipeStyle = "down" | "up" | "flash";

/**
 * Changeovers take it in turns: erased downward, then upward, then a long flash and gone.
 *
 * The counter lives out here rather than on a stage because a stage is thrown away with
 * the message it played, and a variety that resets every time is not a variety at all.
 */
const WIPE_STYLES: WipeStyle[] = ["down", "up", "flash"];
let wipesSoFar = 0;

export type Phase =
  | { tag: "spawn" }
  | { tag: "falling"; move: GameMove; row: number; spin: number }
  | { tag: "flash"; move: GameMove; tick: number }
  | { tag: "done" };

export interface Score {
  points: number;
  lines: number;
  level: number;
  combo: number;
  pieces: number;
}

/** Points for clearing 1, 2, 3 or 4 rows at once, before the level multiplier. */
const LINE_POINTS = [0, 100, 300, 500, 800];

/**
 * One board, playing one move list to the end.
 *
 * What happens after the end — holding the picture, taking it apart, starting over,
 * moving to the next letter — belongs to the Stage below. A player only ever plays.
 */
export class Player {
  readonly rows: number;
  readonly moves: GameMove[];
  board: Board;
  phase: Phase = { tag: "spawn" };
  score: Score = { points: 0, lines: 0, level: 1, combo: 0, pieces: 0 };

  private index = 0;

  constructor(moves: GameMove[], rows: number) {
    this.moves = moves;
    this.rows = rows;
    this.board = createBoard(rows);
  }

  get finished(): boolean {
    return this.phase.tag === "done";
  }

  /** Pieces waiting to be dropped, soonest first. */
  next(count: number): Piece[] {
    const out: Piece[] = [];
    for (let i = this.index; i < this.moves.length && out.length < count; i++) {
      out.push(this.moves[i].piece);
    }
    return out;
  }

  /** How far through the message this run is, 0 to 1. */
  get progress(): number {
    if (this.moves.length === 0) return 1;
    return Math.min(1, this.index / this.moves.length);
  }

  /**
   * The piece in the air, as it should be drawn right now: where it is, and which
   * rotation it is showing on the way down.
   */
  falling(): { piece: Piece; cells: [number, number][]; ghost: [number, number][] } | null {
    if (this.phase.tag !== "falling") return null;
    const { move, row, spin } = this.phase;

    const turns = move.piece.rotations.length;
    const shown = ((move.rotation - spin) % turns + turns) % turns;

    // Turning changes the footprint, so the shown rotation is nudged sideways to sit
    // over the same ground as the landing one, then held inside the board.
    const offsets = move.piece.rotations[shown];
    const shift = centreOf(move.piece, move.rotation) - centreOf(move.piece, shown);
    const col = Math.min(
      Math.max(move.col + Math.round(shift), -minDc(offsets)),
      COLS - 1 - maxDc(offsets)
    );

    const cells: [number, number][] = offsets.map(([dr, dc]) => [row + dr, col + dc]);
    return { piece: move.piece, cells, ghost: move.cells };
  }

  /** Rows that are flashing because they are about to be cleared. */
  clearing(): number[] {
    return this.phase.tag === "flash" ? this.phase.move.clearedRows : [];
  }

  /** True on the ticks the flash should be lit. */
  get flashOn(): boolean {
    return this.phase.tag === "flash" && this.phase.tick % 2 === 0;
  }

  reset(): void {
    this.board = createBoard(this.rows);
    this.index = 0;
    this.phase = { tag: "spawn" };
    this.score = { points: 0, lines: 0, level: 1, combo: 0, pieces: 0 };
  }

  /** One tick of the game. Returns true while there is still something to draw. */
  step(): boolean {
    switch (this.phase.tag) {
      case "spawn": {
        if (this.index >= this.moves.length) {
          this.phase = { tag: "done" };
          break;
        }
        const move = this.moves[this.index++];
        const turns = move.piece.rotations.length;
        // Enough of a turn to be worth watching, and never so much that the piece is
        // still spinning as it lands.
        const spin = Math.min(turns - 1, Math.max(0, Math.floor(SPAWN_GAP / 2) - 1));
        this.phase = {
          tag: "falling",
          move,
          row: Math.max(-4, move.landRow - SPAWN_GAP),
          spin,
        };
        break;
      }

      case "falling": {
        const { move, row, spin } = this.phase;

        if (row + 1 >= move.landRow) {
          place(this.board, move.piece, move.rotation, move.landRow, move.col);
          this.score.pieces++;
          this.score.points += 2 * SPAWN_GAP;
          this.phase = move.clearedRows.length
            ? { tag: "flash", move, tick: 0 }
            : { tag: "spawn" };
          if (!move.clearedRows.length) this.score.combo = 0;
          break;
        }

        // Turn once every couple of rows, front-loaded so the piece is settled into
        // its landing rotation before it gets there.
        const left = move.landRow - row;
        const nextSpin = left <= 2 ? 0 : Math.min(spin, Math.floor((left - 2) / 2));
        this.phase = { tag: "falling", move, row: row + 1, spin: nextSpin };
        break;
      }

      case "flash": {
        const { move, tick } = this.phase;
        if (tick < FLASH_TICKS) {
          this.phase = { tag: "flash", move, tick: tick + 1 };
          break;
        }

        // Mirror the board's own clear: drop the finished rows and put the same number
        // of empty ones on top. Splicing them one at a time would use indices that
        // have already shifted.
        const gone = new Set(move.clearedRows);
        const kept = this.board.filter((_, r) => !gone.has(r));
        this.board.length = 0;
        for (let i = 0; i < gone.size; i++) this.board.push(new Array(COLS).fill(null));
        for (const row of kept) this.board.push(row);

        const n = gone.size;
        this.score.lines += n;
        this.score.combo++;
        this.score.level = Math.min(15, 1 + Math.floor(this.score.lines / 10));
        this.score.points +=
          (LINE_POINTS[Math.min(n, 4)] + 50 * (this.score.combo - 1)) * this.score.level;

        this.phase = { tag: "spawn" };
        break;
      }

      case "done":
        return false;
    }

    return true;
  }
}

// ── Stage ─────────────────────────────────────────────────────────────────────

export interface Track {
  /** What this board spells: the whole message, or one character of it. */
  label: string;
  moves: GameMove[];
  rows: number;
}

/**
 * One or more boards, played as a single performance.
 *
 * The vertical layout is one board with the whole message stacked up it. The
 * horizontal layout is one board per character, played left to right, each its own
 * game from an empty board: a letter's recipe already stands on its own plinth and
 * ends on its own divider, so a character is exactly as self-contained as a board is.
 *
 * Everything above this — the drawing, the scoreboard, the export — deals with a
 * stage and does not care which of the two it has.
 */
export class Stage {
  readonly tracks: Track[];
  readonly players: Player[];
  /** All boards at once, rather than one after another. */
  readonly parallel: boolean;
  /** Board being played. Past this, the boards are still empty. Always 0 in parallel. */
  active = 0;
  /** Goes up by one every time a looping stage starts over. */
  runs = 0;

  private loop: boolean;
  private phase: "playing" | "hold" | "wipe" | "done" = "playing";
  private tick = 0;
  /** What the wipe leads to: another run, or an empty stage handed to a new message. */
  private after: "restart" | "stop" = "restart";
  private style: WipeStyle = "down";

  constructor(tracks: Track[], loop = false, parallel = false) {
    this.tracks = tracks;
    this.players = tracks.map((t) => new Player(t.moves, t.rows));
    this.parallel = parallel;
    this.loop = loop;
    if (tracks.length === 0) this.phase = "done";
  }

  setLoop(on: boolean): void {
    this.loop = on;
    if (on && this.phase === "done") { this.phase = "hold"; this.tick = 0; }
  }

  /**
   * Take the picture apart and stop there.
   *
   * For handing the board over to a different message: the page asks for this, waits for
   * it to finish, and only then swaps the text. Without it a new message replaces the old
   * one between two frames, and a cut that hard reads as a glitch rather than a change.
   */
  clearOut(): void {
    if (this.phase === "done" && this.players.every((p) => isEmpty(p.board))) return;
    this.beginWipe("stop");
  }

  private beginWipe(after: "restart" | "stop"): void {
    this.phase = "wipe";
    this.tick = 0;
    this.after = after;
    this.style = WIPE_STYLES[wipesSoFar++ % WIPE_STYLES.length];
  }

  get finished(): boolean {
    return this.phase === "done";
  }

  get settled(): boolean {
    return this.phase !== "playing";
  }

  /** True on the ticks the whole picture should be lit, at the start of a changeover. */
  get flashAll(): boolean {
    if (this.phase !== "wipe") return false;
    const flashFor = this.style === "flash" ? WIPE_FLASH_TICKS * 3 : WIPE_FLASH_TICKS;
    return this.tick <= flashFor && this.tick % 2 === 1;
  }

  /** Total across every board, so the scoreboard reads for the whole message. */
  get score(): Score {
    const total: Score = { points: 0, lines: 0, level: 1, combo: 0, pieces: 0 };
    for (const p of this.players) {
      total.points += p.score.points;
      total.lines += p.score.lines;
      total.pieces += p.score.pieces;
      total.combo = Math.max(total.combo, p.score.combo);
      total.level = Math.max(total.level, p.score.level);
    }
    return total;
  }

  get progress(): number {
    const all = this.tracks.reduce((n, t) => n + t.moves.length, 0);
    if (all === 0) return 1;
    const done = this.players.reduce((n, p) => n + p.score.pieces, 0);
    return Math.min(1, done / all);
  }

  /**
   * The queue.
   *
   * One board at a time: what is coming on that board, topped up from the next one.
   * All boards at once: the next piece from each of them, left to right, which is what
   * is genuinely about to happen.
   */
  next(count: number): Piece[] {
    if (this.parallel) {
      const out: Piece[] = [];
      for (const p of this.players) {
        if (out.length >= count) break;
        out.push(...p.next(1));
      }
      return out;
    }

    const out = this.players[this.active]?.next(count) ?? [];
    for (let i = this.active + 1; i < this.players.length && out.length < count; i++) {
      out.push(...this.players[i].next(count - out.length));
    }
    return out;
  }

  reset(): void {
    for (const p of this.players) p.reset();
    this.active = 0;
    this.phase = "playing";
    this.tick = 0;
    this.after = "restart";
  }

  /** One tick. Returns true while there is still something to draw. */
  step(): boolean {
    switch (this.phase) {
      case "playing": {
        if (this.parallel) {
          let anyPlaying = false;
          for (const p of this.players) {
            if (p.finished) continue;
            p.step();
            anyPlaying = true;
          }
          if (!anyPlaying) { this.phase = this.loop ? "hold" : "done"; this.tick = 0; }
          break;
        }

        const player = this.players[this.active];
        if (!player) { this.phase = this.loop ? "hold" : "done"; this.tick = 0; break; }

        // A track's own player never loops; the stage decides what happens at the end.
        if (player.finished) {
          if (this.active + 1 < this.players.length) {
            this.active++;
          } else {
            this.phase = this.loop ? "hold" : "done";
            this.tick = 0;
          }
          break;
        }
        player.step();
        break;
      }

      case "hold": {
        if (this.tick++ < HOLD_TICKS) break;
        if (this.loop) this.beginWipe("restart");
        else { this.phase = "done"; this.tick = 0; }
        break;
      }

      case "wipe": {
        const t = this.tick++;

        // Flash the whole picture first. It is what says "this one is done" before
        // anything moves, and it is the only moment the message is ever seen whole and
        // still. The flash-only style just holds it longer and then drops the lot.
        const flashFor = this.style === "flash" ? WIPE_FLASH_TICKS * 3 : WIPE_FLASH_TICKS;
        if (t < flashFor) break;

        const step = t - flashFor;
        let anyLeft = false;

        for (const p of this.players) {
          if (this.style === "flash") {
            for (let row = 0; row < p.rows; row++) p.board[row] = new Array(COLS).fill(null);
            continue;
          }
          // Erased a row at a time, on every board at once, from whichever end this
          // changeover's turn it is.
          const rate = Math.max(1, Math.ceil(p.rows / WIPE_TICKS));
          const from = step * rate;
          for (let i = 0; i < rate; i++) {
            const n = from + i;
            if (n >= p.rows) continue;
            const row = this.style === "up" ? p.rows - 1 - n : n;
            p.board[row] = new Array(COLS).fill(null);
          }
          if (from + rate < p.rows) anyLeft = true;
        }

        if (!anyLeft) {
          if (this.after === "stop") {
            this.phase = "done";
            this.tick = 0;
          } else {
            this.runs++;
            this.reset();
          }
        }
        break;
      }

      case "done":
        return false;
    }

    return true;
  }
}

function isEmpty(board: Board): boolean {
  return board.every((row) => row.every((c) => c === null));
}

// ── Layout ────────────────────────────────────────────────────────────────────

export interface BoardBox {
  /** Top-left corner, in cells. */
  x: number;
  y: number;
  rows: number;
}

export interface StageLayout {
  boards: BoardBox[];
  /** Size of the whole stage, in cells. */
  cols: number;
  rows: number;
}

/**
 * Columns of empty space between boards in the horizontal layout.
 *
 * Two, plus the frame each board is drawn with. One column was not enough: when a row
 * clears on one board and the stack above it drops, the eye reads that movement as
 * belonging to whatever is next to it, and the letters stop looking like separate games.
 */
export const GUTTER = 2;

/**
 * Where each board sits, in cells.
 *
 * Shared by the canvas and the GIF export so the two cannot drift. Boards in the
 * horizontal layout are lined up along their floors, which is what makes a row of
 * letters sit on a common baseline even though a letter's unit can be a row taller
 * than its neighbour's.
 */
export function layoutStage(tracks: Track[], horizontal: boolean): StageLayout {
  if (!horizontal) {
    return {
      boards: tracks.map((t) => ({ x: 0, y: 0, rows: t.rows })),
      cols: COLS,
      rows: tracks[0]?.rows ?? 20,
    };
  }

  const tallest = Math.max(1, ...tracks.map((t) => t.rows));
  return {
    boards: tracks.map((t, i) => ({
      x: i * (COLS + GUTTER),
      y: tallest - t.rows,
      rows: t.rows,
    })),
    cols: tracks.length * (COLS + GUTTER) - GUTTER,
    rows: tallest,
  };
}

// ── Piece geometry ────────────────────────────────────────────────────────────

function minDc(offsets: readonly [number, number][]): number {
  let v = Infinity;
  for (const [, dc] of offsets) v = Math.min(v, dc);
  return v;
}

function maxDc(offsets: readonly [number, number][]): number {
  let v = -Infinity;
  for (const [, dc] of offsets) v = Math.max(v, dc);
  return v;
}

function centreOf(piece: Piece, rotation: number): number {
  const offsets = piece.rotations[rotation];
  return (minDc(offsets) + maxDc(offsets)) / 2;
}

/** Index of a piece in PIECES, for palettes and the next-piece panel. */
export function pieceIndex(piece: Piece): number {
  const i = PIECES.indexOf(piece);
  return i < 0 ? 0 : i;
}
