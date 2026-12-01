// Captura la prueba comparativa de resolucion (?res=...) en un telefono tipico
// (360x800 CSS @3 = 1080x2400 px) y arma imagen + video lado a lado con ffmpeg.
// Uso: node tools/capture-res.mjs   (requiere el dev server en :5173)
import { chromium } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync } from 'node:fs';

const RES = [144, 180, 216, 270];
const OUT = 'docs/research/resolucion';
const TMP = 'assets/out/res-frames';
rmSync(TMP, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
for (const res of RES) {
  mkdirSync(`${TMP}/${res}`, { recursive: true });
  const ctx = await browser.newContext({ viewport: { width: 360, height: 800 }, deviceScaleFactor: 3 });
  const page = await ctx.newPage();
  await page.goto(`http://localhost:5173/?test&res=${res}`);
  await page.waitForFunction(() => window.__kiddo);
  await page.evaluate(() => window.__kiddo.step(140)); // ~2,3 s: carne cruda avanzada
  for (let f = 0; f < 66; f++) {
    await page.screenshot({ path: `${TMP}/${res}/${String(f).padStart(3, '0')}.png`, scale: 'device' });
    await page.evaluate(() => window.__kiddo.step(2)); // 30 fps
  }
  const l = await page.evaluate(() => window.__kiddo.layout());
  console.log(`res ${res}: escala x${l.s}, framebuffer ${l.fbW}x${l.fbH}`);
  await ctx.close();
}
await browser.close();
const ff = (args) => execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...args]);
const inputs = RES.flatMap((r) => ['-framerate', '30', '-i', `${TMP}/${r}/%03d.png`]);
ff([...inputs, '-filter_complex', `${RES.map((_, i) => `[${i}:v]`).join('')}hstack=inputs=${RES.length},scale=iw/2:ih/2:flags=neighbor`, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '16', `${OUT}/comparativa_movimiento.mp4`]);
const still = RES.flatMap((r) => ['-i', `${TMP}/${r}/045.png`]);
ff([...still, '-filter_complex', `hstack=inputs=${RES.length},scale=iw/2:ih/2:flags=neighbor`, `${OUT}/comparativa_estatica.png`]);
// Recorte al 100 % (sin reescalar) de la zona de la carne + consigna, para juzgar el pixel real
ff([...still, '-filter_complex', `${RES.map((_, i) => `[${i}:v]crop=1080:1100:0:500[c${i}]`).join(';')};${RES.map((_, i) => `[c${i}]`).join('')}hstack=inputs=${RES.length}`, `${OUT}/comparativa_recorte_100.png`]);
console.log('listo:', OUT);
