"use client";

import {
  useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState,
} from "react";
import { solve, type BuildMode, type SolveResult } from "@/lib/tetris-solver";
import { Stage, layoutStage, type Score, type Track } from "@/lib/player";
import { drawStage } from "@/lib/stage-draw";
import { messageGif } from "@/lib/gif-export";
import { type Theme } from "@/lib/themes";
import { type Piece } from "@/lib/tetris-pieces";

/**
 * How the message is laid out.
 *
 *   vertical    one board, the message stacked up it
 *   horizontal  one board per character, side by side
 *
 * Each has one choice of its own: which way a vertical message reads, and whether the
 * horizontal boards are played one at a time or together. See `TetrisGridProps`.
 */
export type Axis = "vertical" | "horizontal";

export interface GridHandle {
  /** The stage as it looks right now. */
  png(): Promise<Blob | null>;
  /** The whole build as an animated GIF, replayed offscreen. */
  gif(onProgress?: (done: number) => void): Promise<Blob | null>;
  /** Start the message again from empty boards. */
  restart(): void;
  /** Take the picture apart and settle empty. Resolves when the boards are clear. */
  wipe(): Promise<void>;
}

export interface Progress {
  score: Score;
  next: Piece[];
  progress: number;
  finished: boolean;
  runs: number;
}

export interface Status {
  ok: boolean;
  pieces: number;
  clears: number;
  nicks: number;
  notches: number;
  rows: number;
}

interface TetrisGridProps {
  text: string;
  mode: BuildMode;
  theme: Theme;
  axis?: Axis;
  /**
   * Vertical only: read the message from the floor up instead of from the top down.
   *
   * A board is built from the bottom, so the last character is the first one placed and
   * the first character ends up on top. Reading upwards is the same picture with the
   * characters in the other order, which is all this does: it hands the solver the
   * message backwards. Nothing about the physics changes.
   */
  reverse?: boolean;
  /** Horizontal only: play every board at once rather than left to right. */
  parallel?: boolean;
  /** Changing this replays the message with a different piece sequence. */
  seed?: number;
  /** Milliseconds per row of fall. */
  speed?: number;
  /** Keep taking the message apart and building it again. */
  loop?: boolean;
  maxHeight?: number;
  maxWidth?: number;
  onStatus?: (s: Status) => void;
  onProgress?: (p: Progress) => void;
  handleRef?: React.Ref<GridHandle>;
}

export default function TetrisGrid({
  text, mode, theme, axis = "vertical", reverse = false, parallel = false,
  seed = 0, speed = 45, loop = false,
  maxHeight = 540, maxWidth = 720, onStatus, onProgress, handleRef,
}: TetrisGridProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stageRef = useRef<Stage | null>(null);
  const speedRef = useRef(speed);
  const themeRef = useRef(theme);
  const [finished, setFinished] = useState(false);

  // Speed and theme are read live from refs rather than being dependencies of the
  // animation. As dependencies they tore the effect down and restarted it, so nudging
  // the slider threw away the game in progress and began the message again.
  useEffect(() => { speedRef.current = speed; }, [speed]);
  useEffect(() => { themeRef.current = theme; }, [theme]);

  const trimmed = text.trim();
  const key = `${trimmed}|${mode}|${axis}|${reverse}|${parallel}|${seed}`;

  // Clears mode is precomputed: solving is a few hundred piece drops replayed from a
  // table, single-digit milliseconds, so it happens during render.
  const instant = useMemo(
    () => (trimmed && mode === "clears" ? solveStage(trimmed, mode, seed, axis, reverse) : null),
    [trimmed, mode, seed, axis, reverse]
  );

  // Stencil mode still searches, and can take seconds on a longer message. Doing that
  // during a render left the page looking dead: no text, no board, nothing. So it runs
  // after a paint, which is what makes the loading state visible. Whether the search is
  // still going is derived from whether the stored answer is for the message being asked
  // about, so no state is set on the way in.
  const [searched, setSearched] = useState<{ key: string; solved: Solved } | null>(null);

  useEffect(() => {
    if (!trimmed || mode === "clears") return;

    let cancelled = false;
    const id = setTimeout(() => {
      const solved = solveStage(trimmed, mode, seed, axis, reverse);
      if (!cancelled) {
        setSearched({
          key: `${trimmed}|${mode}|${axis}|${reverse}|${parallel}|${seed}`,
          solved,
        });
      }
    }, 40);

    return () => { cancelled = true; clearTimeout(id); };
  }, [trimmed, mode, seed, axis, reverse, parallel]);

  const solved = instant ?? (searched?.key === key ? searched.solved : null);
  const computing = Boolean(trimmed) && !solved;

  const tracks = useMemo(() => solved?.tracks ?? [], [solved]);
  const horizontal = axis === "horizontal";
  const layout = useMemo(() => layoutStage(tracks, horizontal), [tracks, horizontal]);

  // Derive the cell size from the space available in both directions. The horizontal
  // layout is what makes the width matter: ten letters side by side is a hundred and
  // ten columns, so the height budget alone would run it off the page.
  const cell = Math.max(
    2,
    Math.min(30, Math.floor(maxHeight / layout.rows), Math.floor(maxWidth / layout.cols))
  );
  const canvasW = layout.cols * cell;
  const canvasH = layout.rows * cell;

  // Report what the solver managed, so the UI can be honest about it.
  useEffect(() => {
    if (solved && onStatus) onStatus(solved.status);
  }, [solved, onStatus]);

  useEffect(() => { stageRef.current?.setLoop(loop); }, [loop]);

  // ── The game ────────────────────────────────────────────────────────────────

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const maybeCtx = canvas.getContext("2d");
    if (!maybeCtx) return;
    // Narrowing does not survive into the frame callback below, so it is pinned here.
    const ctx: CanvasRenderingContext2D = maybeCtx;

    const stage = new Stage(tracks, loop, parallel);
    stageRef.current = stage;
    setFinished(false);

    let raf: number | null = null;
    let last = 0;
    let acc = 0;
    let sinceReport = 0;
    let wasFinished = false;

    const report = () => {
      onProgress?.({
        score: stage.score,
        next: stage.next(5),
        progress: stage.progress,
        finished: stage.finished,
        runs: stage.runs,
      });
    };

    const paint = () => {
      drawStage(ctx, stage, { cell, layout, theme: themeRef.current });
    };

    report();
    paint();

    // The frame loop keeps turning after the message is finished, doing nothing until
    // there is something to do. Stopping it looked tidier and broke the replay button:
    // resetting the stage left an empty board with no loop left to draw it.
    function frame(ts: number) {
      if (!last) last = ts;
      acc += ts - last;
      sinceReport += ts - last;
      last = ts;

      const tick = speedRef.current;
      let steps = 0;
      while (acc >= tick && steps < 16) {
        acc -= tick;
        if (!stage.step()) break;
        steps++;
      }

      if (steps > 0) {
        paint();
        // The scoreboard only needs to keep up with the eye, not the frame rate.
        if (sinceReport > 90) { sinceReport = 0; report(); }
      }

      if (stage.finished !== wasFinished) {
        wasFinished = stage.finished;
        setFinished(stage.finished);
        report();
      }

      raf = requestAnimationFrame(frame);
    }

    raf = requestAnimationFrame(frame);
    return () => { if (raf !== null) cancelAnimationFrame(raf); };
    // `speed`, `theme` and `loop` are deliberately absent: they are picked up live so
    // that changing them does not restart the game.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tracks, layout, cell, parallel, onProgress]);

  // Repaint on a theme change even while the stage is sitting finished.
  useEffect(() => {
    const ctx = canvasRef.current?.getContext("2d") ?? null;
    const stage = stageRef.current;
    if (ctx && stage) drawStage(ctx, stage, { cell, layout, theme });
  }, [theme, cell, layout]);

  // ── Export ──────────────────────────────────────────────────────────────────

  const png = useCallback(async (): Promise<Blob | null> => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    return new Promise((resolve) => canvas.toBlob((b) => resolve(b), "image/png"));
  }, []);

  const gif = useCallback(async (
    onGifProgress?: (done: number) => void
  ): Promise<Blob | null> => {
    if (tracks.length === 0) return null;
    const { bytes } = await messageGif(
      {
        tracks,
        horizontal,
        parallel,
        theme: themeRef.current,
        tickMs: speedRef.current,
      },
      onGifProgress
    );
    return new Blob([bytes as BlobPart], { type: "image/gif" });
  }, [tracks, horizontal, parallel]);

  const restart = useCallback(() => {
    stageRef.current?.reset();
    setFinished(false);
    // The frame loop is still turning, so it picks the reset boards up on its own.
  }, []);

  /**
   * Clear the boards and resolve once they are empty.
   *
   * The frame loop does the work; this only asks for it and waits. The timeout is there
   * because the caller is a click handler: if anything went wrong with the loop, a button
   * that never comes back is worse than a hard cut.
   */
  const wipe = useCallback(async () => {
    const stage = stageRef.current;
    if (!stage) return;
    stage.clearOut();
    const until = Date.now() + 3000;
    while (!stage.finished && Date.now() < until) {
      await new Promise((r) => setTimeout(r, 40));
    }
  }, []);

  useImperativeHandle(
    handleRef, () => ({ png, gif, restart, wipe }), [png, gif, restart, wipe]
  );

  return (
    <div
      style={{
        border: `3px solid ${theme.bevel ? "#1e1e1e" : `${theme.accent}30`}`,
        borderRadius: 4,
        padding: 1,
        background: theme.page,
        boxShadow: finished ? `0 0 28px ${theme.accent}55` : "0 0 18px rgba(0,0,0,0.55)",
        transition: "box-shadow 400ms ease",
        position: "relative",
        maxWidth: "100%",
      }}
    >
      <canvas
        ref={canvasRef}
        width={canvasW}
        height={canvasH}
        style={{ display: "block", width: canvasW, height: canvasH }}
        aria-label={`Tetris building the message: ${text}`}
      />
      {computing && (
        <div
          role="status"
          style={{
            position: "absolute", inset: 0,
            display: "flex", alignItems: "center", justifyContent: "center",
            background: "rgba(0,0,0,0.82)",
            color: theme.accent, fontSize: 10, letterSpacing: "0.2em",
            textAlign: "center", padding: 12,
          }}
        >
          SOLVING
        </div>
      )}
    </div>
  );
}

// ── Solving ───────────────────────────────────────────────────────────────────

interface Solved {
  tracks: Track[];
  status: Status;
}

/**
 * Turn a message into the boards that will play it.
 *
 * Vertical is one board with the whole message stacked up it. Horizontal is one board per
 * character, and each of those is a separate solve: a character's recipe already stands on
 * its own plinth and finishes on its own divider, so a letter on its own is simply the
 * shortest possible message.
 */
function solveStage(
  text: string,
  mode: BuildMode,
  seed: number,
  axis: Axis,
  reverse: boolean
): Solved {
  const chars = [...text];
  const results: SolveResult[] = axis === "horizontal"
    ? chars.map((ch, i) => solve(ch, mode, seed + i))
    // Reading upwards is the same message with its characters the other way round: the
    // board is built from the floor, so whatever goes in last ends up on top.
    : [solve(reverse ? [...chars].reverse().join("") : text, mode, seed)];

  const tracks: Track[] = results.map((r, i) => ({
    label: axis === "horizontal" ? chars[i] : text,
    moves: r.moves,
    rows: r.totalRows,
  }));

  return {
    tracks,
    status: {
      ok: results.every((r) => r.ok),
      pieces: results.reduce((n, r) => n + r.moves.length, 0),
      clears: results.reduce(
        (n, r) => n + r.moves.reduce((k, m) => k + m.clearedRows.length, 0), 0
      ),
      nicks: results.reduce((n, r) => n + r.stencilCells.length, 0),
      notches: results.reduce((n, r) => n + r.notches, 0),
      rows: Math.max(...results.map((r) => r.totalRows)),
    },
  };
}
