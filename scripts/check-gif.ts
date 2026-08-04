/**
 * Decode what src/lib/gif.ts writes and compare it against the input.
 *
 *     npm run gif:check
 *
 * The encoder is hand-written, and the part that can silently go wrong is the LZW:
 * a code-width off by one entry still produces a file every viewer will open, and
 * every frame will be noise. So this decodes the bytes back to palette indices and
 * checks them pixel for pixel, on cases picked to exercise the awkward paths: a
 * single colour, a palette that is not a power of two, runs long enough to fill the
 * dictionary and force a reset, and pure noise, which compresses to nothing and takes
 * the widest codes.
 */

import { encodeGif, type GifFrame } from "../src/lib/gif";
import { decodeGif } from "./gif-decode";

// ── Cases ─────────────────────────────────────────────────────────────────────

function mulberry32(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const PALETTE = [
  "#000000", "#ffffff", "#00f0f0", "#f0f000", "#a000f0",
  "#00f000", "#f00000", "#f0a000", "#2b4cf0", "#222222",
];

let failures = 0;

function check(
  name: string,
  width: number,
  height: number,
  palette: string[],
  frames: GifFrame[]
): void {
  let bytes: Uint8Array;
  try {
    bytes = encodeGif({ width, height, palette, frames });
  } catch (err) {
    console.log(`  ${name.padEnd(26)} ENCODE FAILED  ${(err as Error).message}`);
    failures++;
    return;
  }

  try {
    const got = decodeGif(bytes);

    if (got.width !== width || got.height !== height) {
      throw new Error(`size came back ${got.width}x${got.height}`);
    }
    if (got.loops !== 0) throw new Error(`loop count is ${got.loops}, expected 0`);
    if (got.frames.length !== frames.length) {
      throw new Error(`${got.frames.length} frames, expected ${frames.length}`);
    }

    for (let f = 0; f < frames.length; f++) {
      const want = frames[f].pixels;
      const have = got.frames[f].pixels;
      for (let i = 0; i < want.length; i++) {
        if (want[i] !== have[i]) {
          throw new Error(
            `frame ${f} pixel ${i}: ${have[i]} where ${want[i]} was written`
          );
        }
      }
      const wantDelay = Math.max(20, Math.round(frames[f].delayMs / 10) * 10);
      if (got.frames[f].delayMs !== wantDelay) {
        throw new Error(`frame ${f} delay ${got.frames[f].delayMs}ms, expected ${wantDelay}`);
      }
    }

    const ratio = bytes.length / (width * height * frames.length);
    console.log(
      `  ${name.padEnd(26)} ok  ${String(bytes.length).padStart(7)} bytes` +
      `  ${(ratio * 100).toFixed(0)}% of raw`
    );
  } catch (err) {
    console.log(`  ${name.padEnd(26)} FAILED  ${(err as Error).message}`);
    failures++;
  }
}

const fill = (n: number, v: number) => new Uint8Array(n).fill(v);

console.log("\ngif round trip");

// One colour: compresses to almost nothing and never grows the code width.
check("flat, one colour", 20, 20, PALETTE, [{ pixels: fill(400, 3), delayMs: 60 }]);

// Two colours, so the palette is padded and minCodeSize hits its floor of 2.
{
  const px = new Uint8Array(64 * 64);
  for (let i = 0; i < px.length; i++) px[i] = (i >> 3) & 1;
  check("two colours, banded", 64, 64, ["#000000", "#ffffff"], [{ pixels: px, delayMs: 40 }]);
}

// A palette that is not a power of two, to check the padding.
{
  const px = new Uint8Array(30 * 30);
  for (let i = 0; i < px.length; i++) px[i] = i % 10;
  check("10 colours, cycling", 30, 30, PALETTE, [{ pixels: px, delayMs: 100 }]);
}

// Big enough that the dictionary fills and has to be reset mid-frame.
{
  const rng = mulberry32(7);
  const px = new Uint8Array(200 * 200);
  for (let i = 0; i < px.length; i++) px[i] = Math.floor(rng() * 10);
  check("noise, dictionary resets", 200, 200, PALETTE, [{ pixels: px, delayMs: 30 }]);
}

// Several frames, which is what the export actually produces.
{
  const frames: GifFrame[] = [];
  for (let f = 0; f < 12; f++) {
    const px = new Uint8Array(40 * 90);
    for (let i = 0; i < px.length; i++) {
      px[i] = i < (px.length * (f + 1)) / 12 ? 2 + (i % 7) : 0;
    }
    frames.push({ pixels: px, delayMs: 80 });
  }
  check("12 frames, filling up", 40, 90, PALETTE, frames);
}

// A single pixel, and an even number of codes: the edges of the bit packer.
check("1x1", 1, 1, PALETTE, [{ pixels: fill(1, 9), delayMs: 10 }]);

console.log(failures === 0 ? "\nall good\n" : `\n${failures} failures\n`);
process.exit(failures === 0 ? 0 : 1);
