import { expect, test, type Page } from '@playwright/test';
import fs from 'node:fs';
import { k } from '../helpers';

const G = 'game=en-su-punto&skip';

/** Avanza ticks hasta que ctx.t alcance ms (sin pasarse de a mas de un tick). */
const stepTo = (page: Page, ms: number) =>
  page.evaluate((ms) => { const a = (window as any).__kiddo; while (a.state().t < ms) a.step(1); }, ms);

/** Swipe completo en un tick: apoyar, arrastrar 24 px y soltar. */
async function swipe(page: Page, dx: number, dy: number) {
  await k.press(page, 80, 150);
  await page.evaluate(([dx, dy]) => (window as any).__kiddo.move(80 + dx, 150 + dy), [dx, dy]);
  await page.evaluate(([dx, dy]) => (window as any).__kiddo.release(80 + dx, 150 + dy), [dx, dy]);
  await k.step(page, 2);
}

for (const speed of [0, 2]) {
  test(`vel ${speed}: swipe arriba con las papas doradas gana`, async ({ page }) => {
    await k.open(page, `seed=21&${G}&speed=${speed}`);
    let s = await k.until(page, (s) => s.state === 'play');
    await stepTo(page, s.debug!.windowCenter);
    await swipe(page, 0, -24);
    s = await k.state(page);
    expect(s.result).toBe('win');
    expect(s.debug!.outcome).toBe('golden');
    s = await k.until(page, (s) => s.state === 'result');
    expect(s.score).toBeGreaterThanOrEqual(140);
  });

  test(`vel ${speed}: swipe arriba antes de la ventana = crudas`, async ({ page }) => {
    await k.open(page, `seed=22&${G}&speed=${speed}`);
    const s0 = await k.until(page, (s) => s.state === 'play');
    await stepTo(page, s0.debug!.windowStart - 120);
    await swipe(page, 0, -24);
    const s = await k.state(page);
    expect(s.result).toBe('lose');
    expect(s.debug!.outcome).toBe('raw');
  });

  test(`vel ${speed}: sin swipe se queman al pasar la ventana (antes del timeout)`, async ({ page }) => {
    await k.open(page, `seed=23&${G}&speed=${speed}`);
    const s = await k.until(page, (s) => s.state === 'play' && s.result !== null);
    expect(s.result).toBe('lose');
    expect(s.debug!.outcome).toBe('burnt');
    expect(s.t).toBeGreaterThan(s.debug!.windowEnd);
    expect(s.t).toBeLessThan(s.totalMs);
  });
}

test('swipe hacia otro lado se ignora; despues arriba en la ventana gana', async ({ page }) => {
  await k.open(page, `seed=24&${G}&speed=0`);
  const s0 = await k.until(page, (s) => s.state === 'play');
  await stepTo(page, s0.debug!.windowCenter - 200);
  await swipe(page, 24, 0);
  await swipe(page, 0, 24);
  let s = await k.state(page);
  expect(s.result).toBeNull();
  expect((s.debug as any).wrongSwipes).toBe(2);
  await swipe(page, 0, -24);
  s = await k.state(page);
  expect(s.result).toBe('win');
});

test('captura greybox', async ({ page }, info) => {
  test.skip(info.project.name !== 'android-chromium');
  fs.mkdirSync('assets/out/greybox', { recursive: true });
  await k.open(page, `seed=26&${G}&speed=0`);
  const s0 = await k.until(page, (s) => s.state === 'play');
  await stepTo(page, s0.debug!.windowStart - 300);
  await page.screenshot({ path: 'assets/out/greybox/en-su-punto-raw.png' });
  await stepTo(page, s0.debug!.windowCenter - 60);
  await page.screenshot({ path: 'assets/out/greybox/en-su-punto.png' });
  const d: string = await page.evaluate(() => (window as any).__kiddo.native());
  fs.writeFileSync('assets/out/greybox/en-su-punto@1x.png', Buffer.from(d.split(',')[1], 'base64'));
  await swipe(page, 0, -24);
  await k.step(page, 20);
  await page.screenshot({ path: 'assets/out/greybox/en-su-punto-win.png' });
  await k.open(page, `seed=26&${G}&speed=0`);
  await k.until(page, (s) => s.state === 'play' && s.result !== null);
  await k.step(page, 30);
  await page.screenshot({ path: 'assets/out/greybox/en-su-punto-burnt.png' });
});
