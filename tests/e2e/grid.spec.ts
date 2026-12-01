// Prueba del supuesto tecnico: cada pixel logico ocupa un bloque s x s de UN
// solo color en pantalla, para DPR enteros y fraccionales.
import { expect, test } from '@playwright/test';
import { PNG } from 'pngjs';

const DPRS = [1, 1.5, 2, 2.625, 2.75, 3];

for (const dpr of DPRS) {
  test(`grilla perfecta con DPR ${dpr}`, async ({ browser }, info) => {
    test.skip(info.project.name !== 'android-chromium', 'emulacion de DPR fraccional solo en Chromium');
    const ctx = await browser.newContext({ viewport: { width: 393, height: 851 }, deviceScaleFactor: dpr, hasTouch: true });
    const page = await ctx.newPage();
    await page.goto('/?test&seed=3&game=vuelta-justa&skip');
    await page.waitForFunction(() => (window as any).__kiddo);
    await page.evaluate(() => (window as any).__kiddo.step(400));
    const l = await page.evaluate(() => (window as any).__kiddo.layout());
    const png = PNG.sync.read(await page.screenshot({ scale: 'device' }));
    expect(png.width).toBe(l.devW);
    let bad = 0, blocks = 0;
    for (let fy = 1; fy < l.fbH - 1; fy++) {
      for (let fx = 1; fx < l.fbW - 1; fx++) {
        const x0 = l.ox + fx * l.s, y0 = l.oy + fy * l.s;
        if (x0 < 0 || y0 < 0 || x0 + l.s > png.width || y0 + l.s > png.height) continue;
        const i0 = (y0 * png.width + x0) * 4;
        blocks++;
        outer: for (let j = 0; j < l.s; j++)
          for (let i = 0; i < l.s; i++) {
            const p = ((y0 + j) * png.width + x0 + i) * 4;
            if (png.data[p] !== png.data[i0] || png.data[p + 1] !== png.data[i0 + 1] || png.data[p + 2] !== png.data[i0 + 2]) { bad++; break outer; }
          }
      }
    }
    await ctx.close();
    expect(blocks).toBeGreaterThan(30000);
    expect(bad, `${bad} bloques con mas de un color (s=${l.s})`).toBe(0);
  });
}
