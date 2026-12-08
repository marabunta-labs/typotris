"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import type { BuildMode } from "@/lib/tetris-solver";
import type { Axis, GridHandle, Progress, Status } from "@/components/TetrisGrid";
import SidePanel from "@/components/SidePanel";
import CookieSettingsButton from "@/components/CookieSettingsButton";
import { THEMES, DEFAULT_THEME, themeById } from "@/lib/themes";

const TetrisGrid = dynamic(() => import("@/components/TetrisGrid"), { ssr: false });

const SITE = "https://marabunta-labs.vercel.app";
const GITHUB = "https://github.com/marabunta-labs/typotris";

const MODES: { id: BuildMode; label: string; blurb: string }[] = [
  {
    id: "clears",
    label: "LINE CLEARS",
    blurb: "Exact letters. Completing a row makes it vanish and leaves the blocks above it hanging, which is the only way a falling piece ever ends up over a gap. Every character is precomputed, so it draws instantly.",
  },
  {
    id: "stencil",
    label: "STENCIL",
    blurb: "Pure gravity, nothing ever cleared. Letters carry one-cell nicks so no block is left floating, like the lettering painted on crates. Solved on the spot, and it can take a moment.",
  },
];

/** Which way a vertical message reads. */
const READINGS = [
  { id: "down", label: "TOP DOWN" },
  { id: "up", label: "BOTTOM UP" },
];

/** How the horizontal boards are played. */
const PLAYBACKS = [
  { id: "one", label: "ONE BY ONE" },
  { id: "all", label: "ALL AT ONCE" },
];

/**
 * What the page plays on its own until somebody types something.
 *
 * Short and showy: the ornaments are here because they are what the clears mode is for.
 * Every block the checkerboard leaves is fenced in by gaps on all four sides, which is
 * only possible by building it on a row and then clearing that row away.
 */
const SHOWCASE = ["HELLO!", "▚▚", "↓↓↓", "♥♥", "→←"];

/** Extra messages the buttons offer, beyond the showcase. */
const PRESETS = [...SHOWCASE, "TYPOTRIS", "2026", "OK"];

const EMPTY_PROGRESS: Progress = {
  score: { points: 0, lines: 0, level: 1, combo: 0, pieces: 0 },
  next: [],
  progress: 0,
  finished: false,
  runs: 0,
};

/**
 * The interactive page. `children` is the server-rendered text that sits between the
 * app and the footer, so crawlers get it in the HTML without the app changing.
 */
export default function TypotrisApp({ children }: { children?: React.ReactNode }) {
  const [input, setInput] = useState("");
  const [showcaseAt, setShowcaseAt] = useState(0);
  const [typed, setTyped] = useState<string | null>(null);
  const [mode, setMode] = useState<BuildMode>("clears");
  const [axis, setAxis] = useState<Axis>("vertical");
  const [reading, setReading] = useState("down");
  const [playback, setPlayback] = useState("one");
  const [themeId, setThemeId] = useState(DEFAULT_THEME.id);
  const [speed, setSpeed] = useState(20);
  const [loop, setLoop] = useState(true);
  const [seed, setSeed] = useState(0);
  const [status, setStatus] = useState<Status | null>(null);
  const [progress, setProgress] = useState<Progress>(EMPTY_PROGRESS);
  const [busy, setBusy] = useState<string | null>(null);
  const [downloads, setDownloads] = useState(false);

  const grid = useRef<GridHandle>(null);
  const theme = themeById(themeId);

  // Nothing typed yet: the page runs the showcase, one message after another, round and
  // round. The first thing anyone sees is the thing working.
  const attract = typed === null;
  const text = attract ? SHOWCASE[showcaseAt % SHOWCASE.length] : typed;

  // The theme drives the page as well as the board, through variables on <body>.
  useEffect(() => {
    const style = document.body.style;
    style.setProperty("--page", theme.page);
    style.setProperty("--accent", theme.accent);
    style.setProperty("--board", theme.board);
    style.setProperty("--ink", theme.id === "paper" ? "#1a1a1a" : "#eeeeee");
  }, [theme]);

  /**
   * Swap what is on the board, clearing the old picture away first.
   *
   * Every change of message, mode or layout goes through here. Replacing the board between
   * two frames reads as a glitch; taking the stack apart first reads as the board being
   * handed over, and it costs about half a second.
   */
  const change = useCallback(async (apply: () => void) => {
    await grid.current?.wipe();
    apply();
    setProgress(EMPTY_PROGRESS);
  }, []);

  // In the showcase the loop belongs to the page, not the board: each message plays once,
  // clears itself away and the next one takes over.
  useEffect(() => {
    if (!attract || !progress.finished) return;
    const id = setTimeout(() => {
      void change(() => setShowcaseAt((i) => i + 1));
    }, 1200);
    return () => clearTimeout(id);
  }, [attract, progress.finished, change]);

  const play = useCallback((next: string) => {
    const t = next.trim();
    if (!t) return;
    void change(() => {
      setTyped(t);
      setSeed((s) => s + 1);
    });
  }, [change]);

  const submit = useCallback((e: React.FormEvent) => {
    e.preventDefault();
    play(input);
  }, [input, play]);

  const download = useCallback(async (kind: "png" | "gif") => {
    const handle = grid.current;
    if (!handle || busy) return;

    setBusy(kind === "png" ? "PNG…" : "GIF 0%");
    try {
      const blob = kind === "png"
        ? await handle.png()
        : await handle.gif((done) => setBusy(`GIF ${Math.round(done * 100)}%`));
      if (!blob) return;

      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `typotris-${slug(text)}.${kind}`;
      a.click();
      URL.revokeObjectURL(url);
    } finally {
      setBusy(null);
    }
  }, [busy, text]);

  const active = MODES.find((m) => m.id === mode)!;
  const vertical = axis === "vertical";

  return (
    <main className="flex min-h-screen flex-col">

      <header
        className="w-full border-b px-4 py-4 text-center"
        style={{ borderColor: `${theme.accent}22` }}
      >
        <h1
          className="text-2xl font-bold tracking-widest"
          style={{ color: theme.accent, textShadow: `0 0 12px ${theme.accent}70` }}
        >
          TYPOTRIS
          <span
            className="mt-1 block text-[9px] font-normal tracking-widest opacity-50"
            style={{ color: "var(--ink)", textShadow: "none" }}
          >
            TETRIS TEXT GENERATOR · THE GAPS THE PIECES LEAVE BEHIND SPELL THE MESSAGE
          </span>
        </h1>
        <a
          href="#about"
          className="mt-2 inline-block text-[9px] tracking-widest underline decoration-dotted
                     underline-offset-4 opacity-60 transition-opacity hover:opacity-100"
        >
          HOW IT WORKS ↓
        </a>
      </header>

      {/*
        Two columns from `lg` up, stacked below it. The controls stick to the top of the
        viewport so that changing something and seeing what it did are the same glance,
        instead of scrolling up to press and back down to look. On a phone there is no room
        for both, so they stack and the controls come first: the input is what you reach for.
      */}
      <div
        className="mx-auto flex w-full max-w-[1500px] flex-1 flex-col items-center gap-6
                   px-4 py-6 lg:flex-row lg:items-start lg:gap-8"
      >
        <section
          className="w-full max-w-sm space-y-3 lg:sticky lg:top-6 lg:w-[21rem] lg:shrink-0"
          aria-label="Controls"
        >
          <form onSubmit={submit} className="flex gap-2">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value.toUpperCase())}
              placeholder="TYPE SOMETHING"
              maxLength={10}
              className="flex-1 rounded-lg border-2 px-3 py-2.5 text-center text-xs
                         uppercase tracking-widest outline-none transition-colors
                         placeholder:text-[9px] placeholder:opacity-40"
              style={{
                background: `${theme.accent}10`,
                borderColor: `${theme.accent}40`,
                color: "var(--ink)",
              }}
              aria-label="Message to build"
            />
            <button
              type="submit"
              className="rounded-lg border-2 px-4 text-[10px] tracking-widest
                         transition-all active:scale-95"
              style={{
                borderColor: theme.accent,
                color: theme.accent,
                background: `${theme.accent}22`,
              }}
            >
              GO
            </button>
          </form>

          <div className="flex flex-wrap justify-center gap-1.5 lg:justify-start">
            {PRESETS.map((preset) => (
              <button
                key={preset}
                onClick={() => { setInput(preset); play(preset); }}
                className="rounded border px-2 py-1 text-[10px] tracking-widest
                           transition-colors"
                style={{
                  borderColor: text === preset ? theme.accent : `${theme.accent}30`,
                  color: text === preset ? theme.accent : undefined,
                  opacity: text === preset ? 1 : 0.6,
                }}
              >
                {preset}
              </button>
            ))}
          </div>

          <Picker
            label="Build mode"
            options={MODES.map((m) => ({ id: m.id, label: m.label }))}
            value={mode}
            accent={theme.accent}
            columns={2}
            onChange={(id) => change(() => {
              setMode(id as BuildMode);
              setSeed((s) => s + 1);
            })}
          />

          <p className="min-h-[4.8rem] text-[9px] leading-relaxed opacity-50">
            {active.blurb}
          </p>

          <Picker
            label="Layout"
            options={[
              { id: "vertical", label: "VERTICAL" },
              { id: "horizontal", label: "HORIZONTAL" },
            ]}
            value={axis}
            accent={theme.accent}
            columns={2}
            onChange={(id) => change(() => setAxis(id as Axis))}
          />

          {/* Each layout has one choice of its own, in the same slot. */}
          <Picker
            label={vertical ? "Reading direction" : "Playback"}
            options={vertical ? READINGS : PLAYBACKS}
            value={vertical ? reading : playback}
            accent={theme.accent}
            columns={2}
            onChange={(id) => change(() => {
              if (vertical) setReading(id);
              else setPlayback(id);
            })}
          />

          <Picker
            label="Block colour"
            options={THEMES.map((t) => ({ id: t.id, label: t.label }))}
            value={themeId}
            accent={theme.accent}
            columns={5}
            onChange={setThemeId}
          />

          <div className="flex items-center justify-center gap-3">
            <span className="text-[9px] tracking-widest opacity-50">SLOW</span>
            <input
              type="range"
              min={1} max={12} step={1}
              value={13 - Math.round(speed / 5)}
              onChange={(e) => setSpeed((13 - Number(e.target.value)) * 5)}
              className="w-24"
              aria-label="Fall speed"
            />
            <span className="text-[9px] tracking-widest opacity-50">FAST</span>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2">
            <Toggle on={loop} accent={theme.accent} onClick={() => setLoop((v) => !v)}>
              LOOP
            </Toggle>
            <Action accent={theme.accent} onClick={() => grid.current?.restart()}>
              REPLAY
            </Action>
            <Action
              accent={theme.accent}
              onClick={() => setDownloads((v) => !v)}
              pressed={downloads}
            >
              DOWNLOAD {downloads ? "▴" : "▾"}
            </Action>
          </div>

          {downloads && (
            <div
              className="space-y-2 rounded-lg border-2 p-3"
              style={{ borderColor: `${theme.accent}30`, background: `${theme.accent}0d` }}
            >
              <div className="flex gap-2">
                <Action
                  accent={theme.accent}
                  disabled={Boolean(busy)}
                  grow
                  onClick={() => download("png")}
                >
                  {busy === "PNG…" ? busy : "PNG · STILL"}
                </Action>
                <Action
                  accent={theme.accent}
                  disabled={Boolean(busy)}
                  grow
                  onClick={() => download("gif")}
                >
                  {busy?.startsWith("GIF") ? busy : "GIF · ANIMATED"}
                </Action>
              </div>
              <p className="text-[8px] leading-relaxed opacity-40">
                THE GIF IS THE SAME GAME YOU ARE WATCHING: PIECES FALLING, THE LAYOUT YOU
                CHOSE, THE COLOURS YOU CHOSE. IT IS REBUILT OFFSCREEN, NOT SCREEN-RECORDED.
              </p>
            </div>
          )}
        </section>

        <section
          className="flex w-full flex-1 flex-col items-center gap-3"
          aria-label="Board"
        >
          <div className="flex w-full flex-wrap items-start justify-center gap-3
                          overflow-auto">
            <TetrisGrid
              key={`${text}-${mode}-${axis}-${reading}-${playback}-${seed}`}
              handleRef={grid}
              text={text}
              mode={mode}
              theme={theme}
              axis={axis}
              reverse={reading === "up"}
              parallel={playback === "all"}
              seed={seed}
              speed={speed}
              loop={loop && !attract}
              maxHeight={vertical ? 560 : 340}
              maxWidth={780}
              onStatus={setStatus}
              onProgress={setProgress}
            />
            <SidePanel
              score={progress.score}
              next={progress.next}
              progress={progress.progress}
              runs={progress.runs}
              theme={theme}
            />
          </div>

          {status && (
            <div className="space-y-1 text-center text-[9px] tracking-widest">
              <div className="opacity-40">
                {status.pieces} PIECES · {status.rows} ROWS
                {status.clears > 0 && ` · ${status.clears} LINES CLEARED`}
                {status.nicks > 0 && ` · ${status.nicks} NICKS`}
                {attract && " · DEMO, TYPE TO TAKE OVER"}
              </div>
              <div style={{ color: status.ok ? "#22c55e" : "#f59e0b" }}>
                {!status.ok
                  ? "THIS MESSAGE CANNOT BE BUILT EXACTLY"
                  : status.clears > 0 && status.nicks === 0
                    ? "EXACT · PERFECT LETTERS, BUILT WITH LINE CLEARS"
                    : status.nicks > 0
                      ? "EXACT · WITH STENCIL NICKS"
                      : "EXACT"}
              </div>
            </div>
          )}

          <p className="text-center text-[8px] tracking-widest opacity-30">
            10 COLUMNS PER BOARD · THE LEFT COLUMN IS LEFT OPEN SO NO ROW EVER COMPLETES
            BY ITSELF
          </p>
        </section>
      </div>

      {children}

      <footer
        className="w-full border-t px-4 py-4"
        style={{ borderColor: `${theme.accent}22`, background: `${theme.accent}08` }}
      >
        <div className="mx-auto flex max-w-[1500px] flex-wrap items-center justify-center
                        gap-x-4 gap-y-1 text-[9px] tracking-widest">
          <span className="opacity-50">MADE BY</span>
          <a
            href={SITE}
            target="_blank"
            rel="noopener noreferrer"
            className="underline decoration-dotted underline-offset-4 transition-opacity
                       hover:opacity-100"
            style={{ color: theme.accent }}
          >
            MARABUNTA LABS
          </a>
          <span className="opacity-50">2026</span>
          <span className="opacity-20">·</span>
          <a
            href={GITHUB}
            target="_blank"
            rel="noopener noreferrer"
            className="underline decoration-dotted underline-offset-4 opacity-70
                       transition-opacity hover:opacity-100"
          >
            GITHUB
          </a>
          <span className="opacity-20">·</span>
          <a
            href="https://ko-fi.com/marabunta"
            target="_blank"
            rel="noopener noreferrer"
            title="Support this project with a tip on Ko-fi"
            aria-label="Support this project with a tip on Ko-fi"
            onClick={() => {
              if (typeof window.gtag === "function") window.gtag("event", "kofi_click", { project: "typotris", link_url: "https://ko-fi.com/marabunta" });
            }}
            className="underline decoration-dotted underline-offset-4 opacity-70
                       transition-opacity hover:opacity-100"
          >
            ☕ Buy me a coffee
          </a>
          <span className="opacity-20">·</span>
          <Link
            href="/privacy"
            className="underline decoration-dotted underline-offset-4 opacity-70
                       transition-opacity hover:opacity-100"
          >
            PRIVACY
          </Link>
          <CookieSettingsButton
            className="cursor-pointer underline decoration-dotted underline-offset-4
                       opacity-70 transition-opacity hover:opacity-100"
          >
            MANAGE COOKIES
          </CookieSettingsButton>
        </div>
      </footer>
    </main>
  );
}

// ── Bits of chrome ────────────────────────────────────────────────────────────

function Picker({
  label, options, value, accent, columns, onChange,
}: {
  label: string;
  options: { id: string; label: string }[];
  value: string;
  accent: string;
  columns: number;
  onChange: (id: string) => void;
}) {
  return (
    <div
      className="grid gap-1.5"
      style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
      role="radiogroup"
      aria-label={label}
    >
      {options.map((o) => {
        const on = value === o.id;
        return (
          <button
            key={o.id}
            role="radio"
            aria-checked={on}
            onClick={() => onChange(o.id)}
            className="rounded-lg border-2 py-2 text-[9px] tracking-widest transition-all"
            style={{
              borderColor: on ? accent : `${accent}25`,
              background: on ? `${accent}1f` : "transparent",
              color: on ? accent : undefined,
              opacity: on ? 1 : 0.55,
            }}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

function Toggle({
  on, accent, onClick, children,
}: {
  on: boolean;
  accent: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      aria-pressed={on}
      className="rounded border-2 px-3 py-1.5 text-[9px] tracking-widest transition-all"
      style={{
        borderColor: on ? accent : `${accent}30`,
        background: on ? `${accent}22` : "transparent",
        color: on ? accent : undefined,
        opacity: on ? 1 : 0.6,
      }}
    >
      {on ? "◉ " : "○ "}{children}
    </button>
  );
}

function Action({
  accent, onClick, disabled, pressed, grow, children,
}: {
  accent: string;
  onClick: () => void;
  disabled?: boolean;
  pressed?: boolean;
  grow?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      aria-expanded={pressed}
      className={`rounded border px-3 py-1.5 text-[9px] tracking-widest transition-colors
                  disabled:opacity-30 ${grow ? "flex-1" : ""}`}
      style={{
        borderColor: pressed ? accent : `${accent}40`,
        color: pressed ? accent : undefined,
      }}
    >
      {children}
    </button>
  );
}

/** A filename that survives ornaments and accents. */
function slug(text: string): string {
  const clean = text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .toLowerCase();
  return clean || "message";
}
