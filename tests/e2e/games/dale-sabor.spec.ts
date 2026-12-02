import { expect, test, type Page } from '@playwright/test';
import fs from 'node:fs';
import { k } from '../helpers';

const G = 'game=dale-sabor&skip';
const L = 8, R = 152; // recorrido completo del salero
type D = { coverage: number[]; band: [number, number]; outcome: string | null; overZone: number; travel: number };
const dbg = (s: { debug: unknown }) => s.debug as D;

/**
 * Arrastre por una lista de x (un dedo, y fijo): apoya en xs[0] y se mueve de a
 * `px` por tick. Corta apenas hay resultado. Si release, suelta al final.
 */
const drag = (page: Page, xs: number[], px = 8, release = false) =>
  page.evaluate(([xs, px, release]) => {
    const a = (window as any).__kiddo, y = 150;
    a.press(xs[0], y);
    a.step(1);
    let x = xs[0];
    for (let i = 1; i < xs.length; i++) {
      while (x !== xs[i] && a.state().result === null) {
        x = xs[i] > x ? Math.min(xs[i], x + px) : Math.max(xs[i], x - px);
        a.move(x, y);
        a.step(1);
      }
    }
    if (release) { a.release(x, y); a.step(1); }
  }, [xs, px, release] as const);

for (const speed of [0, 2] as const) {
  test(`vel ${speed}: pasadas parejas llevan las 3 zonas a la banda y gana`, async ({ page }) => {
    await k.open(page, `seed=41&${G}&speed=${speed}`);
    await k.until(page, (s) => s.state === 'play');
    await drag(page, [L, R, L, R, L, R]);
    const s = await k.state(page);
    const d = dbg(s);
    expect(s.result).toBe('win');
    expect(d.outcome).toBe('done');
    for (const c of d.coverage) {
      expect(c).toBeGreaterThanOrEqual(d.band[0] - 1e-6);
      expect(c).toBeLessThanOrEqual(d.band[1]);
    }
    // Calibracion: el minimo llega entre 2 y 3 pasadas completas.
    expect(d.travel).toBeGreaterThan(1.9 * (R - L));
    expect(d.travel).toBeLessThanOrEqual(3 * (R - L));
    expect(s.t).toBeLessThan(s.totalMs);
  });

  test(`vel ${speed}: insistir sobre un cono lo satura y pierde al instante`, async ({ page }) => {
    await k.open(page, `seed=42&${G}&speed=${speed}`);
    await k.until(page, (s) => s.state === 'play');
    await drag(page, [10, 50, 10, 50, 10, 50, 10, 50, 10, 50, 10, 50]);
    const s = await k.state(page);
    const d = dbg(s);
    expect(s.result).toBe('lose');
    expect(d.outcome).toBe('over');
    expect(d.overZone).toBe(0);
    expect(d.coverage[0]).toBeGreaterThan(d.band[1]);
    expect(s.t).toBeLessThan(s.totalMs);
  });

  test(`vel ${speed}: una sola pasada no alcanza y pierde al timeout`, async ({ page }) => {
    await k.open(page, `seed=43&${G}&speed=${speed}`);
    await k.until(page, (s) => s.state === 'play');
    await drag(page, [L, R], 8, true);
    const s = await k.until(page, (s) => s.state === 'play' && s.result !== null);
    const d = dbg(s);
    expect(s.result).toBe('lose');
    expect(d.outcome).toBe('short');
    expect(s.t).toBeGreaterThanOrEqual(s.totalMs);
    for (const c of d.coverage) expect(c).toBeLessThan(d.band[0]);
  });
}

test('quieto no larga sal: apoyar y mantener (o saltar de lugar) no suma cobertura', async ({ page }) => {
  await k.open(page, `seed=44&${G}&speed=0`);
  await k.until(page, (s) => s.state === 'play');
  await k.press(page, 30, 150);
  await k.step(page, 30);
  await k.release(page, 30, 150);
  await k.step(page, 1);
  await k.press(page, 130, 150); // el salero salta bajo el dedo sin emitir
  await k.step(page, 10);
  const d = dbg(await k.state(page));
  expect(d.coverage).toEqual([0, 0, 0]);
  expect(d.travel).toBe(0);
});

test('captura greybox', async ({ page }, info) => {
  test.skip(info.project.name !== 'android-chromium');
  fs.mkdirSync('assets/out/greybox', { recursive: true });
  await k.open(page, `seed=45&${G}&speed=0`);
  await k.until(page, (s) => s.state === 'play');
  await k.step(page, 64);
  await drag(page, [L, R, 70], 6);
  await page.screenshot({ path: 'assets/out/greybox/dale-sabor.png' });
  const d: string = await page.evaluate(() => (window as any).__kiddo.native());
  fs.writeFileSync('assets/out/greybox/dale-sabor@1x.png', Buffer.from(d.split(',')[1], 'base64'));
  await drag(page, [70, L, R, L, R], 8);
  await k.step(page, 10);
  await page.screenshot({ path: 'assets/out/greybox/dale-sabor-win.png' });
  await k.open(page, `seed=45&${G}&speed=0`);
  await k.until(page, (s) => s.state === 'play');
  await drag(page, [10, 50, 10, 50, 10, 50, 10, 50, 10, 50, 10, 50]);
  await k.step(page, 10);
  await page.screenshot({ path: 'assets/out/greybox/dale-sabor-over.png' });
  await k.open(page, `seed=45&${G}&speed=0`);
  await k.until(page, (s) => s.state === 'play');
  await drag(page, [L, R], 8, true);
  await k.until(page, (s) => s.result !== null);
  await k.step(page, 10);
  await page.screenshot({ path: 'assets/out/greybox/dale-sabor-short.png' });
});
