// GIFs (y MP4) verticales de gameplay para difusión, desde el framebuffer nativo.
// Requiere el juego corriendo (npm run dev) y ffmpeg. Uso:
//   node tools/gif-gameplay.mjs [todo | compilado | intro | <id-de-juego>...] [--escala=2]
// Salida: production/difusion/gameplay/ (fuera de git: pesan varios MB y se regeneran).
//
// Un bot juega cada microjuego "como una persona" (leyendo el estado de debug de cada
// juego) y gana; un círculo blanco marca dónde toca el dedo. 20 cuadros/s, escala
// entera con vecino más cercano, paleta propia por GIF sin tramado.
import { chromium } from '@playwright/test';
import { PNG } from 'pngjs';
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const GAMES = ['al-palito', 'sale-esa', 'fachero', 'envuelta', 'hasta-ahi', 'en-que-bolsa', 'en-su-punto', 'corta-papas', 'vuelta-justa', 'dale-sabor'];
const args = process.argv.slice(2);
const S = Number(args.find((a) => a.startsWith('--escala='))?.split('=')[1] ?? 2);
let jobs = args.filter((a) => !a.startsWith('--'));
if (!jobs.length || jobs.includes('todo')) jobs = ['intro', 'compilado', ...GAMES];
const OUT = 'production/difusion/gameplay';
mkdirSync(OUT, { recursive: true });
const TICKS_PER_FRAME = 3; // 60 Hz / 3 = 20 cuadros/s (5 cs por cuadro en el GIF)
const SEED = { 'al-palito': 41, 'sale-esa': 7, fachero: 3, envuelta: 31, 'hasta-ahi': 21, 'en-que-bolsa': 12, 'en-su-punto': 21, 'corta-papas': 31, 'vuelta-justa': 11, 'dale-sabor': 41 };

/** Bot que corre dentro de la página, un llamado por tick. Devuelve el dedo. */
function installBot() {
  let q = [], st = {}, prev = '', ptr = { x: 0, y: 0, down: false, up: 0 };
  const K = () => window.__kiddo;
  const P = (x, y) => q.push(['p', x, y]), M = (x, y) => q.push(['m', x, y]), R = () => q.push(['r']);
  const W = (n) => { for (let i = 0; i < n; i++) q.push(['w']); };
  const tap = (x, y, hold = 2) => { P(x, y); W(hold); R(); };
  const swipe = (x, y, dx, dy, n = 4) => { P(x, y); for (let i = 1; i <= n; i++) M(x + (dx * i) / n, y + (dy * i) / n); R(); };
  const release = () => { if (ptr.down) { K().release(ptr.x, ptr.y); ptr = { ...ptr, down: false, up: 6 }; } };
  function exec() {
    const op = q.shift();
    if (!op) return;
    const k = K();
    if (op[0] === 'p') { ptr = { x: op[1], y: op[2], down: true, up: 0 }; k.press(op[1], op[2]); }
    else if (op[0] === 'm') { ptr = { ...ptr, x: op[1], y: op[2] }; k.move(op[1], op[2]); }
    else if (op[0] === 'r') release();
  }
  function think(s) {
    const d = s.debug ?? {}, t = s.t;
    switch (s.game) {
      case 'vuelta-justa':
        if (!st.done && t >= d.windowCenter - 17) { tap(80, 150); st.done = 1; }
        break;
      case 'al-palito':
        if (t > 400 && d.ready && !d.flying && Math.abs(d.aim - d.bottleX) <= d.tol - 7) tap(80, 120);
        break;
      case 'corta-papas':
        if (t > 300 && d.completed < d.goal + 1) { tap(70, 150, 1); W(3); }
        break;
      case 'dale-sabor':
        if (!st.done && t > 300) {
          P(8, 150);
          let x = 8;
          for (const to of [152, 8, 152, 8, 152]) while (x !== to) { x = to > x ? Math.min(to, x + 8) : Math.max(to, x - 8); M(x, 150); }
          R();
          st.done = 1;
        }
        break;
      case 'en-que-bolsa':
        if (!st.done && d.closed && d.chosen == null) { const b = d.bags[d.answer]; W(8); tap(b.x, b.y, 3); st.done = 1; }
        break;
      case 'en-su-punto':
        if (!st.down && t > 350) { swipe(80, 170, 0, 24, 3); st.down = 1; }
        else if (st.down && !st.up && d.windowCenter != null && t >= d.windowCenter - 50) { swipe(80, 170, 0, -24, 3); st.up = 1; }
        break;
      case 'envuelta':
        if (!st.done && t > 300) {
          swipe(80, 190, 0, -30); W(6); swipe(140, 140, -30, 0); W(6); swipe(80, 90, 0, 30); W(6); swipe(20, 140, 30, 0);
          st.done = 1;
        }
        break;
      case 'fachero':
        if (!st.grab && t > 550) { P(d.glasses.x, d.glasses.y); st.grab = 1; }
        else if (st.grab && ptr.down) {
          const dx = d.target.x - d.glasses.x, dy = d.target.y - d.glasses.y, dist = Math.hypot(dx, dy);
          if (dist < 1.5) R();
          else { const k = Math.min(1, 2.5 / dist); M(ptr.x + dx * k, ptr.y + dy * k); }
        }
        break;
      case 'hasta-ahi':
        if (!st.p && t > 300) { P(80, 160); st.p = 1; }
        else if (st.p && ptr.down && d.level >= (d.bandMin + d.bandMax) / 2) R();
        break;
      case 'sale-esa':
        if (d.want) { const sl = d.slots.find((x) => x.burger === d.want); tap(sl.x, sl.y, 2); W(10); }
        break;
    }
  }
  window.__bot = {
    tick() {
      const s = K().state();
      const playing = s.state === 'play' && s.result === null;
      if (s.state === 'play' && prev !== 'play') { q = []; st = {}; }
      prev = s.state;
      if (!playing) { q = []; release(); }
      else { if (!q.length) think(s); exec(); }
      if (ptr.up > 0 && !ptr.down) ptr.up--;
      return { x: ptr.x, y: ptr.y, down: ptr.down, up: ptr.up };
    },
  };
}

/** Marca del dedo: aro blanco con borde tinta; al soltar, un aro que se abre y se apaga. */
function drawFinger(png, f, ox, oy) {
  if (!f.down && f.up <= 0) return;
  const cx = Math.round(f.x + ox), cy = Math.round(f.y + oy);
  const r = f.down ? 5 : 5 + (6 - f.up), a = f.down ? 0.75 : (f.up / 6) * 0.6;
  const put = (x, y, rgb, al) => {
    if (x < 0 || y < 0 || x >= png.width || y >= png.height) return;
    const o = (y * png.width + x) * 4;
    for (let i = 0; i < 3; i++) png.data[o + i] = Math.round(png.data[o + i] * (1 - al) + rgb[i] * al);
  };
  for (let y = -r - 1; y <= r + 1; y++)
    for (let x = -r - 1; x <= r + 1; x++) {
      const dd = Math.hypot(x, y);
      if (f.down && dd <= r - 1.5) put(cx + x, cy + y, [255, 255, 255], 0.35);
      if (Math.abs(dd - r) < 0.75) put(cx + x, cy + y, [255, 255, 255], a);
      else if (Math.abs(dd - (r + 1)) < 0.6) put(cx + x, cy + y, [16, 29, 53], a * 0.8);
    }
}

const browser = await chromium.launch();
async function record(name, query, { until, maxFrames = 2400, onFrame }) {
  const page = await (await browser.newContext({ viewport: { width: 180, height: 320 } })).newPage();
  await page.addInitScript(installBot);
  await page.goto(`http://localhost:5173/?test&${query}`);
  await page.waitForFunction(() => window.__kiddo);
  const tmp = join('out', 'gif-gameplay', name);
  rmSync(tmp, { recursive: true, force: true });
  mkdirSync(tmp, { recursive: true });
  const memo = {};
  let n = 0;
  for (let f = 0; f < maxFrames; f++) {
    const r = await page.evaluate(([tpf, f]) => {
      const a = window.__kiddo;
      let finger;
      for (let i = 0; i < tpf; i++) { finger = window.__bot.tick(); a.step(1); }
      return { finger, s: a.state(), png: a.native(), f };
    }, [TICKS_PER_FRAME, f]);
    if (onFrame) await onFrame(page, r.s, f, memo);
    if (r.s.state === 'result' && memo.lastRes !== r.s.game + n) { memo.lastRes = r.s.game + n; memo.res ??= []; if (memo.prevState !== 'result') memo.res.push(`${r.s.game}:${r.s.result}`); }
    memo.prevState = r.s.state;
    if (until(r.s, f, memo)) break;
    const png = PNG.sync.read(Buffer.from(r.png.split(',')[1], 'base64'));
    // pantalla de 180x320 centrada en el framebuffer; escenario corrido (10,40)
    const ox = Math.floor((png.width - 180) / 2) + 10, oy = Math.floor((png.height - 320) / 2) + 40;
    drawFinger(png, r.finger, ox, oy);
    writeFileSync(join(tmp, `${String(n++).padStart(5, '0')}.png`), PNG.sync.write(png));
  }
  await page.context().close();
  const gif = join(OUT, `${name}.gif`), mp4 = join(OUT, `${name}.mp4`);
  const fps = String(60 / TICKS_PER_FRAME);
  execFileSync('ffmpeg', ['-y', '-v', 'error', '-framerate', fps, '-i', join(tmp, '%05d.png'),
    '-vf', `scale=iw*${S}:ih*${S}:flags=neighbor,split[a][b];[a]palettegen=max_colors=255:stats_mode=full[p];[b][p]paletteuse=dither=none`,
    '-loop', '0', gif]);
  execFileSync('ffmpeg', ['-y', '-v', 'error', '-framerate', fps, '-i', join(tmp, '%05d.png'),
    '-vf', 'scale=iw*6:ih*6:flags=neighbor', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '16', mp4]);
  rmSync(tmp, { recursive: true, force: true });
  const mb = (p) => (statSync(p).size / 1e6).toFixed(1);
  console.log(`resultados: ${(memo.res ?? []).join(' ')}`);
  console.log(`${gif} (${n} cuadros, ${mb(gif)} MB) · ${mp4} (${mb(mp4)} MB)`);
}

const tapAt = (page, x, y) => page.evaluate(([x, y]) => { const a = window.__kiddo; a.press(x, y); a.step(1); a.release(x, y); }, [x, y]);

for (const job of jobs) {
  if (job === 'intro') {
    // encendido -> Kiddtendo -> Human Friendly presenta -> título -> menú
    await record('intro', 'seed=5', {
      onFrame: async (page, s, f, m) => {
        if (s.state === 'power' && f === 12) await tapAt(page, 80, 120);
        if (s.state === 'title' && s.stateT > 2200 && !m.t) { m.t = 1; await tapAt(page, 80, 100); }
      },
      until: (s) => s.state === 'menu' && s.stateT > 2500,
    });
  } else if (job === 'compilado') {
    // partida normal: el bot gana hasta que pasaron los 10 microjuegos (sube la velocidad)
    await record('compilado', 'seed=9&skip', {
      until: (s, f, m) => {
        m.seen ??= new Set();
        if (s.state === 'play') m.seen.add(s.game);
        if (m.seen.size === GAMES.length && s.state === 'result') m.end = true;
        return m.end && s.state === 'hub' && s.stateT > 600;
      },
    });
  } else if (GAMES.includes(job)) {
    // una ronda: intermedio -> microjuego -> resultado -> vuelta al intermedio
    await record(job, `seed=${SEED[job]}&game=${job}&skip&speed=0`, {
      until: (s, f, m) => { if (s.state === 'result') m.r = true; return m.r && s.state === 'hub' && s.stateT > 300; },
    });
  } else console.warn('no conozco', job);
}
await browser.close();
