// Convierte imagenes de Magnific (alta resolucion) en el PNG exacto que pide el
// manifiesto: tamaño de cuadro, cantidad y orden de cuadros, pivote y alfa.
// Resultado = BORRADOR IA (marca tEXt 'kiddo:ia-borrador'), base para retocar en
// Photoshop. Nunca pisa un PNG hecho por una persona (sin marca).
//
// Uso:
//   node tools/ia-sprite.mjs <id> --src a.png[,b.png...] [opciones]
//     --layout grid:3x3 | frames | single   (hoja de estados, una imagen por cuadro, o una para todos)
//     --fit 92x46        caja maxima del sujeto dentro del cuadro (por defecto: cuadro - 4 px)
//     --key auto|none    quita fondo plano por inundacion desde los bordes (si la imagen no trae alfa)
//     --outline auto|none|#RRGGBB   contorno interior de 1 px (auto = sombra oscura del color propio)
//     --cell 0,2         (grid) que celdas usar y en que orden
//     --halign right     pega el sujeto al borde derecho (o left)
//     --center anchor    centra el sujeto en el pivote (por defecto, en el cuadro)
//     --tint-rows 0-70   (con --tints) solo vira esa franja de filas
//     --tint-mode luma   (con --tints) 'acierto' amarillo por luminancia, para paredes no naranjas
//     --recorte no       (con --align bottom) no recorta lo que sobresale arriba (pilas que crecen)
//     --tints            cuadros 'acierto'/'error' como variantes de color del primero
//     --place fill       cada fuente ya es el cuadro completo (recortes de tools/ia-escena.mjs)
//     --force            sobrescribe aunque el archivo no tenga marca (NO usar con arte de personas)
import { PNG } from 'pngjs';
import { crc32 } from 'node:zlib';
import { existsSync, mkdirSync, readFileSync, writeFileSync, copyFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const GFX = 'assets/graphics';
const MARK_IA = 'kiddo:ia-borrador';
const MARK_PH = 'kiddo:placeholder';

// ------------------------------------------------------------------ args
const [id, ...rest] = process.argv.slice(2);
if (!id) { console.error('uso: node tools/ia-sprite.mjs <id> --src a.png [...]'); process.exit(1); }
const opt = {};
for (let i = 0; i < rest.length; i++) {
  const a = rest[i];
  if (!a.startsWith('--')) continue;
  const k = a.slice(2), v = rest[i + 1];
  if (v === undefined || v.startsWith('--')) opt[k] = true; else { opt[k] = v; i++; }
}

function loadManifest() {
  const m = JSON.parse(readFileSync(`${GFX}/manifest.json`, 'utf8'));
  for (const inc of m.include ?? []) if (existsSync(`${GFX}/${inc}`)) m.assets.push(...JSON.parse(readFileSync(`${GFX}/${inc}`, 'utf8')).assets);
  return m;
}
const spec = loadManifest().assets.find((s) => s.id === id);
if (!spec) { console.error(`id desconocido: ${id}`); process.exit(1); }
const [fw, fh] = spec.size;
const n = Math.max(1, spec.frames ?? 1);
const names = spec.frameNames ?? Array.from({ length: n }, (_, i) => `f${i}`);
const alphaMode = spec.alpha ?? 'binary';
const [game, name] = id.includes('/') ? [id.split('/')[0], id.split('/').slice(1).join('-')] : ['shell', id];
const outPath = join(GFX, spec.file);
const workDir = join('production/graphics/ia', game, name);
mkdirSync(workDir, { recursive: true });

// ------------------------------------------------------------------ imagen
const img = (w, h) => ({ w, h, px: new Float32Array(w * h * 4) }); // RGBA 0..255, no premultiplicado
function read(path) {
  const p = PNG.sync.read(readFileSync(path));
  const o = img(p.width, p.height);
  for (let i = 0; i < p.data.length; i++) o.px[i] = p.data[i];
  return o;
}
function crop(s, x0, y0, w, h) {
  const o = img(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const si = ((y0 + y) * s.w + x0 + x) * 4, di = (y * w + x) * 4;
    for (let c = 0; c < 4; c++) o.px[di + c] = s.px[si + c];
  }
  return o;
}
function toPng(o) {
  const p = new PNG({ width: o.w, height: o.h });
  for (let i = 0; i < o.px.length; i++) p.data[i] = Math.max(0, Math.min(255, Math.round(o.px[i])));
  return PNG.sync.write(p);
}
function withMark(buf, mark) {
  const data = Buffer.from(`Software\0${mark}`, 'latin1');
  const type = Buffer.from('tEXt');
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(Buffer.concat([type, data])) >>> 0);
  return Buffer.concat([buf.subarray(0, 33), len, type, data, crc, buf.subarray(33)]);
}

/** Fondo plano -> transparente: inundacion desde los bordes con tolerancia (no borra blancos internos). */
function keyOut(o, tol = 40) {
  // si la fuente ya trae alfa de verdad (p. ej. quitado el fondo en Magnific) no se toca;
  // las filas vacias (alfa 0) de un recorte de tools/ia-escena.mjs no cuentan: se atraviesan
  let partial = false;
  for (let i = 3; i < o.px.length; i += 4) if (o.px[i] > 5 && o.px[i] < 250) { partial = true; break; }
  if (partial) return o;
  const corners = [[0, 0], [o.w - 1, 0], [0, o.h - 1], [o.w - 1, o.h - 1]].map(([x, y]) => (y * o.w + x) * 4).filter((i) => o.px[i + 3] > 128);
  if (!corners.length) return o;
  const bg = [0, 1, 2].map((c) => corners.map((i) => o.px[i + c]).sort((a, b) => a - b)[Math.floor((corners.length - 1) / 2)]);
  const dist = (i) => Math.max(Math.abs(o.px[i] - bg[0]), Math.abs(o.px[i + 1] - bg[1]), Math.abs(o.px[i + 2] - bg[2]));
  const seen = new Uint8Array(o.w * o.h);
  const stack = [];
  for (let x = 0; x < o.w; x++) stack.push(x, (o.h - 1) * o.w + x);
  for (let y = 0; y < o.h; y++) stack.push(y * o.w, y * o.w + o.w - 1);
  while (stack.length) {
    const k = stack.pop();
    if (seen[k]) continue;
    const d = o.px[k * 4 + 3] < 128 ? 0 : dist(k * 4);
    if (d > tol) continue;
    seen[k] = 1;
    o.px[k * 4 + 3] = d < tol * 0.5 ? 0 : Math.min(o.px[k * 4 + 3], 255 * ((d - tol * 0.5) / (tol * 0.5)));
    const x = k % o.w, y = (k / o.w) | 0;
    if (x > 0) stack.push(k - 1); if (x < o.w - 1) stack.push(k + 1);
    if (y > 0) stack.push(k - o.w); if (y < o.h - 1) stack.push(k + o.w);
  }
  return o;
}

/** Caja del componente conexo mas grande (el sujeto; ignora humo o motas sueltas). */
function mainBox(o) {
  const lab = new Int32Array(o.w * o.h).fill(-1);
  let best = null;
  for (let s = 0; s < o.w * o.h; s++) {
    if (lab[s] !== -1 || o.px[s * 4 + 3] < 128) continue;
    let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1, cnt = 0;
    const st = [s]; lab[s] = s;
    while (st.length) {
      const k = st.pop(); cnt++;
      const x = k % o.w, y = (k / o.w) | 0;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      for (const j of [x > 0 ? k - 1 : -1, x < o.w - 1 ? k + 1 : -1, y > 0 ? k - o.w : -1, y < o.h - 1 ? k + o.w : -1])
        if (j >= 0 && lab[j] === -1 && o.px[j * 4 + 3] >= 128) { lab[j] = s; st.push(j); }
    }
    if (!best || cnt > best.cnt) best = { x0, y0, x1, y1, cnt, label: s };
  }
  if (!best) return null;
  // solo el sujeto: borra humo, motas y pedazos de celdas vecinas (el codigo dibuja humo y vapor)
  if (opt.solo !== 'no') for (let k = 0; k < lab.length; k++) if (lab[k] !== best.label && o.px[k * 4 + 3] >= 128) o.px[k * 4 + 3] = 0;
  return { x: best.x0, y: best.y0, w: best.x1 - best.x0 + 1, h: best.y1 - best.y0 + 1 };
}

/** Reduccion por area con alfa premultiplicado: cada pixel destino promedia su huella en la fuente. */
function resample(src, scale, ox, oy, w, h) {
  const o = img(w, h);
  const inv = 1 / scale;
  for (let ty = 0; ty < h; ty++) for (let tx = 0; tx < w; tx++) {
    const sx0 = (tx - ox) * inv, sy0 = (ty - oy) * inv;
    const xa = Math.max(0, Math.floor(sx0)), xb = Math.min(src.w, Math.ceil(sx0 + inv));
    const ya = Math.max(0, Math.floor(sy0)), yb = Math.min(src.h, Math.ceil(sy0 + inv));
    let r = 0, g = 0, b = 0, a = 0, wsum = 0;
    for (let y = ya; y < yb; y++) {
      const wy = Math.min(y + 1, sy0 + inv) - Math.max(y, sy0);
      if (wy <= 0) continue;
      for (let x = xa; x < xb; x++) {
        const wx = Math.min(x + 1, sx0 + inv) - Math.max(x, sx0);
        if (wx <= 0) continue;
        const i = (y * src.w + x) * 4, wt = wx * wy, al = src.px[i + 3] / 255;
        r += src.px[i] * al * wt; g += src.px[i + 1] * al * wt; b += src.px[i + 2] * al * wt; a += al * wt;
        wsum += wt;
      }
    }
    const k = (ty * w + tx) * 4;
    // fuera de la fuente cuenta como transparente
    const full = inv * inv;
    if (a > 0) { o.px[k] = r / a; o.px[k + 1] = g / a; o.px[k + 2] = b / a; }
    o.px[k + 3] = (a / Math.max(full, wsum)) * 255;
  }
  return o;
}

function finishAlpha(o) {
  for (let i = 3; i < o.px.length; i += 4) {
    if (alphaMode === 'opaque') o.px[i] = 255;
    else if (alphaMode === 'binary') o.px[i] = o.px[i] >= 128 ? 255 : 0;
  }
}

/** Contorno interior de 1 px: borde del sujeto oscurecido (como el pixel art de las referencias). */
function outline(o, mode) {
  if (mode === 'none' || alphaMode === 'opaque') return;
  const fixed = typeof mode === 'string' && mode.startsWith('#') ? [1, 3, 5].map((i) => parseInt(mode.slice(i, i + 2), 16)) : null;
  const ink = [16, 29, 53];
  const edge = [];
  const solid = (x, y) => x >= 0 && y >= 0 && x < o.w && y < o.h && o.px[(y * o.w + x) * 4 + 3] >= 128;
  for (let y = 0; y < o.h; y++) for (let x = 0; x < o.w; x++)
    if (solid(x, y) && (!solid(x - 1, y) || !solid(x + 1, y) || !solid(x, y - 1) || !solid(x, y + 1))) edge.push(y * o.w + x);
  for (const k of edge) {
    const i = k * 4;
    for (let c = 0; c < 3; c++) o.px[i + c] = fixed ? fixed[c] : o.px[i + c] * 0.28 + ink[c] * 0.55;
  }
}

/** Variantes de resultado para fondos: acierto = calido amarillo, error = oscuro azulado. */
function tint(o, kind, rows) {
  const t = img(o.w, o.h);
  const [r0, r1] = rows ? String(rows).split('-').map(Number) : [0, o.h];
  for (let i = 0; i < o.px.length; i += 4) {
    const [r, g, b] = [o.px[i], o.px[i + 1], o.px[i + 2]];
    // fuera de la franja (por ejemplo la plancha) queda igual
    const y = Math.floor(i / 4 / o.w);
    // debajo de la franja, 24 filas mas donde solo se viran los naranjas (pared que asoma por los costados)
    const warm = r > 190 && r > g + 40 && b < 70;
    // --tint-only pared: en la franja solo se viran los pixeles de la pared lavanda (no los
    // objetos que la cruzan, como frascos o pilas de papel), sin la extension de naranjas
    const wall = b > r + 12 && b > g + 8 && 0.3 * r + 0.59 * g + 0.11 * b > 70;
    const k = opt['tint-only'] === 'pared'
      ? (y >= r0 && y < r1 && wall ? 1 : 0)
      : y < r0 ? 0 : y < r1 ? 1 : y < r1 + 24 && warm ? 1 : 0;
    if (k === 0) { for (let c = 0; c < 4; c++) t.px[i + c] = o.px[i + c]; continue; }
    const l = 0.3 * r + 0.59 * g + 0.11 * b;
    if (kind === 'acierto' && opt['tint-mode'] === 'luma') {
      // --tint-mode luma: amarillo por luminancia (paredes que no son naranjas, p. ej. lavanda)
      const q = Math.max(0, Math.min(1, (l - 60) / 150));
      t.px[i] = 170 + 85 * q; t.px[i + 1] = 110 + 116 * q; t.px[i + 2] = 10 + 100 * q;
    } else if (kind === 'acierto') { t.px[i] = 255 * 0.45 + r * 0.55; t.px[i + 1] = 205 * 0.45 + g * 0.55; t.px[i + 2] = 83 * 0.35 + b * 0.5; }
    else { const d = l / 255; t.px[i] = 16 + d * 60; t.px[i + 1] = 29 + d * 70; t.px[i + 2] = 53 + d * 95; }
    for (let c = 0; c < 3; c++) t.px[i + c] = t.px[i + c] * k + o.px[i + c] * (1 - k);
    t.px[i + 3] = o.px[i + 3];
  }
  return t;
}

// ------------------------------------------------------------------ cuadros fuente
const srcs = String(opt.src ?? '').split(',').filter(Boolean);
if (!srcs.length) { console.error('falta --src'); process.exit(1); }
const layout = String(opt.layout ?? 'frames');
let cells = [];
if (layout.startsWith('grid:')) {
  const [c, r] = layout.slice(5).split('x').map(Number);
  const s = read(srcs[0]);
  const cw = Math.floor(s.w / c), ch = Math.floor(s.h / r);
  for (let j = 0; j < r; j++) for (let i = 0; i < c; i++) cells.push(crop(s, i * cw, j * ch, cw, ch));
  // --cell 1 o --cell 0,2: que celdas de la grilla usar, en orden
  if (opt.cell !== undefined) cells = String(opt.cell).split(',').map((k) => cells[Number(k)]);
} else if (layout === 'single') {
  cells = [read(srcs[0])];
} else {
  cells = srcs.map(read);
}
const key = opt.key ?? 'auto';
if (key !== 'none') cells = cells.map((c) => keyOut(c, Number(opt.tol ?? 40)));

// ------------------------------------------------------------------ escala comun y armado
const strip = img(fw * n, fh);
const [fitW, fitH] = opt.fit ? String(opt.fit).split('x').map(Number) : [fw - 4, fh - 4];
// --place fill: la fuente ya es el cuadro entero (recortes de tools/ia-escena.mjs): sin buscar sujeto
const opaqueFill = alphaMode === 'opaque' || layout === 'single' || opt.place === 'fill';
const boxes = cells.map((c) => (opaqueFill ? { x: 0, y: 0, w: c.w, h: c.h } : mainBox(c)));
if (opt.verbose) boxes.forEach((b, i) => console.log(`  celda ${i}: ${cells[i].w}x${cells[i].h} sujeto`, b));
// mediana: un estado con humo pegado o un salpicon no achica a todos los demas
const med = (a) => a.slice().sort((x, y) => x - y)[Math.floor(a.length / 2)];
const used = boxes.slice(0, n).filter(Boolean);
const maxW = opaqueFill ? used[0].w : med(used.map((b) => b.w));
const maxH = opaqueFill ? used[0].h : med(used.map((b) => b.h));
const scale = opaqueFill ? Math.max(fw / maxW, fh / maxH) : Math.min(fitW / maxW, fitH / maxH);
// alineado por la base: lo que sobresale arriba de la altura tipica (humo) se recorta
if (!opaqueFill && opt.align === 'bottom' && opt.recorte !== 'no') boxes.forEach((b, i) => {
  if (!b) return;
  const top = b.y + b.h - maxH * 1.0;
  if (top <= b.y) return;
  const c = cells[i];
  for (let y = 0; y < Math.floor(top); y++) for (let x = 0; x < c.w; x++) c.px[(y * c.w + x) * 4 + 3] = 0;
});
const [ax, ay] = spec.anchor ?? [fw / 2, fh - 1];
const frames = [];
for (let f = 0; f < n; f++) {
  const tintKind = opt.tints && (names[f] === 'acierto' || names[f] === 'error') ? names[f] : null;
  const ci = layout === 'single' || tintKind ? 0 : f;
  const cell = cells[ci], b = boxes[ci];
  if (!cell || !b) { console.error(`falta el cuadro ${f} (${names[f]})`); process.exit(1); }
  // centro del sujeto -> centro del cuadro (horizontal en el pivote)
  // por defecto centrado en el cuadro; --center anchor lo centra en el pivote
  const cx = !opaqueFill && opt.center === 'anchor' ? ax : fw / 2, cy = fh / 2;
  // --halign right|left: pega el sujeto a un borde (por ejemplo el mango donde agarra el guante)
  const ox = opt.halign === 'right' ? fw - (b.x + b.w) * scale : opt.halign === 'left' ? -b.x * scale : cx - (b.x + b.w / 2) * scale;
  const oy = !opaqueFill && opt.align === 'bottom' ? cy + (maxH * scale) / 2 - (b.y + b.h) * scale : cy - (b.y + b.h / 2) * scale;
  let fr = resample(cell, scale, ox, oy, fw, fh);
  if (tintKind) fr = tint(fr, tintKind, opt['tint-rows']);
  finishAlpha(fr);
  outline(fr, opt.outline ?? 'auto');
  frames.push(fr);
  for (let y = 0; y < fh; y++) for (let x = 0; x < fw; x++)
    for (let c = 0; c < 4; c++) strip.px[(y * strip.w + f * fw + x) * 4 + c] = fr.px[(y * fw + x) * 4 + c];
  // original en alta, por cuadro, para retocar en Photoshop
  writeFileSync(join(workDir, `${String(f).padStart(2, '0')}-${names[f]}@alta.png`), toPng(cell));
}

// ------------------------------------------------------------------ salida protegida
const existing = existsSync(outPath) ? readFileSync(outPath) : null;
const isPh = existing?.includes(MARK_PH), isIa = existing?.includes(MARK_IA);
if (existing && !isPh && !isIa && !opt.force) {
  console.error(`${outPath} no tiene marca de provisorio ni de borrador IA: es trabajo de una persona, no se toca.`);
  process.exit(2);
}
if (isPh && !existsSync(join(workDir, 'provisorio.png'))) copyFileSync(outPath, join(workDir, 'provisorio.png'));
mkdirSync(dirname(outPath), { recursive: true });
writeFileSync(outPath, withMark(toPng(strip), MARK_IA));

// vista a 4x sobre damero gris (para revisar)
const S = 4, prev = img(strip.w * S, strip.h * S);
for (let y = 0; y < prev.h; y++) for (let x = 0; x < prev.w; x++) {
  const si = (((y / S) | 0) * strip.w + ((x / S) | 0)) * 4, di = (y * prev.w + x) * 4;
  const bg = ((x >> 4) + (y >> 4)) % 2 ? 200 : 230, a = strip.px[si + 3] / 255;
  for (let c = 0; c < 3; c++) prev.px[di + c] = strip.px[si + c] * a + bg * (1 - a);
  prev.px[di + 3] = 255;
}
writeFileSync(join(workDir, 'vista@4x.png'), toPng(prev));
console.log(`${id}: ${n} cuadros ${fw}x${fh}, escala ${scale.toFixed(4)} -> ${outPath} (borrador IA)`);
console.log(`  originales y vista: ${workDir}/`);
