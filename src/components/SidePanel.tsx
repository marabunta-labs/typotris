"use client";

import { type Piece } from "@/lib/tetris-pieces";
import { pieceIndex, type Score } from "@/lib/player";
import { type Theme } from "@/lib/themes";

interface SidePanelProps {
  score: Score;
  next: Piece[];
  progress: number;
  runs: number;
  theme: Theme;
}

/**
 * Height of the queue box, in pixels.
 *
 * Room for the five previews at their worst case: one at 8px a cell up to four cells
 * tall, four at 6px up to four cells tall, and the gaps. Held fixed so the numbers below
 * it stay put.
 */
const QUEUE_HEIGHT = 4 * 8 + 4 * (4 * 6) + 4 * 8 + 8;

/**
 * The queue and, quietly underneath it, the numbers.
 *
 * The queue is the part worth looking at while a message builds, so it gets the space.
 * The score is a simulated one — the message is a fixed sequence of drops, nobody is
 * playing — so it sits small and out of the way rather than pretending to be the point.
 */
export default function SidePanel({
  score, next, progress, runs, theme,
}: SidePanelProps) {
  return (
    <aside
      className="flex flex-col gap-2 text-[9px] tracking-widest"
      style={{ color: theme.accent, minWidth: 64 }}
      aria-label="Next pieces and score"
    >
      <div className="opacity-40">NEXT</div>

      {/*
        Fixed height, not content height. Pieces are between two and four cells tall, so
        letting the box size itself meant the numbers underneath shuffled up and down with
        every piece that landed.
      */}
      <div
        className="flex flex-col gap-2 overflow-hidden"
        style={{ height: QUEUE_HEIGHT }}
      >
        {next.length === 0 && <span className="opacity-30">—</span>}
        {next.map((piece, i) => (
          <PiecePreview
            key={`${piece.name}-${i}`}
            piece={piece}
            theme={theme}
            first={i === 0}
          />
        ))}
      </div>

      <div
        className="mt-1 h-0.5 w-full overflow-hidden rounded"
        style={{ background: `${theme.accent}22` }}
        role="progressbar"
        aria-valuenow={Math.round(progress * 100)}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <div
          className="h-full transition-[width] duration-200"
          style={{ width: `${Math.round(progress * 100)}%`, background: theme.accent }}
        />
      </div>

      <dl className="mt-1 space-y-0.5 text-[8px] leading-tight opacity-40">
        <Stat label="PTS" value={score.points.toLocaleString("en-GB")} />
        <Stat label="LINES" value={`${score.lines}`} />
        <Stat label="PIECES" value={`${score.pieces}`} />
        {runs > 0 && <Stat label="RUN" value={`${runs + 1}`} />}
      </dl>
    </aside>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-2">
      <dt>{label}</dt>
      <dd className="tabular-nums">{value}</dd>
    </div>
  );
}

/**
 * One piece, drawn as its spawn rotation and nothing else.
 *
 * No letter beside it: the names are the tetromino alphabet, not this one, and having
 * an L next to a piece in a panel about spelling reads as part of the message.
 */
function PiecePreview({
  piece, theme, first,
}: {
  piece: Piece;
  theme: Theme;
  first: boolean;
}) {
  const offsets = piece.rotations[0];
  const rows = offsets.map(([r]) => r);
  const cols = offsets.map(([, c]) => c);
  const minR = Math.min(...rows), maxR = Math.max(...rows);
  const minC = Math.min(...cols), maxC = Math.max(...cols);
  const w = maxC - minC + 1;
  const h = maxR - minR + 1;

  const filled = new Set(offsets.map(([r, c]) => `${r - minR},${c - minC}`));
  const colour = theme.blocks[pieceIndex(piece)];
  const size = first ? 8 : 6;

  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: `repeat(${w}, ${size}px)`,
        gridTemplateRows: `repeat(${h}, ${size}px)`,
        gap: 1,
        opacity: first ? 1 : 0.45,
      }}
      aria-hidden
    >
      {Array.from({ length: w * h }, (_, i) => {
        const r = Math.floor(i / w), c = i % w;
        const on = filled.has(`${r},${c}`);
        return (
          <span
            key={i}
            style={{
              background: on ? colour : "transparent",
              border: on && theme.stroke ? `1px solid ${theme.stroke}` : undefined,
              boxSizing: "border-box",
            }}
          />
        );
      })}
    </div>
  );
}
