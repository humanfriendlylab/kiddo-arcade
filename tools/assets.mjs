// npm run assets            genera provisorios faltantes, plantillas, guias, capturas y catalogos
// npm run assets -- --check solo valida (para tests / antes de subir cambios)
//
// Reglas de seguridad:
// - Un PNG/WAV solo se (re)escribe si NO existe o si lleva la marca de provisorio
//   ('kiddo:placeholder' en un chunk tEXt / 'kiddo-synth' en el WAV). Nunca se pisa
//   un archivo hecho por la diseñadora o el responsable de sonido.
import { createServer } from 'vite';
import { chromium } from '@playwright/test';
import { PNG } from 'pngjs';
import { crc32 } from 'node:zlib';
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync, copyFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';

const CHECK = process.argv.includes('--check');
const GFX_DIR = 'assets/graphics';
const PROD = 'production/graphics';
const MARK = 'kiddo:placeholder';
function loadManifest(dir, key) {
  const m = JSON.parse(readFileSync(`${dir}/manifest.json`, 'utf8'));
  for (const inc of m.include ?? []) if (existsSync(`${dir}/${inc}`)) m[key].push(...JSON.parse(readFileSync(`${dir}/${inc}`, 'utf8'))[key]);
  return m;
}
const gfxManifest = loadManifest(GFX_DIR, 'assets');
const AUD_DIR = 'assets/audio';
const AUD_PROD = 'production/audio';
const audManifest = loadManifest(AUD_DIR, 'events');
const isPlaceholderWav = (path) => existsSync(path) && readFileSync(path).subarray(0, 512).includes('kiddo-synth');
const palette = JSON.parse(readFileSync('src/data/palette.json', 'utf8'));

const errors = [], warnings = [], log = [];
const isPlaceholderPng = (path) => existsSync(path) && readFileSync(path).includes(MARK);

// ------------------------------------------------------------------ PNG utils
function withMark(png) {
  const data = Buffer.from(`Software\0${MARK}`, 'latin1');
  const type = Buffer.from('tEXt');
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(Buffer.concat([type, data])) >>> 0);
  return Buffer.concat([png.subarray(0, 33), len, type, data, crc, png.subarray(33)]);
}
function readPng(path) {
  return PNG.sync.read(readFileSync(path));
}
function frameCount(s) { return Math.max(1, s.frames ?? 1); }
function anchorOf(s) { return s.anchor ?? [Math.floor(s.size[0] / 2), s.size[1] - 1]; }

/** Reduccion por area con alfa (para placeholderFrom): borde duro al 50 %. */
function reduceTo(srcPath, w, h) {
  const src = readPng(srcPath);
  const out = new PNG({ width: w, height: h });
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const x0 = Math.floor((x * src.width) / w), x1 = Math.max(x0 + 1, Math.floor(((x + 1) * src.width) / w));
      const y0 = Math.floor((y * src.height) / h), y1 = Math.max(y0 + 1, Math.floor(((y + 1) * src.height) / h));
      let r = 0, g = 0, b = 0, a = 0, n = 0;
      for (let yy = y0; yy < y1; yy++)
        for (let xx = x0; xx < x1; xx++) {
          const i = (yy * src.width + xx) * 4, al = src.data[i + 3] / 255;
          r += src.data[i] * al; g += src.data[i + 1] * al; b += src.data[i + 2] * al; a += al; n++;
        }
      const o = (y * w + x) * 4;
      const cov = a / n;
      out.data[o] = a ? r / a : 0; out.data[o + 1] = a ? g / a : 0; out.data[o + 2] = a ? b / a : 0;
      out.data[o + 3] = cov >= 0.5 ? 255 : 0;
    }
  return PNG.sync.write(out);
}

// ------------------------------------------------------------------ validacion
const PAL = new Set(palette.banks.flatMap((b) => b.colors.map((c) => {
  const n = parseInt(c.hex.slice(1), 16), q = (v) => { const k = Math.round((v * 31) / 255); return (k << 3) | (k >> 2); };
  return (q(n >> 16 & 255) << 16) | (q(n >> 8 & 255) << 8) | q(n & 255);
})));

function checkGraphics() {
  const seen = new Set();
  const referenced = new Set();
  for (const s of gfxManifest.assets) {
    if (seen.has(s.id)) errors.push(`${s.id}: id repetido`);
    seen.add(s.id);
    referenced.add(s.file);
    const path = join(GFX_DIR, s.file);
    if (!existsSync(path)) { errors.push(`${s.id}: falta ${path}`); continue; }
    const buf = readFileSync(path);
    if (buf.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a') { errors.push(`${s.id}: ${path} no es PNG`); continue; }
    const png = PNG.sync.read(buf);
    const ew = s.size[0] * frameCount(s), eh = s.size[1];
    if (png.width !== ew || png.height !== eh) errors.push(`${s.id}: ${path} mide ${png.width}x${png.height}, tiene que medir ${ew}x${eh}`);
    if (buf.includes('iCCP') || buf.includes('gAMA')) warnings.push(`${s.id}: el PNG trae perfil de color; exportá sin perfil (sRGB) para que los colores no cambien`);
    if ((s.alpha ?? 'binary') === 'binary') {
      let partial = 0;
      for (let i = 3; i < png.data.length; i += 4) if (png.data[i] > 0 && png.data[i] < 255) partial++;
      if (partial) warnings.push(`${s.id}: ${partial} pixeles semitransparentes; en este recurso el alfa es duro (se redondea al 50 %)`);
    }
    if (s.alpha === 'opaque') {
      let holes = 0;
      for (let i = 3; i < png.data.length; i += 4) if (png.data[i] < 255) holes++;
      if (holes) warnings.push(`${s.id}: ${holes} pixeles transparentes en un recurso opaco (fondo)`);
    }
    let off = 0;
    const cols = new Set();
    for (let i = 0; i < png.data.length; i += 4) if (png.data[i + 3] >= 128) {
      const v = (png.data[i] << 16) | (png.data[i + 1] << 8) | png.data[i + 2];
      cols.add(v);
      if (!PAL.has(v)) off++;
    }
    s._colors = cols.size;
    s._offPalette = off;
  }
  // archivos que nadie usa
  const walk = (d) => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]));
  for (const f of walk(GFX_DIR)) {
    const rel = relative(GFX_DIR, f).split('\\').join('/');
    if (rel.endsWith('.png') && !referenced.has(rel)) warnings.push(`graficos: ${f} no esta en el manifiesto (no se usa)`);
  }
}

// ------------------------------------------------------------------ generacion
async function withBrowser(fn) {
  const server = await createServer({ logLevel: 'error', server: { port: 5199, strictPort: false, hmr: false } });
  await server.listen();
  const url = server.resolvedUrls.local[0];
  const browser = await chromium.launch();
  try {
    return await fn(browser, url);
  } finally {
    await browser.close();
    await server.close();
  }
}

async function generatePlaceholders(browser, url) {
  const page = await browser.newPage();
  await page.goto(`${url}?test&skip`);
  await page.waitForFunction(() => window.__kiddo);
  const items = await page.evaluate(() => window.__kiddo.placeholders());
  const byId = new Map(items.map((i) => [i.id, i]));
  for (const s of gfxManifest.assets) {
    const path = join(GFX_DIR, s.file);
    let png = null;
    if (byId.has(s.id)) png = Buffer.from(byId.get(s.id).dataURL.split(',')[1], 'base64');
    else if (s.placeholderFrom && existsSync(s.placeholderFrom)) png = reduceTo(s.placeholderFrom, s.size[0] * frameCount(s), s.size[1]);
    if (!png) { if (!existsSync(path)) warnings.push(`${s.id}: no hay archivo ni provisorio (lo tiene que hacer la diseñadora)`); continue; }
    if (existsSync(path) && !isPlaceholderPng(path)) { log.push(`= ${s.file} (${readFileSync(path).includes('kiddo:ia-borrador') ? 'borrador IA' : 'diseño'}, no se toca)`); continue; }
    const marked = withMark(png);
    if (existsSync(path) && readFileSync(path).equals(marked)) continue;
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, marked);
    log.push(`+ ${s.file} (provisorio)`);
  }
  await page.close();
}

async function captureContext(browser, url) {
  const dir = join(PROD, 'previews/contexto');
  mkdirSync(dir, { recursive: true });
  const ctx = await browser.newContext({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  const games = [...new Set(gfxManifest.assets.map((s) => s.game))].filter((g) => g !== 'shell' && g !== 'shared');
  for (const g of games) {
    await page.goto(`${url}?test&seed=3&skip&game=${g}`);
    await page.waitForFunction(() => window.__kiddo);
    await page.evaluate(() => { const a = window.__kiddo; for (let i = 0; i < 3000; i++) { const s = a.state(); if (s.state === 'play' && s.t > 900) break; a.step(1); } });
    await page.screenshot({ path: join(dir, `${g}.png`) });
  }
  // shell: titulo, menu, intermedio
  await page.goto(`${url}?test&seed=3`);
  await page.waitForFunction(() => window.__kiddo);
  const tapStage = () => page.evaluate(() => { const a = window.__kiddo; a.press(80, 100); a.step(1); a.release(80, 100); a.step(2); });
  await tapStage();
  await page.evaluate(() => { const a = window.__kiddo; for (let i = 0; i < 600 && a.state().state !== 'title'; i++) a.step(1); a.step(30); });
  await page.screenshot({ path: join(dir, 'shell-titulo.png') });
  await tapStage();
  await page.screenshot({ path: join(dir, 'shell-menu.png') });
  await tapStage();
  await page.evaluate(() => window.__kiddo.step(20));
  await page.screenshot({ path: join(dir, 'shell-intermedio.png') });
  await ctx.close();
}

/** Guia a 4x: damero, grilla de cuadros, ancla (cruz roja), puntos (verde), 9-slice (azul). */
function makeGuide(s) {
  const path = join(GFX_DIR, s.file);
  const S = 4, [fw, fh] = s.size, n = frameCount(s);
  const W = fw * n * S, H = fh * S;
  const out = new PNG({ width: W, height: H });
  const src = existsSync(path) ? readPng(path) : null;
  const put = (x, y, r, g, b) => { if (x < 0 || y < 0 || x >= W || y >= H) return; const o = (y * W + x) * 4; out.data[o] = r; out.data[o + 1] = g; out.data[o + 2] = b; out.data[o + 3] = 255; };
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const chk = ((x >> 3) + (y >> 3)) & 1 ? 235 : 205;
      let r = chk, g = chk, b = chk;
      if (src && src.width === fw * n && src.height === fh) {
        const i = ((y / S | 0) * src.width + (x / S | 0)) * 4, a = src.data[i + 3] / 255;
        r = src.data[i] * a + r * (1 - a); g = src.data[i + 1] * a + g * (1 - a); b = src.data[i + 2] * a + b * (1 - a);
      }
      put(x, y, r, g, b);
    }
  for (let f = 0; f <= n; f++) for (let y = 0; y < H; y++) { put(f * fw * S, y, 0, 0, 0); put(f * fw * S - 1, y, 0, 0, 0); }
  for (let x = 0; x < W; x++) { put(x, 0, 0, 0, 0); put(x, H - 1, 0, 0, 0); }
  for (let f = 0; f < n; f++) {
    const [ax, ay] = anchorOf(s);
    const cx = (f * fw + ax) * S + S / 2, cy = ay * S + S / 2;
    for (let k = -8; k <= 8; k++) { put(cx + k, cy, 230, 0, 0); put(cx, cy + k, 230, 0, 0); }
    for (const [px, py] of Object.values(s.points ?? {})) {
      const x = (f * fw + px) * S + S / 2, y = py * S + S / 2;
      for (let k = -4; k <= 4; k++) { put(x + k, y + k, 0, 170, 0); put(x + k, y - k, 0, 170, 0); }
    }
    if (s.nineSlice) {
      const [t, r, b, l] = s.nineSlice;
      for (let y = 0; y < H; y++) { put((f * fw + l) * S, y, 0, 90, 220); put((f * fw + fw - r) * S, y, 0, 90, 220); }
      for (let x = f * fw * S; x < (f + 1) * fw * S; x++) { put(x, t * S, 0, 90, 220); put(x, (fh - b) * S, 0, 90, 220); }
    }
  }
  const gp = join(PROD, 'guides', s.file.replace(/\.png$/, '.guia.png'));
  mkdirSync(dirname(gp), { recursive: true });
  writeFileSync(gp, PNG.sync.write(out));
}

function makeTemplates() {
  for (const s of gfxManifest.assets) {
    const path = join(GFX_DIR, s.file);
    if (!existsSync(path)) continue;
    const tp = join(PROD, 'templates', s.file);
    mkdirSync(dirname(tp), { recursive: true });
    copyFileSync(path, tp);
    makeGuide(s);
  }
}

function esc(t) { return String(t ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;'); }

function makeCatalog() {
  const dir = join(PROD, 'asset-catalog');
  mkdirSync(dir, { recursive: true });
  const groups = new Map();
  for (const s of gfxManifest.assets) { if (!groups.has(s.game)) groups.set(s.game, []); groups.get(s.game).push(s); }
  const stat = (s) => {
    const path = join(GFX_DIR, s.file);
    if (!existsSync(path)) return ['falta', 'pendiente de diseño'];
    if (isPlaceholderPng(path)) return ['prov', s.status === 'pendiente' ? 'provisional · pendiente de diseño' : 'provisional'];
    if (readFileSync(path).includes('kiddo:ia-borrador')) return ['prov', 'borrador IA · retocar en Photoshop (original en alta: production/graphics/ia/)'];
    return ['ok', s.status === 'aprobado' ? 'aprobado' : 'integrado'];
  };
  const rows = (list) => list.map((s) => {
    const [cls, label] = stat(s);
    const n = frameCount(s);
    const alpha = s.alpha ?? 'binary';
    const rules = `PNG RGBA, sin perfil de color · ${s.size[0] * n}x${s.size[1]} px exactos` + (n > 1 ? ` · ${n} cuadros de ${s.size[0]}x${s.size[1]} en tira horizontal, sin margen` : '') +
      (alpha === 'binary' ? ' · alfa duro (cada pixel 100 % opaco o 100 % transparente)' : alpha === 'soft' ? ' · alfa suave permitido (vidrio, humo, liquido)' : ' · totalmente opaco');
    return `<tr id="${esc(s.id)}">
<td class="pv"><img src="../../../assets/graphics/${esc(s.file)}" style="width:${Math.min(4 * s.size[0] * n, 520)}px"><br><a href="../guides/${esc(s.file.replace(/\.png$/, '.guia.png'))}">guía 4x</a> · <a href="../templates/${esc(s.file)}">plantilla</a></td>
<td><b>${esc(s.id)}</b><br><code>assets/graphics/${esc(s.file)}</code><br><span class="st ${cls}">${label}</span></td>
<td>${esc(s.role)}${s.notes ? `<br><i>${esc(s.notes)}</i>` : ''}</td>
<td>cuadro ${s.size[0]}x${s.size[1]}<br>${n > 1 ? `${n} cuadros: ${esc((s.frameNames ?? []).join(', ')) || '—'}` : '1 cuadro'}<br>pivote ${anchorOf(s).join(',')}${s.points ? `<br>puntos: ${esc(Object.entries(s.points).map(([k, v]) => `${k} ${v.join(',')}`).join(' · '))}` : ''}${s.nineSlice ? `<br>9-slice ${s.nineSlice.join('/')}` : ''}</td>
<td>${esc(rules)}${s._offPalette ? `<br><span class="warn">${s._offPalette} px fuera de la paleta de referencia (aviso)</span>` : ''}</td></tr>`;
  }).join('\n');
  const ctxImg = (g) => existsSync(join(PROD, 'previews/contexto', `${g}.png`)) ? `<img class="ctx" src="../previews/contexto/${g}.png">` : '';
  const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Catálogo de gráficos · KIDDO ARCADE</title>
<style>body{font:14px/1.45 system-ui,sans-serif;margin:0;background:#F2EFE4;color:#101D35}header{background:#101D35;color:#F2EFE4;padding:18px 24px}h1{margin:0;font-size:22px}
main{padding:16px 24px}h2{margin:28px 0 8px;border-bottom:3px solid #FF7A0D;padding-bottom:4px}table{border-collapse:collapse;width:100%;background:#fff}td{border-bottom:1px solid #ddd;padding:8px;vertical-align:top}
.pv{background:repeating-conic-gradient(#ddd 0 25%,#fff 0 50%) 0 0/16px 16px;min-width:140px}.pv img{image-rendering:pixelated;display:block;margin-bottom:4px}
.st{display:inline-block;margin-top:4px;padding:1px 8px;border-radius:10px;font-size:12px;font-weight:600}.st.ok{background:#81D759}.st.prov{background:#FFCD53}.st.falta{background:#F15A43;color:#fff}
.warn{color:#b45309}.ctx{float:right;width:180px;margin:0 0 8px 12px;border:2px solid #101D35;border-radius:6px}code{font-size:12px}</style></head><body>
<header><h1>Catálogo de gráficos — KIDDO ARCADE</h1><p>Generado por <code>npm run assets</code>. Para reemplazar un gráfico: exportá un PNG con el mismo nombre y las mismas medidas en la carpeta indicada. El juego se actualiza solo.</p></header><main>
${[...groups].map(([g, list]) => `<h2>${esc(g)}</h2>${ctxImg(g)}<table>${rows(list)}</table>`).join('\n')}
</main></body></html>`;
  writeFileSync(join(dir, 'index.html'), html);
}

// ------------------------------------------------------------------ audio
function wavInfo(buf) {
  if (buf.toString('latin1', 0, 4) !== 'RIFF' || buf.toString('latin1', 8, 12) !== 'WAVE') return null;
  let o = 12, fmt = null, dataSize = 0;
  while (o + 8 <= buf.length) {
    const id = buf.toString('latin1', o, o + 4), size = buf.readUInt32LE(o + 4);
    if (id === 'fmt ') fmt = { format: buf.readUInt16LE(o + 8), channels: buf.readUInt16LE(o + 10), rate: buf.readUInt32LE(o + 12), byteRate: buf.readUInt32LE(o + 16), bits: buf.readUInt16LE(o + 22) };
    if (id === 'data') dataSize = size;
    o += 8 + size + (size & 1);
  }
  if (!fmt) return null;
  return { ...fmt, duration: dataSize / fmt.byteRate };
}

async function generateSoundPlaceholders(browser, url) {
  const page = await browser.newPage();
  await page.goto(`${url}?test&skip`);
  await page.waitForFunction(() => window.__kiddo);
  const items = await page.evaluate(() => window.__kiddo.soundPlaceholders());
  for (const it of items) {
    const path = join(AUD_DIR, it.file);
    if (existsSync(path) && !isPlaceholderWav(path)) { log.push(`= audio/${it.file} (sonido final, no se toca)`); continue; }
    const buf = Buffer.from(it.b64, 'base64');
    // el render de audio no es identico byte a byte entre corridas: se compara la firma de la especificacion
    if (existsSync(path) && readFileSync(path).subarray(0, 512).includes(it.key + '\0')) continue;
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, buf);
    log.push(`+ audio/${it.file} (provisorio)`);
  }
  await page.close();
}

function checkAudio() {
  const seen = new Set(), referenced = new Set();
  for (const e of audManifest.events) {
    if (seen.has(e.id)) errors.push(`${e.id}: id de sonido repetido`);
    seen.add(e.id);
    referenced.add(e.file);
    for (const f of Object.values(e.tiers ?? {})) referenced.add(f);
    const path = join(AUD_DIR, e.file);
    if (!existsSync(path)) { errors.push(`${e.id}: falta ${path}`); continue; }
    const info = wavInfo(readFileSync(path));
    if (!info) { errors.push(`${e.id}: ${path} no es un WAV válido`); continue; }
    if (info.format !== 1 || info.bits !== 16) warnings.push(`${e.id}: exportá WAV PCM de 16 bits (llegó formato ${info.format}, ${info.bits} bits)`);
    if (info.rate !== 44100 && info.rate !== 48000) warnings.push(`${e.id}: frecuencia ${info.rate} Hz; usá 44100 o 48000`);
    e._duration = info.duration;
    if (e.category === 'music' && e.bpm && e.beats) {
      const expect = (e.beats * 60) / e.bpm;
      if (Math.abs(info.duration - expect) > 0.01) warnings.push(`${e.id}: el loop dura ${info.duration.toFixed(3)} s; para ${e.beats} beats a ${e.bpm} BPM tiene que durar ${expect.toFixed(3)} s exactos`);
    }
  }
  const walk = (d) => (existsSync(d) ? readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)])) : []);
  for (const f of walk(AUD_DIR)) {
    const rel = relative(AUD_DIR, f).split('\\').join('/');
    if (rel.endsWith('.wav') && !referenced.has(rel)) warnings.push(`sonido: ${f} no está en el manifiesto (no se usa)`);
  }
}

function makeAudioCatalog() {
  const dir = join(AUD_PROD, 'audio-catalog');
  mkdirSync(dir, { recursive: true });
  const groups = new Map();
  for (const e of audManifest.events) { if (!groups.has(e.game)) groups.set(e.game, []); groups.get(e.game).push(e); }
  const st = (e) => { const p = join(AUD_DIR, e.file); return !existsSync(p) ? ['falta', 'pendiente'] : isPlaceholderWav(p) ? ['prov', e.status === 'pendiente' ? 'provisorio · pendiente de diseño' : 'provisorio'] : ['ok', e.status === 'aprobado' ? 'aprobado' : 'integrado']; };
  const rows = (list) => list.map((e) => { const [c, l] = st(e); return `<tr><td><b>${esc(e.id)}</b><br><code>assets/audio/${esc(e.file)}</code><br><span class="st ${c}">${l}</span></td>
<td>${esc(e.when)}</td><td>${esc(e.category)}${e.loop ? ' · loop' : ''}<br>orientativo: ${esc(e.duration)}<br>actual: ${e._duration ? e._duration.toFixed(2) + ' s' : '—'}${e.bpm ? `<br>${e.bpm} BPM · ${e.beats} beats` : ''}${e.tiers ? `<br>versiones opcionales: ${esc(Object.values(e.tiers).join(', '))}` : ''}${e.volume !== undefined ? `<br>volumen ${e.volume}` : ''}${e.pitchVar ? `<br>variación de tono ±${e.pitchVar} st` : ''}</td>
<td><audio controls preload="none" src="../../../assets/audio/${esc(e.file)}"></audio></td></tr>`; }).join('\n');
  writeFileSync(join(dir, 'index.html'), `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Catálogo de sonidos · KIDDO ARCADE</title>
<style>body{font:14px/1.45 system-ui,sans-serif;margin:0;background:#F2EFE4;color:#101D35}header{background:#101D35;color:#F2EFE4;padding:18px 24px}h1{margin:0;font-size:22px}main{padding:16px 24px}
h2{margin:28px 0 8px;border-bottom:3px solid #50B0E0;padding-bottom:4px}table{border-collapse:collapse;width:100%;background:#fff}td{border-bottom:1px solid #ddd;padding:8px;vertical-align:top}
.st{display:inline-block;margin-top:4px;padding:1px 8px;border-radius:10px;font-size:12px;font-weight:600}.st.ok{background:#81D759}.st.prov{background:#FFCD53}.st.falta{background:#F15A43;color:#fff}code{font-size:12px}</style></head><body>
<header><h1>Catálogo de sonidos — KIDDO ARCADE</h1><p>Generado por <code>npm run assets</code>. Para reemplazar un sonido: exportá un WAV PCM 16 bits con el mismo nombre en la carpeta indicada. El juego lo recarga solo.</p></header><main>
${[...groups].map(([g, list]) => `<h2>${esc(g)}</h2><table>${rows(list)}</table>`).join('\n')}</main></body></html>`);
}

// ------------------------------------------------------------------ muestras de color para Photoshop (.ase)
function makeSwatches() {
  const blocks = [];
  const seen = new Set();
  for (const bank of palette.banks)
    for (const [i, c] of bank.colors.entries()) {
      if (i === 0 && bank.name !== 'kiddo') continue; // 0 = transparente
      const key = c.hex.toUpperCase();
      if (seen.has(key)) continue;
      seen.add(key);
      const name = `${bank.name} · ${c.name ?? key}`;
      const nameBuf = Buffer.from(name + '\0', 'utf16le').swap16();
      const body = Buffer.alloc(2 + nameBuf.length + 4 + 12 + 2);
      let o = 0;
      body.writeUInt16BE(name.length + 1, o); o += 2;
      nameBuf.copy(body, o); o += nameBuf.length;
      body.write('RGB ', o, 'latin1'); o += 4;
      const n = parseInt(key.slice(1), 16);
      body.writeFloatBE(((n >> 16) & 255) / 255, o); body.writeFloatBE(((n >> 8) & 255) / 255, o + 4); body.writeFloatBE((n & 255) / 255, o + 8); o += 12;
      body.writeUInt16BE(2, o); // normal
      const head = Buffer.alloc(6); head.writeUInt16BE(1, 0); head.writeUInt32BE(body.length, 2);
      blocks.push(head, body);
    }
  const hdr = Buffer.alloc(12); hdr.write('ASEF', 0, 'latin1'); hdr.writeUInt16BE(1, 4); hdr.writeUInt16BE(0, 6); hdr.writeUInt32BE(blocks.length / 2, 8);
  writeFileSync(join(PROD, 'kiddo-paleta.ase'), Buffer.concat([hdr, ...blocks]));
}

// ------------------------------------------------------------------ main
if (!CHECK) {
  await withBrowser(async (browser, url) => {
    await generatePlaceholders(browser, url);
    await generateSoundPlaceholders(browser, url);
    await captureContext(browser, url);
  });
}
checkGraphics();
checkAudio();
if (!CHECK) { makeTemplates(); makeCatalog(); makeAudioCatalog(); makeSwatches(); }
for (const l of log) console.log(l);
for (const w of warnings) console.log(`AVISO  ${w}`);
for (const e of errors) console.log(`ERROR  ${e}`);
console.log(`\nGráficos: ${gfxManifest.assets.length} · Sonidos: ${audManifest.events.length} · ${errors.length} errores · ${warnings.length} avisos`);
if (!CHECK) console.log(`Catálogos: ${PROD}/asset-catalog/index.html · ${AUD_PROD}/audio-catalog/index.html`);
process.exit(errors.length ? 1 : 0);
