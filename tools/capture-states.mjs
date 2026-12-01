// Capturas reales de cada estado del shell (390x844 @3, iPhone 14) para el changelog.
// Uso: node tools/capture-states.mjs <carpeta-salida>   (dev server en :5173)
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';

const out = process.argv[2] ?? 'docs/changelog/img';
mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, hasTouch: true });
const page = await ctx.newPage();
const K = (fn, arg) => page.evaluate(fn, arg);
const until = async (cond) => { for (let i = 0; i < 4000; i++) { if (await K(cond)) return; await K(() => window.__kiddo.step(1)); } throw new Error('timeout'); };
const shot = (name) => page.screenshot({ path: `${out}/${name}.png`, scale: 'css' });

await page.goto('http://localhost:5173/?test&seed=11&game=vuelta-justa');
await page.waitForFunction(() => window.__kiddo);
await K(() => window.__kiddo.step(1)); await shot('01_encendido');
await K(() => window.__kiddo.press(80, 100)); await K(() => window.__kiddo.step(30)); await shot('02_hub');
await until(() => window.__kiddo.state().state === 'play' && window.__kiddo.state().t > 500); await shot('03_consigna');
await until(() => { const s = window.__kiddo.state(); return s.t > s.debug.windowStart + 100; }); await shot('04_ventana_dorada');
await K(() => window.__kiddo.press(80, 150)); await K(() => window.__kiddo.step(9)); await shot('05_vuelta');
await until(() => window.__kiddo.state().state === 'result'); await K(() => window.__kiddo.step(20)); await shot('06_resultado_gana');
await until(() => window.__kiddo.state().state === 'play' && window.__kiddo.state().t > 900);
await K(() => window.__kiddo.press(80, 150)); await until(() => window.__kiddo.state().state === 'result'); await K(() => window.__kiddo.step(20)); await shot('07_resultado_cruda');
await until(() => window.__kiddo.state().state === 'play' && window.__kiddo.state().result !== null); await K(() => window.__kiddo.step(40)); await shot('08_quemada');
await until(() => window.__kiddo.state().state === 'play' && window.__kiddo.state().t > 1500);
await K(() => window.__kiddo.pause()); await K(() => window.__kiddo.step(1)); await shot('09_pausa');
await ctx.close(); await browser.close();
console.log('ok', out);
