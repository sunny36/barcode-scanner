// One-time script to generate PNG icons for the PWA manifest.
// Run with: node generate-icons.js
// Requires Node.js built-in modules only (no npm packages).

'use strict';

const zlib = require('zlib');
const fs = require('fs');
const path = require('path');

function crc32(buf) {
  const table = (() => {
    const t = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
      let c = i;
      for (let j = 0; j < 8; j++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      t[i] = c;
    }
    return t;
  })();
  let crc = 0xffffffff;
  for (const byte of buf) crc = table[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.allocUnsafe(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.allocUnsafe(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

/**
 * Creates a solid-color PNG with a centred barcode icon drawn via pixels.
 * @param {number} size - image dimension (square)
 * @param {{ bg: number[], fg: number[], accent: number[] }} colors
 */
function createIconPNG(size, { bg, fg, accent }) {
  // --- Build raw scanline data (RGBA) ---
  const raw = Buffer.alloc(size * (1 + size * 4)); // 1 filter byte per row

  const cx = size / 2;
  const cy = size / 2;
  const r = size * 0.42; // outer circle radius

  function setPixel(x, y, color) {
    if (x < 0 || x >= size || y < 0 || y >= size) return;
    const offset = y * (1 + size * 4) + 1 + x * 4;
    raw[offset]     = color[0];
    raw[offset + 1] = color[1];
    raw[offset + 2] = color[2];
    raw[offset + 3] = 255;
  }

  // Background fill
  for (let y = 0; y < size; y++) {
    raw[y * (1 + size * 4)] = 0; // filter: None
    for (let x = 0; x < size; x++) {
      setPixel(x, y, bg);
    }
  }

  // Filled circle (accent)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = x - cx, dy = y - cy;
      if (dx * dx + dy * dy <= r * r) setPixel(x, y, accent);
    }
  }

  // Simple barcode lines (fg) centred in the circle
  const barWidth = Math.max(2, Math.floor(size * 0.028));
  const barCount = 9;
  const totalWidth = barCount * barWidth * 2 - barWidth;
  const startX = Math.round(cx - totalWidth / 2);
  const barH = Math.floor(r * 0.9);
  const startY = Math.round(cy - barH / 2);

  for (let i = 0; i < barCount; i++) {
    const bx = startX + i * barWidth * 2;
    for (let x = bx; x < bx + barWidth; x++) {
      for (let y = startY; y < startY + barH; y++) {
        setPixel(x, y, fg);
      }
    }
  }

  // Compress and assemble PNG
  const compressed = zlib.deflateSync(raw, { level: 9 });

  const ihdr = Buffer.allocUnsafe(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;

  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), // PNG signature
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

const colors = {
  bg:     [15,  23,  42],   // #0f172a  (app background)
  accent: [59,  130, 246],  // #3b82f6  (blue)
  fg:     [255, 255, 255],  // white bars
};

const outDir = path.join(__dirname, 'icons');
fs.mkdirSync(outDir, { recursive: true });

[192, 512].forEach((size) => {
  const buf = createIconPNG(size, colors);
  const outPath = path.join(outDir, `icon-${size}.png`);
  fs.writeFileSync(outPath, buf);
  console.log(`Created ${outPath} (${buf.length} bytes)`);
});

console.log('Icons generated successfully.');
