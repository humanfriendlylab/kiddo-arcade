// Logo animado de Human Friendly (GIF original de la agencia) reducido a pixel art.
// Uso: node tools/logo-hf.mjs production/graphics/references/brand/human-friendly.gif
// Necesita ffmpeg en el PATH (solo para leer los cuadros del GIF).
//
// - Saca los 7 cuadros del GIF, quita el blanco (fondo y huecos de letras: el juego
//   lo apoya sobre una placa blanca dibujada por codigo) y recorta al dibujo.
// - Engorda el trazo rojo del muñequito antes de reducir, para que a 1x no se corte.
// - Reduce por area a dos tamaños y deja solo dos tintas: negro y rojo del logo.
// - Escribe las tiras (cuadros uno al lado del otro) en production/graphics/references/brand/;
//   `npm run assets` las copia a assets/graphics/brand/ como provisorio (placeholderFrom).
import { PNG } from 'pngjs';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const src = process.argv[2];
if (!src) throw new Error('uso: node tools/logo-hf.mjs <logo.gif>');
const OUT = 'production/graphics/references/brand';
const SIZES = { 'human-friendly': 132, 'human-friendly-mini': 72 };
const BLACK = [16, 16, 16], RED = [224, 38, 24];

const tmp = mkdtempSync(join(tmpdir(), 'logo-hf-'));
execFileSync('ffmpeg', ['-v', 'error', '-i', src, '-fps_mode', 'passthrough', join(tmp, 'f%02d.png')]);
const frames = readdirSync(tmp).filter((f) => f.endsWith('.png')).sort().map((f) => PNG.sync.read(readFileSync(join(tmp, f))));
rmSync(tmp, { recursive: true, force: true });
const W = frames[0].width, H = frames[0].height;

// clase por pixel: 0 vacio (blanco), 1 negro, 2 rojo
const classes = frames.map((im) => {
  const c = new Uint8Array(W * H);
  for (let k = 0; k < W * H; k++) {
    const r = im.data[k * 4], g = im.data[k * 4 + 1], b = im.data[k * 4 + 2], a = im.data[k * 4 + 3];
    if (a < 128 || Math.min(r, g, b) > 190) continue;
    c[k] = r > 120 && r > g * 1.8 ? 2 : 1;
  }
  return c;
});

// recorte comun a todos los cuadros (asi el logo no salta)
let x0 = W, y0 = H, x1 = 0, y1 = 0;
for (const c of classes) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (c[y * W + x]) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
const CW = x1 - x0 + 1, CH = y1 - y0 + 1;

/** Dilatacion cuadrada separable de la mascara roja (radio en px de la fuente). */
function dilateRed(c, rad) {
  const m = new Uint8Array(W * H), out = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) {
    let last = -1e9;
    for (let x = 0; x < W; x++) { if (c[y * W + x] === 2) last = x; if (x - last <= rad) m[y * W + x] = 1; }
    last = 1e9;
    for (let x = W - 1; x >= 0; x--) { if (c[y * W + x] === 2) last = x; if (last - x <= rad) m[y * W + x] = 1; }
  }
  for (let x = 0; x < W; x++) {
    let last = -1e9;
    for (let y = 0; y < H; y++) { if (m[y * W + x]) last = y; if (y - last <= rad) out[y * W + x] = 1; }
    last = 1e9;
    for (let y = H - 1; y >= 0; y--) { if (m[y * W + x]) last = y; if (last - y <= rad) out[y * W + x] = 1; }
  }
  return out;
}

for (const [name, w] of Object.entries(SIZES)) {
  const f = CW / w, h = Math.round(CH / f);
  const strip = new PNG({ width: w * frames.length, height: h });
  classes.forEach((c, n) => {
    const red = dilateRed(c, Math.max(1, Math.round(f * (w < 100 ? 0.22 : 0.45))));
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++) {
        const sx0 = x0 + Math.floor(i * f), sx1 = x0 + Math.max(Math.floor(i * f) + 1, Math.floor((i + 1) * f));
        const sy0 = y0 + Math.floor(j * f), sy1 = y0 + Math.max(Math.floor(j * f) + 1, Math.floor((j + 1) * f));
        let blk = 0, rd = 0, tot = 0;
        for (let y = sy0; y < sy1; y++)
          for (let x = sx0; x < sx1; x++) {
            tot++;
            if (red[y * W + x]) rd++;
            else if (c[y * W + x] === 1) blk++;
          }
        const o = ((j * strip.width) + n * w + i) * 4;
        // el rojo manda (va encima de las letras); negro con media cobertura
        const col = rd / tot >= 0.3 ? RED : blk / tot >= 0.5 ? BLACK : null;
        if (!col) continue;
        strip.data[o] = col[0]; strip.data[o + 1] = col[1]; strip.data[o + 2] = col[2]; strip.data[o + 3] = 255;
      }
  });
  writeFileSync(join(OUT, `${name}.png`), PNG.sync.write(strip));
  console.log(`${OUT}/${name}.png: ${frames.length} cuadros de ${w}x${h}`);
}
