// GIF animado SIN FONDO de la apertura Kiddtendo, para difusión.
// Requiere el juego corriendo (npm run dev). Uso:
//   node tools/gif-apertura.mjs [escala=4] [salida=production/difusion/kiddtendo-apertura-x4.gif]
// Captura la apertura a resolución nativa (180x320, escala 1) cada 2 ticks (30 cuadros/s),
// recorta el logo, vuelve transparente el azul de fondo y codifica el GIF a mano
// (paleta global, disposición 2 para que no queden rastros, se repite siempre).
import { chromium } from '@playwright/test';
import { PNG } from 'pngjs';
import { writeFileSync } from 'node:fs';

const S = Number(process.argv[2] ?? 4);
const out = process.argv[3] ?? `production/difusion/kiddtendo-apertura-x${S}.gif`;
const CROP = { x: 18, y: 96, w: 144, h: 92 }; // logo + "Kiddo Games" + destello, con lugar para la caída
const HOLD_MS = 1400; // pausa en el último cuadro antes de repetir

const b = await chromium.launch();
const p = await (await b.newContext({ viewport: { width: 180, height: 320 }, deviceScaleFactor: 1 })).newPage();
await p.goto('http://localhost:5173/?test');
await p.waitForFunction(() => window.__kiddo);
await p.waitForTimeout(500);
await p.evaluate(() => { const a = window.__kiddo; a.press(80, 120); a.step(1); a.release(80, 120); });
const shots = [];
for (;;) {
  const s = await p.evaluate(() => window.__kiddo.state());
  if (s.state !== 'boot') break;
  if (s.stateT >= 480) shots.push(PNG.sync.read(await p.screenshot()));
  await p.evaluate(() => window.__kiddo.step(2));
}
await b.close();

const at = (im, x, y) => im.data.readUInt32BE((y * im.width + x) * 4);
const BG = at(shots[0], 2, 2);
const pal = new Map();
const W = CROP.w * S, H = CROP.h * S;
let frames = shots.map((im) => {
  const idx = new Uint8Array(W * H);
  for (let y = 0; y < CROP.h; y++)
    for (let x = 0; x < CROP.w; x++) {
      const v = at(im, CROP.x + x, CROP.y + y);
      let k = 0;
      if (v !== BG) { if (!pal.has(v)) pal.set(v, pal.size + 1); k = pal.get(v); }
      for (let j = 0; j < S; j++) idx.fill(k, (y * S + j) * W + x * S, (y * S + j) * W + x * S + S);
    }
  return { idx, ms: 1000 / 30 };
});
if (pal.size > 255) throw new Error(`demasiados colores: ${pal.size}`);
while (frames.length > 1 && frames[0].idx.every((v) => v === 0) && frames[1].idx.every((v) => v === 0)) frames.shift();
const merged = [];
for (const fr of frames) {
  const prev = merged[merged.length - 1];
  if (prev && prev.idx.every((v, i) => v === fr.idx[i])) prev.ms += fr.ms;
  else merged.push({ ...fr });
}
merged[merged.length - 1].ms += HOLD_MS;
frames = merged;

let bits = 1;
while (1 << bits < pal.size + 1) bits++;
const N = 1 << bits;
const gct = Buffer.alloc(N * 3);
for (const [v, k] of pal) { gct[k * 3] = (v >>> 24) & 255; gct[k * 3 + 1] = (v >>> 16) & 255; gct[k * 3 + 2] = (v >>> 8) & 255; }

// --- LZW
function lzw(indices, minCode) {
  const clear = 1 << minCode, eoi = clear + 1;
  let size = minCode + 1, next = eoi + 1;
  let dict = new Map();
  const bytes = [];
  let cur = 0, nbits = 0;
  const emit = (code) => {
    cur |= code << nbits; nbits += size;
    while (nbits >= 8) { bytes.push(cur & 255); cur >>>= 8; nbits -= 8; }
  };
  emit(clear);
  let prefix = indices[0];
  for (let i = 1; i < indices.length; i++) {
    const c = indices[i], key = prefix * 256 + c;
    if (dict.has(key)) { prefix = dict.get(key); continue; }
    emit(prefix);
    if (next < 4096) {
      dict.set(key, next++);
      if (next > 1 << size && size < 12) size++;
    } else {
      emit(clear);
      dict = new Map(); size = minCode + 1; next = eoi + 1;
    }
    prefix = c;
  }
  emit(prefix);
  emit(eoi);
  if (nbits > 0) bytes.push(cur & 255);
  const blocks = [];
  for (let i = 0; i < bytes.length; i += 255) {
    const chunk = bytes.slice(i, i + 255);
    blocks.push(Buffer.from([chunk.length, ...chunk]));
  }
  blocks.push(Buffer.from([0]));
  return Buffer.concat(blocks);
}

const parts = [];
const hdr = Buffer.alloc(13);
hdr.write('GIF89a', 0, 'ascii');
hdr.writeUInt16LE(W, 6); hdr.writeUInt16LE(H, 8);
hdr[10] = 0x80 | ((bits - 1) << 4) | (bits - 1); // tabla global, profundidad, tamaño
hdr[11] = 0; hdr[12] = 0;
parts.push(hdr, gct);
parts.push(Buffer.from([0x21, 0xff, 0x0b, ...Buffer.from('NETSCAPE2.0'), 0x03, 0x01, 0x00, 0x00, 0x00])); // repetir siempre
let acc = 0, used = 0;
for (const fr of frames) {
  // demoras en centesimas sin acumular error de redondeo
  acc += fr.ms / 10;
  const cs = Math.max(2, Math.round(acc - used));
  used += cs;
  parts.push(Buffer.from([0x21, 0xf9, 0x04, (2 << 2) | 1, cs & 255, cs >> 8, 0, 0])); // disposicion 2, transparente = 0
  const desc = Buffer.alloc(10);
  desc[0] = 0x2c; desc.writeUInt16LE(0, 1); desc.writeUInt16LE(0, 3); desc.writeUInt16LE(W, 5); desc.writeUInt16LE(H, 7); desc[9] = 0;
  const minCode = Math.max(2, bits);
  parts.push(desc, Buffer.from([minCode]), lzw(fr.idx, minCode));
}
parts.push(Buffer.from([0x3b]));
writeFileSync(out, Buffer.concat(parts));
console.log(`${out}: ${W}x${H}, ${frames.length} cuadros, ${pal.size} colores, ${(Buffer.concat(parts).length / 1024).toFixed(1)} KB`);
