// Video de gameplay cuadro a cuadro desde el framebuffer NATIVO (sin reescalado del
// navegador), a 30 fps, escalado x4 con vecino mas cercano. Sin audio.
// Bot de demo: en Vuelta Justa toca en el centro de la ventana; en el resto no toca
// (pierde por tiempo), para mostrar el ciclo completo hasta el game over.
// Uso: node tools/capture-video.mjs <salida.mp4> [seed] [segundos]
import { chromium } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
const [out = 'docs/changelog/video/gameplay.mp4', seed = '21', secs = '45'] = process.argv.slice(2);
const TMP = 'assets/out/video-frames';
rmSync(TMP, { recursive: true, force: true });
mkdirSync(TMP, { recursive: true });
const b = await chromium.launch();
const page = await (await b.newContext({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 3 })).newPage();
await page.goto(`http://localhost:5173/?test&seed=${seed}`);
await page.waitForFunction(() => window.__kiddo);
const total = Number(secs) * 30;
for (let f = 0; f < total; f++) {
  const png = await page.evaluate((f) => {
    const a = window.__kiddo, s = a.state();
    const tap = () => { a.press(80, 100); a.step(1); a.release(80, 100); };
    if (s.state === 'power' && f === 15) tap();
    else if (s.state === 'title' && s.stateT > 1500) tap();
    else if (s.state === 'menu' && s.stateT > 900) tap();
    else if (s.state === 'over' && s.stateT > 2500) return null;
    else if (s.state === 'play' && s.game === 'vuelta-justa' && !s.result && s.t >= s.debug.windowCenter) a.press(80, 130);
    a.step(2);
    return a.native();
  }, f);
  if (!png) break;
  writeFileSync(`${TMP}/${String(f).padStart(5, '0')}.png`, Buffer.from(png.split(',')[1], 'base64'));
}
await b.close();
mkdirSync(out.replace(/\/[^/]+$/, ''), { recursive: true });
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', '30', '-i', `${TMP}/%05d.png`, '-vf', 'scale=iw*4:ih*4:flags=neighbor,pad=ceil(iw/2)*2:ceil(ih/2)*2', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '14', out]);
console.log('ok', out);
