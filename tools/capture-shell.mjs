// Capturas de revision de la base visual del shell (360x640 @2).
// Uso: node tools/capture-shell.mjs <carpeta>   (dev server en :5173)
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';
const out = process.argv[2] ?? 'out/shell';
mkdirSync(out, { recursive: true });
const b = await chromium.launch();
const page = await (await b.newContext({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 2, hasTouch: true })).newPage();
const K = (fn, a) => page.evaluate(fn, a);
const step = (n) => K((n) => window.__kiddo.step(n), n);
const shot = (n) => page.screenshot({ path: `${out}/${n}.png` });
const until = async (cond, max = 4000) => { for (let i = 0; i < max; i++) { if (await K(cond)) return; await step(1); } };
const tap = () => K(() => { const a = window.__kiddo; a.press(80, 100); a.step(1); a.release(80, 100); a.step(1); });

await page.goto('http://localhost:5173/?test&seed=4&game=vuelta-justa');
await page.waitForFunction(() => window.__kiddo);
await step(1); await shot('01_encendido');
await page.locator('#screen').tap(); await step(2);
await step(40); await shot('02_boot_cae');
await step(40); await shot('03_boot_arcoiris');
await step(28); await shot('04_boot_barrido');
await step(40); await shot('05_boot_blanco');
await page.waitForFunction(() => window.__kiddo.state().state !== 'boot' || true);
await until(() => window.__kiddo.state().state === 'title' || window.__kiddo.state().state === 'loading');
await shot('06_' + (await K(() => window.__kiddo.state().state)));
await until(() => window.__kiddo.state().state === 'title'); await step(40); await shot('07_titulo');
await tap(); await step(10); await shot('08_menu');
await tap(); await step(30); await shot('09_hub');
await until(() => window.__kiddo.state().state === 'hub' && window.__kiddo.state().stateT > 1400); await shot('10_hub_cartel');
await until(() => window.__kiddo.state().state === 'play' && window.__kiddo.state().t > 100); await shot('11_iris');
await until(() => window.__kiddo.state().t > 300); await shot('12_juego_cartel');
await until(() => window.__kiddo.state().t > 2300); await shot('13_juego_cuenta');
await until(() => window.__kiddo.state().state === 'result'); await step(10); await shot('14_resultado');
await K(() => window.__kiddo.pause()); await step(1); await shot('15_pausa');
await b.close();
console.log('ok', out);
