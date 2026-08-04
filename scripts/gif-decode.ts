/**
 * A GIF reader, for checking the writer.
 *
 * Only what src/lib/gif.ts produces: one global palette, no interlacing, no local
 * palettes, no transparency. Anything else it refuses rather than guesses, since its
 * whole job is to disagree loudly when the writer is wrong.
 */

export interface Decoded {
  width: number;
  height: number;
  palette: [number, number, number][];
  frames: { pixels: Uint8Array; delayMs: number }[];
  loops: number | null;
}

export function decodeGif(bytes: Uint8Array): Decoded {
  let at = 0;
  const byte = () => bytes[at++];
  const short = () => { const v = bytes[at] | (bytes[at + 1] << 8); at += 2; return v; };

  const magic = String.fromCharCode(...bytes.subarray(0, 6));
  if (magic !== "GIF89a") throw new Error(`bad header: ${magic}`);
  at = 6;

  const width = short();
  const height = short();
  const packed = byte();
  byte(); // background index
  byte(); // aspect ratio

  const palette: [number, number, number][] = [];
  if (packed & 0x80) {
    const size = 1 << ((packed & 0x07) + 1);
    for (let i = 0; i < size; i++) palette.push([byte(), byte(), byte()]);
  }

  const frames: Decoded["frames"] = [];
  let loops: number | null = null;
  let delayMs = 0;

  const subBlocks = (): Uint8Array => {
    const parts: Uint8Array[] = [];
    for (;;) {
      const n = byte();
      if (n === 0) break;
      parts.push(bytes.subarray(at, at + n));
      at += n;
    }
    const total = parts.reduce((s, p) => s + p.length, 0);
    const all = new Uint8Array(total);
    let o = 0;
    for (const p of parts) { all.set(p, o); o += p.length; }
    return all;
  };

  for (;;) {
    const block = byte();

    if (block === 0x3b) break; // trailer

    if (block === 0x21) {
      const label = byte();
      if (label === 0xf9) {
        const size = byte();
        if (size !== 4) throw new Error(`bad graphic control size ${size}`);
        byte();                       // packed fields
        delayMs = short() * 10;
        byte();                       // transparent index
        if (byte() !== 0) throw new Error("graphic control not terminated");
      } else if (label === 0xff) {
        const size = byte();
        const name = String.fromCharCode(...bytes.subarray(at, at + size));
        at += size;
        const data = subBlocks();
        if (name === "NETSCAPE2.0") loops = data[1] | (data[2] << 8);
      } else {
        subBlocks();
      }
      continue;
    }

    if (block !== 0x2c) throw new Error(`unexpected block 0x${block.toString(16)}`);

    short(); short();                 // left, top
    const w = short();
    const h = short();
    const imagePacked = byte();
    if (imagePacked & 0x80) throw new Error("local colour tables not handled");
    if (imagePacked & 0x40) throw new Error("interlaced frames not handled");

    const minCodeSize = byte();
    const data = subBlocks();
    frames.push({ pixels: unlzw(data, minCodeSize, w * h), delayMs });
  }

  return { width, height, palette, frames, loops };
}

/** GIF LZW, the reading half. */
function unlzw(data: Uint8Array, minCodeSize: number, expected: number): Uint8Array {
  const clear = 1 << minCodeSize;
  const eoi = clear + 1;

  const out = new Uint8Array(expected);
  let written = 0;

  // Each entry is a run of bytes; the literals seed the table.
  let table: number[][] = [];
  const reset = () => {
    table = [];
    for (let i = 0; i < clear; i++) table.push([i]);
    table.push([]); // clear
    table.push([]); // end of information
  };
  reset();

  let codeSize = minCodeSize + 1;
  let acc = 0;
  let accBits = 0;
  let at = 0;
  let prev: number[] | null = null;

  const push = (run: number[]) => {
    for (const v of run) {
      if (written >= expected) throw new Error("decoded past the end of the frame");
      out[written++] = v;
    }
  };

  for (;;) {
    while (accBits < codeSize) {
      if (at >= data.length) {
        if (written !== expected) {
          throw new Error(`ran out of data at ${written}/${expected} pixels`);
        }
        return out;
      }
      acc |= data[at++] << accBits;
      accBits += 8;
    }

    const code = acc & ((1 << codeSize) - 1);
    acc >>>= codeSize;
    accBits -= codeSize;

    if (code === eoi) break;

    if (code === clear) {
      reset();
      codeSize = minCodeSize + 1;
      prev = null;
      continue;
    }

    let run: number[];
    if (code < table.length) {
      run = table[code];
      if (prev) table.push([...prev, run[0]]);
    } else if (prev) {
      run = [...prev, prev[0]];
      table.push(run);
    } else {
      throw new Error(`code ${code} with nothing before it`);
    }

    push(run);
    prev = run;

    if (table.length === (1 << codeSize) && codeSize < 12) codeSize++;
  }

  if (written !== expected) {
    throw new Error(`decoded ${written} pixels, expected ${expected}`);
  }
  return out;
}

