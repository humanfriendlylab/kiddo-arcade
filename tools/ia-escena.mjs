// Prepara una ESCENA de Magnific (fondo + objetos fijos en una sola imagen) para
// repartirla en varias capas del juego con la geometria exacta que usa la logica.
// 1) Remapea la imagen al espacio del escenario (por ejemplo 160x240) con tramos
//    lineales: '--ymap 0:0,120:0.50,158:0.66,240:1' = la fila 120 del juego sale
//    del 50 % de la altura de la imagen, etc. (igual con --xmap).
// 2) Recorta regiones en alta (x8) listas para `node tools/ia-sprite.mjs <id>
//    --layout frames --place fill`.
//
// Uso:
//   node tools/ia-escena.mjs --src escena.png --out dir [--size 160x240] [--scale 8]
//     [--ymap ...] [--xmap ...] --cut nombre:x,y,w,h[:blank=N][:shift=dx,dy] [--cut ...]
//   blank=N   filas de la region (en px de juego) que quedan transparentes desde arriba
//   dim=0.8   oscurece el recorte (capas de atras)
//   shift     corre el contenido dx,dy px de juego (acepta medios px), para variantes sutiles
//   --wrap-top P   lo que cae arriba de la imagen (fraccion < 0 en --ymap) repite las
//                  primeras P filas de la fuente: sirve para estirar una pared de azulejos
//                  hacia arriba sin deformarla (P = periodo de los azulejos en px de la fuente)
//   --ymap con dos puntos en la misma fila de juego = salto: repite una franja (otro
//                  periodo de azulejos) para ganar alto sin estirar
import { PNG } from 'pngjs';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const args = process.argv.slice(2);
const opt = { cut: [] };
for (let i = 0; i < args.length; i++) {
  if (!args[i].startsWith('--')) continue;
  const k = args[i].slice(2), v = args[i + 1];
  if (k === 'cut') opt.cut.push(v); else opt[k] = v;
  i++;
}
const [W, H] = String(opt.size ?? '160x240').split('x').map(Number);
const S = Number(opt.scale ?? 8);
const src = PNG.sync.read(readFileSync(opt.src));
mkdirSync(opt.out, { recursive: true });

/** Tramos 'juego:fraccion' -> funcion juego -> fraccion de la imagen fuente. */
function map(spec, total, srcLen, otherScale) {
  if (spec) {
    const pts = spec.split(',').map((p) => p.split(':').map(Number)).sort((a, b) => a[0] - b[0]);
    return (g) => {
      let i = 0;
      while (i < pts.length - 2 && g > pts[i + 1][0]) i++;
      const [g0, f0] = pts[i], [g1, f1] = pts[i + 1];
      return f0 + ((g - g0) / (g1 - g0)) * (f1 - f0);
    };
  }
  // por defecto: cubrir conservando proporcion (recorte centrado)
  const used = Math.min(1, (total / otherScale) / srcLen);
  return (g) => 0.5 - used / 2 + (g / total) * used;
}
const coverScale = Math.max(W / src.width, H / src.height);
const fx = map(opt.xmap, W, src.width, coverScale);
const fy = map(opt.ymap, H, src.height, coverScale);

const WRAP = Number(opt['wrap-top'] ?? 0);
function sample(x, y) {
  // bilineal en la fuente
  if (WRAP && y < 0) y = ((y % WRAP) + WRAP) % WRAP;
  const sx = Math.max(0, Math.min(src.width - 1.001, x)), sy = Math.max(0, Math.min(src.height - 1.001, y));
  const x0 = Math.floor(sx), y0 = Math.floor(sy), ax = sx - x0, ay = sy - y0;
  const out = [0, 0, 0, 0];
  for (const [dx, dy, w] of [[0, 0, (1 - ax) * (1 - ay)], [1, 0, ax * (1 - ay)], [0, 1, (1 - ax) * ay], [1, 1, ax * ay]]) {
    const i = ((y0 + dy) * src.width + x0 + dx) * 4;
    for (let c = 0; c < 4; c++) out[c] += src.data[i + c] * w;
  }
  return out;
}

for (const c of opt.cut) {
  const [name, rect, ...mods] = c.split(':');
  const [rx, ry, rw, rh] = rect.split(',').map(Number);
  let blank = 0, shx = 0, shy = 0, dim = 1;
  for (const m of mods) {
    if (m.startsWith('dim=')) dim = Number(m.slice(4));
    if (m.startsWith('blank=')) blank = Number(m.slice(6));
    if (m.startsWith('shift=')) [shx, shy] = m.slice(6).split(',').map(Number);
  }
  const ow = rw * S, oh = rh * S;
  const o = new PNG({ width: ow, height: oh });
  for (let y = 0; y < oh; y++) for (let x = 0; x < ow; x++) {
    const k = (y * ow + x) * 4;
    if (y < blank * S) { o.data[k + 3] = 0; continue; }
    const gx = rx + Math.max(0, Math.min(rw - 0.01, x / S - shx)), gy = ry + Math.max(0, Math.min(rh - 0.01, y / S - shy));
    const px = sample(fx(gx) * src.width, fy(gy) * src.height);
    for (let ch = 0; ch < 4; ch++) o.data[k + ch] = Math.round(ch < 3 ? px[ch] * dim : px[ch]);
  }
  writeFileSync(join(opt.out, `${name}.png`), PNG.sync.write(o));
  console.log(`${name}: ${rw}x${rh} (x${S}) -> ${join(opt.out, name + '.png')}`);
}
