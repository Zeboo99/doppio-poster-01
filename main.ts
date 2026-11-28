// Doppio poster entry — main.ts
//
// Generates the Doppio poster (1080x1080 PNG) purely from code and copies
// POST.json into the output directory. Node 22, stdlib only, no network,
// no wall clock, no files outside the repository: two runs write the same
// bytes.
//
// POST URL PLACEHOLDER: the X post does not exist yet. The user posts the
// poster on X first, then the post address goes in POST.json at the repo
// root ({"url": "https://x.com/<handle>/status/<id>"}). This program copies
// POST.json through unchanged, so filling it in later needs no code change.

import { readFileSync, writeFileSync, mkdirSync, readdirSync, rmSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { deflateSync } from "node:zlib";

// ---------------------------------------------------------------------------
// Paths: the grader runs `node /bot/main.ts` with /bot read-only and a
// writable /output. Read POST.json from the bot dir, write everything to
// the output dir. Never write inside the repo.
// ---------------------------------------------------------------------------
const HERE = dirname(fileURLToPath(import.meta.url));
const BOT_DIR = process.env.MAKEFUN_BOT_DIR || HERE;
const OUT_DIR = process.env.MAKEFUN_OUTPUT_DIR || join(HERE, "output");
const SIZE = 1080; // poster is square, 1080 x 1080
const SS = 2; // supersample factor: render at 2160, downsample to 1080

// ---------------------------------------------------------------------------
// Palette (Doppio brand: deep plum, cream, coral orange)
// ---------------------------------------------------------------------------
const CREAM = [243, 238, 233];
const ORANGE = [240, 102, 74];
const LIGHT_ORANGE = [244, 164, 126];
const DIM = [206, 196, 222]; // muted lavender-grey for secondary text
const FAINT = [160, 145, 185]; // footnote text
const LINE = [74, 61, 99]; // divider
const BG_TOP = [37, 27, 58];
const BG_BOTTOM = [22, 15, 36];

// ---------------------------------------------------------------------------
// 5x7 bitmap font. Glyphs are 7 rows of 5 cells ('1' = ink, '0' = empty).
// Lowercase letters render with the same glyphs as capitals (small caps),
// which suits a bold poster. Only the characters the poster uses are here.
// ---------------------------------------------------------------------------
const GLYPHS = {
  A: ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
  B: ["11110", "10001", "10001", "11110", "10001", "10001", "11110"],
  C: ["01110", "10001", "10000", "10000", "10000", "10001", "01110"],
  D: ["11110", "10001", "10001", "10001", "10001", "10001", "11110"],
  E: ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
  F: ["11111", "10000", "10000", "11110", "10000", "10000", "10000"],
  G: ["01110", "10001", "10000", "10111", "10001", "10001", "01111"],
  H: ["10001", "10001", "10001", "11111", "10001", "10001", "10001"],
  I: ["01110", "00100", "00100", "00100", "00100", "00100", "01110"],
  J: ["00111", "00010", "00010", "00010", "00010", "10010", "01100"],
  K: ["10001", "10010", "10100", "11000", "10100", "10010", "10001"],
  L: ["10000", "10000", "10000", "10000", "10000", "10000", "11111"],
  M: ["10001", "11011", "10101", "10101", "10001", "10001", "10001"],
  N: ["10001", "11001", "10101", "10011", "10001", "10001", "10001"],
  O: ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
  P: ["11110", "10001", "10001", "11110", "10000", "10000", "10000"],
  Q: ["01110", "10001", "10001", "10001", "10101", "10010", "01101"],
  R: ["11110", "10001", "10001", "11110", "10100", "10010", "10001"],
  S: ["01111", "10000", "10000", "01110", "00001", "00001", "11110"],
  T: ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
  U: ["10001", "10001", "10001", "10001", "10001", "10001", "01110"],
  V: ["10001", "10001", "10001", "10001", "10001", "01010", "00100"],
  W: ["10001", "10001", "10001", "10101", "10101", "11011", "10001"],
  X: ["10001", "10001", "01010", "00100", "01010", "10001", "10001"],
  Y: ["10001", "10001", "01010", "00100", "00100", "00100", "00100"],
  Z: ["11111", "00001", "00010", "00100", "01000", "10000", "11111"],
  "0": ["01110", "10001", "10011", "10101", "11001", "10001", "01110"],
  "1": ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
  "2": ["01110", "10001", "00001", "00110", "01000", "10000", "11111"],
  "3": ["11111", "00010", "00100", "00010", "00001", "10001", "01110"],
  "4": ["00010", "00110", "01010", "10010", "11111", "00010", "00010"],
  "5": ["11111", "10000", "11110", "00001", "00001", "10001", "01110"],
  "6": ["01110", "10000", "10000", "11110", "10001", "10001", "01110"],
  "7": ["11111", "00001", "00010", "00100", "01000", "01000", "01000"],
  "8": ["01110", "10001", "10001", "01110", "10001", "10001", "01110"],
  "9": ["01110", "10001", "10001", "01111", "00001", "00001", "01110"],
  " ": ["00000", "00000", "00000", "00000", "00000", "00000", "00000"],
  "+": ["00000", "00100", "00100", "11111", "00100", "00100", "00000"],
  "&": ["01100", "10010", "10100", "01000", "10101", "10010", "01101"],
  "-": ["00000", "00000", "00000", "01110", "00000", "00000", "00000"],
  "\u2014": ["00000", "00000", "00000", "11111", "00000", "00000", "00000"],
  "\u00b7": ["00000", "00000", "00000", "01100", "00000", "00000", "00000"],
  ":": ["00000", "00100", "00000", "00000", "00000", "00100", "00000"],
  ".": ["00000", "00000", "00000", "00000", "00000", "01100", "01100"],
  ",": ["00000", "00000", "00000", "00000", "01100", "00100", "01000"],
  "/": ["00001", "00010", "00010", "00100", "01000", "01000", "10000"],
  "!": ["00100", "00100", "00100", "00100", "00100", "00000", "00100"],
};

function glyphFor(ch) {
  const upper = ch.toUpperCase();
  return GLYPHS[upper] || GLYPHS[" "];
}

// Width of a line of text at a given pixel scale (logical 1080-space units).
function textWidth(text, scale) {
  let w = 0;
  for (const ch of text) w += 6 * scale;
  return w - scale; // no trailing gap after the last character
}

// ---------------------------------------------------------------------------
// Canvas: an RGBA framebuffer at SS * SIZE, drawn in logical 1080-space
// coordinates, then box-downsampled to SIZE for the PNG.
// ---------------------------------------------------------------------------
const W = SIZE * SS;
const px = new Uint8Array(W * W * 4); // RGBA, row-major

function setPixel(sx, sy, color, alpha) {
  if (sx < 0 || sy < 0 || sx >= W || sy >= W) return;
  const i = (sy * W + sx) * 4;
  const a = alpha === undefined ? 1 : alpha;
  px[i] = Math.round(px[i] * (1 - a) + color[0] * a);
  px[i + 1] = Math.round(px[i + 1] * (1 - a) + color[1] * a);
  px[i + 2] = Math.round(px[i + 2] * (1 - a) + color[2] * a);
  px[i + 3] = 255;
}

function fillRect(x, y, w, h, color, alpha) {
  const x0 = Math.round(x * SS);
  const y0 = Math.round(y * SS);
  const x1 = Math.round((x + w) * SS);
  const y1 = Math.round((y + h) * SS);
  for (let sy = y0; sy < y1; sy++) {
    for (let sx = x0; sx < x1; sx++) setPixel(sx, sy, color, alpha);
  }
}

function fillCircle(cx, cy, r, color) {
  const x0 = Math.round((cx - r) * SS);
  const x1 = Math.round((cx + r) * SS);
  const y0 = Math.round((cy - r) * SS);
  const y1 = Math.round((cy + r) * SS);
  const rr = r * r;
  for (let sy = y0; sy < y1; sy++) {
    for (let sx = x0; sx < x1; sx++) {
      const dx = sx / SS - cx;
      const dy = sy / SS - cy;
      if (dx * dx + dy * dy <= rr) setPixel(sx, sy, color);
    }
  }
}

// Second circle of the logo: orange, but where it overlaps the first circle
// it takes the light-orange clip colour, exactly like the SVG clipPath.
function fillLogoSecondCircle(cx, cy, r, clipCx, clipCy, clipR, color, clipColor) {
  const x0 = Math.round((cx - r) * SS);
  const x1 = Math.round((cx + r) * SS);
  const y0 = Math.round((cy - r) * SS);
  const y1 = Math.round((cy + r) * SS);
  const rr = r * r;
  const cr = clipR * clipR;
  for (let sy = y0; sy < y1; sy++) {
    for (let sx = x0; sx < x1; sx++) {
      const dx = sx / SS - cx;
      const dy = sy / SS - cy;
      if (dx * dx + dy * dy > rr) continue;
      const ddx = sx / SS - clipCx;
      const ddy = sy / SS - clipCy;
      setPixel(sx, sy, ddx * ddx + ddy * ddy <= cr ? clipColor : color);
    }
  }
}

function drawText(text, x, y, scale, color, accentIndex, accentColor) {
  let cx = x;
  let idx = 0;
  for (const ch of text) {
    const g = glyphFor(ch);
    const col = idx === accentIndex && accentColor ? accentColor : color;
    for (let row = 0; row < 7; row++) {
      for (let c = 0; c < 5; c++) {
        if (g[row][c] === "1") {
          fillRect(cx + c * scale, y + row * scale, scale, scale, col);
        }
      }
    }
    cx += 6 * scale;
    idx++;
  }
}

function drawTextCentered(text, centerX, y, scale, color, accentIndex, accentColor) {
  drawText(text, centerX - textWidth(text, scale) / 2, y, scale, color, accentIndex, accentColor);
}

// ---------------------------------------------------------------------------
// Background: vertical gradient plus a soft orange glow behind the logo.
// ---------------------------------------------------------------------------
function paintBackground() {
  for (let sy = 0; sy < W; sy++) {
    const t = sy / (W - 1);
    const r = BG_TOP[0] + (BG_BOTTOM[0] - BG_TOP[0]) * t;
    const g = BG_TOP[1] + (BG_BOTTOM[1] - BG_TOP[1]) * t;
    const b = BG_TOP[2] + (BG_BOTTOM[2] - BG_TOP[2]) * t;
    for (let sx = 0; sx < W; sx++) {
      const i = (sy * W + sx) * 4;
      px[i] = Math.round(r);
      px[i + 1] = Math.round(g);
      px[i + 2] = Math.round(b);
      px[i + 3] = 255;
    }
  }
  // Soft glow centred on the logo, fading out over ~420 logical px.
  const gx = SIZE / 2;
  const gy = 165;
  const rad = 430;
  const x0 = Math.max(0, Math.round((gx - rad) * SS));
  const x1 = Math.min(W, Math.round((gx + rad) * SS));
  const y0 = Math.max(0, Math.round((gy - rad) * SS));
  const y1 = Math.min(W, Math.round((gy + rad) * SS));
  for (let sy = y0; sy < y1; sy++) {
    for (let sx = x0; sx < x1; sx++) {
      const dx = sx / SS - gx;
      const dy = sy / SS - gy;
      const d = Math.sqrt(dx * dx + dy * dy) / rad;
      if (d >= 1) continue;
      const a = 0.12 * (1 - d) * (1 - d);
      setPixel(sx, sy, ORANGE, a);
    }
  }
}

// ---------------------------------------------------------------------------
// Official Doppio logo, unaltered geometry from the brief's SVG
// (viewBox 0 0 330 100). On this dark background the #3B2C56 fills become
// #F3EEE9, as the brief instructs. The wordmark's second "p" stays orange.
// ---------------------------------------------------------------------------
function drawLogo(ox, oy, k) {
  const c1x = ox + 42 * k;
  const c1y = oy + 46 * k;
  const c1r = 26 * k;
  const c2x = ox + 62 * k;
  const c2y = oy + 58 * k;
  const c2r = 22 * k;
  fillCircle(c1x, c1y, c1r, CREAM);
  fillLogoSecondCircle(c2x, c2y, c2r, c1x, c1y, c1r, ORANGE, LIGHT_ORANGE);
  // Wordmark: "DOPPIO", cap height ~7 * scale; SVG font size 50 * k.
  const scale = Math.round((50 * k * 0.72) / 7);
  const baseline = oy + 68 * k;
  const top = baseline - 7 * scale;
  drawText("DOPPIO", ox + 100 * k, top, scale, CREAM, 3, ORANGE);
}

// ---------------------------------------------------------------------------
// Layout (logical 1080 x 1080 coordinates).
// ---------------------------------------------------------------------------
function paintPoster() {
  paintBackground();

  // Logo lockup, centred: viewBox is 330 wide, scaled to ~640.
  const k = 640 / 330;
  const logoW = 330 * k;
  drawLogo((SIZE - logoW) / 2, 66, k);

  // Headline, two lines. Second line in orange.
  drawTextCentered("NEVER MISS", SIZE / 2, 296, 13, CREAM);
  drawTextCentered("A WORD", SIZE / 2, 416, 13, ORANGE);

  // Subhead, two lines.
  drawTextCentered("AI NOTE TAKER FOR MEETINGS,", SIZE / 2, 556, 5, DIM);
  drawTextCentered("CLASSES & CALLS", SIZE / 2, 598, 5, DIM);

  // Live-transcription sound wave: deterministic bar heights.
  const bandY = 660;
  const bandH = 96;
  const barW = 16;
  const gap = 10;
  const count = 34;
  const totalW = count * barW + (count - 1) * gap;
  let bx = (SIZE - totalW) / 2;
  for (let i = 0; i < count; i++) {
    const wave = 0.5 + 0.5 * Math.sin(i * 0.85) * Math.cos(i * 0.53 + 0.7);
    const h = 18 + 78 * wave;
    const col = i % 7 === 3 ? CREAM : ORANGE;
    fillRect(bx, bandY + (bandH - h) / 2, barW, h, col);
    bx += barW + gap;
  }

  // Caption under the wave.
  drawTextCentered("TRANSCRIBES LIVE IN 60+ LANGUAGES", SIZE / 2, 786, 4, CREAM);

  // Fact rows with orange markers.
  const facts = [
    "60+ LANGUAGES \u2014 EVEN MID-SENTENCE",
    "NO BOT JOINS YOUR CALL",
    "AUDIO NEVER STORED",
  ];
  let fy = 846;
  for (const f of facts) {
    fillRect(128, fy + 8, 12, 12, ORANGE);
    drawText(f, 156, fy, 4, DIM);
    fy += 34;
  }

  // Divider, call to action, footnote.
  fillRect(140, 962, SIZE - 280, 2, LINE);
  drawTextCentered("TRY FREE: HEYDOPPIO.COM", SIZE / 2, 984, 6, CREAM);
  drawTextCentered("2 HOURS FREE A MONTH \u00b7 NO CARD", SIZE / 2, 1032, 3, FAINT);
}

// ---------------------------------------------------------------------------
// PNG encoder: 8-bit RGB, filter 0 on every row, zlib level 9. Deterministic:
// same pixels always produce the same bytes (no timestamps anywhere).
// ---------------------------------------------------------------------------
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, "ascii");
  data.copy(out, 8);
  out.writeUInt32BE(crc32(Buffer.concat([Buffer.from(type, "ascii"), data])), 8 + data.length);
  return out;
}

function encodePng() {
  // Box-downsample the supersampled RGBA buffer to RGB.
  const raw = Buffer.alloc(SIZE * (1 + SIZE * 3));
  let p = 0;
  for (let y = 0; y < SIZE; y++) {
    raw[p++] = 0; // filter: none
    for (let x = 0; x < SIZE; x++) {
      let r = 0;
      let g = 0;
      let b = 0;
      for (let dy = 0; dy < SS; dy++) {
        for (let dx = 0; dx < SS; dx++) {
          const i = ((y * SS + dy) * W + (x * SS + dx)) * 4;
          r += px[i];
          g += px[i + 1];
          b += px[i + 2];
        }
      }
      const n = SS * SS;
      raw[p++] = Math.round(r / n);
      raw[p++] = Math.round(g / n);
      raw[p++] = Math.round(b / n);
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(SIZE, 0);
  ihdr.writeUInt32BE(SIZE, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // colour type RGB
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([
    sig,
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

// ---------------------------------------------------------------------------
// Main: paint, write poster.png + POST.json into the output dir.
// Only the output dir's children are removed, never the dir itself.
// ---------------------------------------------------------------------------
function clearDirChildren(dir) {
  if (!existsSync(dir)) return;
  for (const name of readdirSync(dir)) {
    rmSync(join(dir, name), { recursive: true, force: true });
  }
}

function main() {
  mkdirSync(OUT_DIR, { recursive: true });
  clearDirChildren(OUT_DIR);
  const postJson = readFileSync(join(BOT_DIR, "POST.json"));
  paintPoster();
  writeFileSync(join(OUT_DIR, "poster.png"), encodePng());
  writeFileSync(join(OUT_DIR, "POST.json"), postJson);
}

main();
