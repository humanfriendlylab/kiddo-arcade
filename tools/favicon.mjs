// Favicon de la web del juego a partir de una imagen fuente (PNG con fondo blanco o
// transparente). Uso: node tools/favicon.mjs production/graphics/web/favicon-original.png
//
// - Quita el fondo blanco que toca los bordes (inundación con tolerancia; los blancos
//   internos, como los guantes, se conservan porque tienen contorno).
// - Recorta al dibujo, lo centra en un cuadrado con margen y lo reduce promediando
//   área (con alfa premultiplicado) a 16, 32, 48, 192 y 512 px.
// - apple-touch-icon 180 px sobre el celeste del cielo (#52ADDE): iOS no usa alfa.
// - favicon.ico con 16/32/48 (entradas PNG).
// Salida en assets/web/ (se sirve tal cual en la raíz del sitio).
import { PNG } from 'pngjs';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const src = process.argv[2];
if (!src) throw new Error('uso: node tools/favicon.mjs <imagen.png>');
const OUT = 'assets/web';
const SKY = [0x52, 0xad, 0xde];

const im = PNG.sync.read(readFileSync(src));
const { width: W, height: H } = im;
const px = new Float64Array(im.data); // RGBA 0..255

// --- fondo: inundacion desde los bordes por pixeles casi blancos
const isBg = (i) => px[i + 3] < 16 || (px[i] > 235 && px[i + 1] > 235 && px[i + 2] > 235);
const seen = new Uint8Array(W * H), stack = [];
for (let x = 0; x < W; x++) stack.push(x, (H - 1) * W + x);
for (let y = 0; y < H; y++) stack.push(y * W, y * W + W - 1);
while (stack.length) {
  const k = stack.pop();
  if (seen[k] || !isBg(k * 4)) continue;
  seen[k] = 1;
  px[k * 4 + 3] = 0;
  const x = k % W, y = (k / W) | 0;
  if (x > 0) stack.push(k - 1);
  if (x < W - 1) stack.push(k + 1);
  if (y > 0) stack.push(k - W);
  if (y < H - 1) stack.push(k + W);
}
// borde antialiasado contra el blanco: los pixeles claros pegados al fondo se vuelven semitransparentes
for (let k = 0; k < W * H; k++) {
  if (seen[k] || px[k * 4 + 3] === 0) continue;
  const x = k % W, y = (k / W) | 0;
  const nearBg = (x > 0 && seen[k - 1]) || (x < W - 1 && seen[k + 1]) || (y > 0 && seen[k - W]) || (y < H - 1 && seen[k + W]);
  if (!nearBg) continue;
  const light = Math.min(px[k * 4], px[k * 4 + 1], px[k * 4 + 2]);
  if (light > 200) px[k * 4 + 3] = Math.round(255 * (1 - (light - 200) / 55));
}

// --- recorte al dibujo y cuadrado con margen
let x0 = W, y0 = H, x1 = 0, y1 = 0;
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (px[(y * W + x) * 4 + 3] > 0) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
const side = Math.max(x1 - x0 + 1, y1 - y0 + 1);

/** Reduce el cuadrado (lado `side`, con `pad` de margen relativo) a n x n por promedio de area. */
function render(n, pad, bg = null) {
  const out = new PNG({ width: n, height: n });
  const S = side * (1 + 2 * pad), ox = x0 - (S - (x1 - x0 + 1)) / 2, oy = y0 - (S - (y1 - y0 + 1)) / 2;
  const f = S / n;
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      let r = 0, g = 0, b = 0, a = 0, area = 0;
      const sx0 = ox + i * f, sx1 = sx0 + f, sy0 = oy + j * f, sy1 = sy0 + f;
      for (let y = Math.floor(sy0); y < Math.ceil(sy1); y++)
        for (let x = Math.floor(sx0); x < Math.ceil(sx1); x++) {
          const w = (Math.min(x + 1, sx1) - Math.max(x, sx0)) * (Math.min(y + 1, sy1) - Math.max(y, sy0));
          if (w <= 0) continue;
          area += w;
          if (x < 0 || y < 0 || x >= W || y >= H) continue;
          const k = (y * W + x) * 4, al = px[k + 3] / 255;
          r += px[k] * al * w; g += px[k + 1] * al * w; b += px[k + 2] * al * w; a += al * w;
        }
      const o = (j * n + i) * 4;
      if (bg) {
        // compuesto sobre el fondo opaco
        const A = a / area;
        out.data[o] = Math.round((a ? r / a : 0) * A + bg[0] * (1 - A));
        out.data[o + 1] = Math.round((a ? g / a : 0) * A + bg[1] * (1 - A));
        out.data[o + 2] = Math.round((a ? b / a : 0) * A + bg[2] * (1 - A));
        out.data[o + 3] = 255;
      } else {
        out.data[o] = a ? Math.round(r / a) : 0;
        out.data[o + 1] = a ? Math.round(g / a) : 0;
        out.data[o + 2] = a ? Math.round(b / a) : 0;
        out.data[o + 3] = Math.round((255 * a) / area);
      }
    }
  return PNG.sync.write(out);
}

mkdirSync(OUT, { recursive: true });
const files = {};
for (const n of [16, 32, 48, 192, 512]) {
  files[n] = render(n, n <= 32 ? 0.01 : 0.04);
  writeFileSync(join(OUT, `favicon-${n}.png`), files[n]);
}
writeFileSync(join(OUT, 'apple-touch-icon.png'), render(180, 0.1, SKY));

// --- favicon.ico con entradas PNG (16, 32, 48)
const sizes = [16, 32, 48];
const head = Buffer.alloc(6 + 16 * sizes.length);
head.writeUInt16LE(0, 0); head.writeUInt16LE(1, 2); head.writeUInt16LE(sizes.length, 4);
let offset = head.length;
sizes.forEach((n, i) => {
  const e = 6 + i * 16;
  head.writeUInt8(n, e); head.writeUInt8(n, e + 1); head.writeUInt8(0, e + 2); head.writeUInt8(0, e + 3);
  head.writeUInt16LE(1, e + 4); head.writeUInt16LE(32, e + 6);
  head.writeUInt32LE(files[n].length, e + 8); head.writeUInt32LE(offset, e + 12);
  offset += files[n].length;
});
writeFileSync(join(OUT, 'favicon.ico'), Buffer.concat([head, ...sizes.map((n) => files[n])]));
console.log(`favicon: ${OUT}/favicon.ico, favicon-{16,32,48,192,512}.png, apple-touch-icon.png (recorte ${x1 - x0 + 1}x${y1 - y0 + 1})`);
