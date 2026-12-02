// Capturas de revision: pantallas del shell y los 10 microjuegos en plena accion.
// Uso: node tools/capture-review.mjs <carpeta>   (dev server en :5173)
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';
const out = process.argv[2] ?? 'assets/out/review';
mkdirSync(out, { recursive: true });
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 3, hasTouch: true });
const page = await ctx.newPage();
const K = (fn, a) => page.evaluate(fn, a);
const shot = (n) => page.screenshot({ path: `${out}/${n}.png`, scale: 'css' });
const step = (n) => K((n) => window.__kiddo.step(n), n);
const until = async (cond, max = 3000) => { for (let i = 0; i < max; i++) { if (await K(cond)) return; await step(1); } };

await page.goto('http://localhost:5173/?test&seed=5');
await page.waitForFunction(() => window.__kiddo);
await step(1); await shot('s01_power');
await K(() => window.__kiddo.press(80, 100)); await step(2); await K(() => window.__kiddo.release(80, 100));
await step(40); await shot('s02_boot_on');
await step(50); await shot('s03_boot_logo');
await until(() => window.__kiddo.state().state === 'loading'); await step(40); await shot('s04_loading');
await until(() => window.__kiddo.state().state === 'title'); await step(30); await shot('s05_title');
await K(() => window.__kiddo.press(80, 100)); await step(1); await K(() => window.__kiddo.release(80, 100)); await step(10); await shot('s06_menu');
await until(() => window.__kiddo.state().state === 'hub', 1);
for (const id of ['vuelta-justa', 'en-su-punto', 'corta-papas', 'dale-sabor', 'hasta-ahi', 'envuelta', 'al-palito', 'sale-esa', 'en-que-bolsa', 'fachero']) {
  await page.goto(`http://localhost:5173/?test&seed=3&skip&game=${id}`);
  await page.waitForFunction(() => window.__kiddo);
  await until(() => window.__kiddo.state().state === 'play' && window.__kiddo.state().t > 1100);
  await shot(`g_${id}`);
}
await page.goto('http://localhost:5173/?test&seed=3&skip&game=vuelta-justa');
await page.waitForFunction(() => window.__kiddo);
await step(10); await shot('s07_hub');
await until(() => { const s = window.__kiddo.state(); return s.state === 'hub' && s.stateT > 1500; }); await shot('s08_hub_consigna');
await b.close();
console.log('ok', out);
