// Tiempo de CPU por cuadro en Chromium con la CPU limitada x4 (aprox. gama media).
// Uso: node tools/perf.mjs   (dev server en :5173)
import { chromium } from '@playwright/test';
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, hasTouch: true });
const page = await ctx.newPage();
const cdp = await ctx.newCDPSession(page);
await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
const sample = async (label) => {
  const xs = [];
  for (let i = 0; i < 60; i++) { await page.waitForTimeout(33); xs.push(await page.evaluate(() => window.__kiddo.frameMs())); }
  xs.sort((a, b) => a - b);
  console.log(`${label.padEnd(26)} mediana ${xs[30].toFixed(1)} ms · p95 ${xs[57].toFixed(1)} ms (presupuesto 16,7 ms)`);
};
for (const [label, url, prep] of [
  ['titulo (rayos)', '/?seed=1', 'title'],
  ['juego: vuelta-justa', '/?seed=1&skip&game=vuelta-justa', 'play'],
  ['juego: dale-sabor', '/?seed=1&skip&game=dale-sabor', 'play'],
  ['intermedio', '/?seed=1&skip&game=sale-esa', 'hub'],
]) {
  await page.goto(`http://localhost:5173${url}`);
  await page.waitForFunction(() => window.__kiddo);
  if (prep === 'title') { await page.locator('#screen').tap(); await page.waitForFunction(() => window.__kiddo.state().state === 'title', null, { timeout: 20000 }); }
  else await page.waitForFunction((st) => window.__kiddo.state().state === st, prep, { timeout: 20000 });
  await sample(label);
}
await b.close();
