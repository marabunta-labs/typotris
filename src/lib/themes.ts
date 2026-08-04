/**
 * Looks — how the board is painted.
 *
 * The arcade palette leads because watching the pieces arrive is half of it, but most of
 * these give every piece the same colour, which is the other half: the message is
 * made of the *gaps*, so a single colour is what makes the holes read cleanly as
 * letters. The seven-colour arcade palette is kept because watching the pieces arrive
 * is half the fun, but it is one option among several rather than the only one.
 *
 * A uniform look needs the grid lines to do the work the colours were doing, so those
 * themes carry a stroke: without it a wall of one colour is a single blob and you
 * cannot see it was built out of pieces at all.
 *
 * `blocks` always holds seven entries, in PIECES order: I O T S Z L J.
 */

export interface Theme {
  id: string;
  label: string;
  /** One colour per piece. The same value seven times for a uniform look. */
  blocks: [string, string, string, string, string, string, string];
  /** Behind the board. */
  board: string;
  /** The empty-cell grid. */
  grid: string;
  /** Rows about to be cleared flash this colour. */
  flash: string;
  /** UI accent, and the glow around the board. */
  accent: string;
  /** Page background, as a CSS value. */
  page: string;
  /** Raised edges on each block. */
  bevel: boolean;
  /** Outline around each block, which is what separates them when they share a colour. */
  stroke: string | null;
}

const uniform = (colour: string): Theme["blocks"] =>
  [colour, colour, colour, colour, colour, colour, colour];

export const THEMES: Theme[] = [
  {
    id: "arcade",
    label: "ARCADE",
    blocks: ["#00f0f0", "#f0f000", "#a000f0", "#00f000", "#f00000", "#f0a000", "#2b4cf0"],
    board: "#070707",
    grid: "rgba(255,255,255,0.035)",
    flash: "#ffffff",
    accent: "#22d3ee",
    page: "#000000",
    bevel: true,
    stroke: null,
  },
  {
    id: "white",
    label: "WHITE",
    blocks: uniform("#f5f5f5"),
    board: "#000000",
    grid: "rgba(255,255,255,0.06)",
    flash: "#7dd3fc",
    accent: "#e5e5e5",
    page: "#000000",
    bevel: false,
    stroke: "rgba(0,0,0,0.55)",
  },
  {
    id: "neon",
    label: "NEON",
    blocks: uniform("#00fff5"),
    board: "#03000c",
    grid: "rgba(0,255,245,0.08)",
    flash: "#ff2bd6",
    accent: "#00fff5",
    page: "#03000c",
    bevel: false,
    stroke: "rgba(0,0,0,0.6)",
  },
  {
    id: "amber",
    label: "AMBER",
    blocks: uniform("#ffb000"),
    board: "#160c00",
    grid: "rgba(255,176,0,0.08)",
    flash: "#fff3d6",
    accent: "#ffb000",
    page: "#0a0600",
    bevel: false,
    stroke: "rgba(0,0,0,0.55)",
  },
  {
    id: "paper",
    label: "PAPER",
    // Ink on paper, the other way round: the gaps are the white of the page.
    blocks: uniform("#1b1b1b"),
    board: "#f4f1ea",
    grid: "rgba(0,0,0,0.07)",
    flash: "#c8102e",
    accent: "#1b1b1b",
    page: "#e8e4da",
    bevel: false,
    stroke: "rgba(255,255,255,0.30)",
  },
];

export const DEFAULT_THEME = THEMES[0];

export function themeById(id: string): Theme {
  return THEMES.find((t) => t.id === id) ?? DEFAULT_THEME;
}
