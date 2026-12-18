// Builds src/board/sealAscii.ts from public/aquila-logo.png.
// Usage: node scripts/seal-ascii.mjs [columns]
//
// The woodcut hatching turns into noise at ASCII size, so the white strokes are
// blurred first: wings, head and letters become soft shapes. The result is meant
// to sit dim behind the hero text.
import sharp from "sharp";
import { writeFileSync } from "node:fs";

const COLS = Number(process.argv[2] ?? 90);
const CELL_ASPECT = 2; // monospace cell height / width at line-height 1.1
const SRC = "public/aquila-logo.png";

const img = sharp(SRC).ensureAlpha();
const { width: W, height: H } = await img.metadata();
const rows = Math.floor(H / ((W / COLS) * CELL_ASPECT));

// Sample one value per cell from a single-channel buffer.
async function sample(buf) {
  const out = await sharp(buf, { raw: { width: W, height: H, channels: 1 } })
    .resize(COLS, rows, { fit: "fill", kernel: "cubic" })
    .extractChannel(0)
    .raw()
    .toBuffer();
  return (x, y) => (x < 0 || y < 0 || x >= COLS || y >= rows ? 0 : out[y * COLS + x] / 255);
}

// White strokes, with hatching closed into shapes.
const raw = await img.clone().raw().toBuffer();
const white = Buffer.alloc(W * H);
const alpha = Buffer.alloc(W * H);
for (let i = 0; i < W * H; i++) {
  const r = raw[i * 4], g = raw[i * 4 + 1], b = raw[i * 4 + 2], a = raw[i * 4 + 3];
  const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  white[i] = lum > 0.55 && a > 128 ? 255 : 0;
  alpha[i] = a;
}
const solid = await sharp(white, { raw: { width: W, height: H, channels: 1 } }).blur(5).extractChannel(0).raw().toBuffer();
const shape = await sample(solid);
const body = await sample(alpha);

// Soft rendering for a background layer: light glyphs, denser where the shape is solid,
// and a faint dotted trace of the octagon so the seal keeps its outline.
const RAMP = " .:-=+*";
const lines = [];
for (let y = 0; y < rows; y++) {
  let line = "";
  for (let x = 0; x < COLS; x++) {
    const v = shape(x, y);
    if (v > 0.12) line += RAMP[Math.min(RAMP.length - 1, 1 + Math.floor(((v - 0.12) / 0.88) * (RAMP.length - 1)))];
    else if (body(x, y) > 0.5 && (body(x - 1, y) < 0.5 || body(x + 1, y) < 0.5 || body(x, y - 1) < 0.5 || body(x, y + 1) < 0.5)) line += ".";
    else line += " ";
  }
  lines.push(line.replace(/\s+$/, ""));
}
while (lines.length && !lines[0].trim()) lines.shift();
while (lines.length && !lines[lines.length - 1].trim()) lines.pop();

const out = `// Generated from ${SRC} by scripts/seal-ascii.mjs (${COLS} columns). Do not edit by hand.\nexport const SEAL_ASCII = ${JSON.stringify(lines.join("\n"))};\n`;
writeFileSync("src/board/sealAscii.ts", out);
console.log(lines.join("\n"));
