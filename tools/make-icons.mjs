// Zero-dependency PNG icon generator: draws the lighthouse icon into an
// RGBA buffer and encodes a valid PNG using only node:zlib and a
// hand-rolled CRC32. Usage: node tools/make-icons.mjs
import { deflateSync } from 'node:zlib';
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const outDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'icons');

// ---- Drawing (normalized 0..1 coordinates) ----
function colorAt(u, v) {
  // Sky gradient.
  let r = 6 + (14 - 6) * v;
  let g = 15 + (36 - 15) * v;
  let b = 29 + (64 - 29) * v;

  // Sea below the horizon.
  if (v > 0.68) {
    r = 8; g = 21; b = 38;
    if (v > 0.70 && v < 0.715) { r = 18; g = 38; b = 61; } // wave line
  }

  // Moon (upper left), kept inside the maskable safe zone.
  const md = Math.hypot(u - 0.27, v - 0.24);
  if (md < 0.085) {
    r = 244; g = 236; b = 216;
  } else if (md < 0.16) {
    const glow = 1 - (md - 0.085) / 0.075;
    r += (244 - r) * glow * 0.25;
    g += (236 - g) * glow * 0.25;
    b += (216 - b) * glow * 0.25;
  }

  // Lamp beam toward the upper right.
  const lampX = 0.58;
  const lampY = 0.33;
  if (u > lampX) {
    const t = (u - lampX) / (1.0 - lampX);
    const halfWidth = 0.012 + t * 0.13;
    const dy = Math.abs(v - (lampY - t * 0.10));
    if (dy < halfWidth) {
      const strength = (1 - t) * (1 - dy / halfWidth) * 0.85;
      r += (255 - r) * strength;
      g += (217 - g) * strength;
      b += (138 - b) * strength;
    }
  }

  // Tower: a trapezoid from y 0.38 to 0.80.
  if (v >= 0.38 && v <= 0.80) {
    const half = 0.045 + ((v - 0.38) / 0.42) * 0.035;
    if (Math.abs(u - 0.58) < half) {
      const band = (v > 0.46 && v < 0.54) || (v > 0.64 && v < 0.72);
      if (band) { r = 163; g = 51; b = 39; }
      else { r = 232; g = 238; b = 247; }
    }
  }
  // Gallery rail and base.
  if (v >= 0.365 && v < 0.38 && Math.abs(u - 0.58) < 0.075) { r = 18; g = 42; b = 69; }
  if (v > 0.80 && v <= 0.84 && Math.abs(u - 0.58) < 0.10) { r = 18; g = 42; b = 69; }
  // Lamp room.
  if (v >= 0.30 && v < 0.365 && Math.abs(u - 0.58) < 0.055) {
    if (Math.abs(u - 0.58) < 0.042 && v > 0.31 && v < 0.355) { r = 255; g = 217; b = 138; }
    else { r = 18; g = 42; b = 69; }
  }
  // Roof.
  if (v >= 0.24 && v < 0.30) {
    const half = ((v - 0.24) / 0.06) * 0.06;
    if (Math.abs(u - 0.58) < half) { r = 163; g = 51; b = 39; }
  }

  return [Math.round(r), Math.round(g), Math.round(b), 255];
}

// ---- PNG encoding ----
const crcTable = new Int32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c;
});

function crc32(buf) {
  let c = 0xffffffff;
  for (const byte of buf) c = crcTable[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

function encodePng(size) {
  const raw = Buffer.alloc(size * (size * 4 + 1));
  let offset = 0;
  for (let y = 0; y < size; y++) {
    raw[offset++] = 0; // filter: none
    for (let x = 0; x < size; x++) {
      const [r, g, b, a] = colorAt((x + 0.5) / size, (y + 0.5) / size);
      raw[offset++] = r;
      raw[offset++] = g;
      raw[offset++] = b;
      raw[offset++] = a;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

for (const size of [192, 512]) {
  const file = path.join(outDir, `icon-${size}.png`);
  writeFileSync(file, encodePng(size));
  console.log(`wrote ${file}`);
}
