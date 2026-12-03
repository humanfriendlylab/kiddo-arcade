import { expect, test, type Page } from '@playwright/test';
import fs from 'node:fs';
import { k, type KState } from '../helpers';

type D = { level: number; holding: boolean; bandMin: number; bandMax: number; outcome: string | null; bonus01: number; foam: number; pourLoop: boolean };
const d = (s: KState) => s.debug as unknown as D;
const open = (page: Page, seed: number, speed: number) => k.open(page, `seed=${seed}&game=hasta-ahi&skip&speed=${speed}`);
const startPlay = (page: Page) => k.until(page, (s) => s.state === 'play');

/** Aprieta y mantiene hasta que el nivel cumpla la condicion; despues suelta. */
async function fillTo(page: Page, cond: (x: D) => boolean) {
  await k.press(page, 80, 160);
  await k.step(page, 1);
  await k.until(page, (s) => cond(s.debug as unknown as D) || s.result !== null);
  await k.release(page, 80, 160);
  await k.step(page, 1);
  return k.state(page);
}

for (const speed of [0, 2]) {
  test.describe(`hasta-ahi vel ${speed}`, () => {
    test('soltar dentro de la banda gana con bonus', async ({ page }) => {
      await open(page, 21, speed);
      await startPlay(page);
      const s = await fillTo(page, (x) => x.level >= 84);
      expect(s.result).toBe('win');
      expect(d(s).outcome).toBe('ok');
      expect(d(s).level).toBeGreaterThanOrEqual(d(s).bandMin);
      expect(d(s).level).toBeLessThanOrEqual(d(s).bandMax);
      expect(d(s).bonus01).toBeGreaterThan(0.5);
      const r = await k.until(page, (s) => s.state === 'result');
      expect(r.score).toBeGreaterThanOrEqual(125);
      expect(r.lives).toBe(3);
    });

    test('soltar antes de la banda pierde (quedo corto)', async ({ page }) => {
      await open(page, 22, speed);
      await startPlay(page);
      const s = await fillTo(page, (x) => x.level >= 50);
      expect(s.result).toBe('lose');
      expect(d(s).outcome).toBe('short');
      expect((await k.until(page, (s) => s.state === 'result')).lives).toBe(2);
    });

    test('soltar pasada la banda pierde (te pasaste)', async ({ page }) => {
      await open(page, 23, speed);
      await startPlay(page);
      const s = await fillTo(page, (x) => x.level >= x.bandMax + 3);
      expect(s.result).toBe('lose');
      expect(d(s).outcome).toBe('over');
      expect(d(s).level).toBeLessThan(100);
    });

    test('mantener hasta el 100 % rebalsa y pierde al instante', async ({ page }) => {
      await open(page, 24, speed);
      const p = await startPlay(page);
      await k.press(page, 80, 160);
      const s = await k.until(page, (s) => s.result !== null);
      expect(s.result).toBe('lose');
      expect(d(s).outcome).toBe('spill');
      expect(d(s).level).toBe(100);
      expect(s.t).toBeLessThan(p.totalMs); // antes del timeout
    });

    test('timeout sin tocar pierde', async ({ page }) => {
      await open(page, 25, speed);
      const s = await k.until(page, (s) => s.state === 'play' && s.result !== null);
      expect(s.result).toBe('lose');
      expect(d(s).outcome).toBe('timeout');
      expect(s.t).toBeGreaterThanOrEqual(s.totalMs);
    });

    test('timeout llenando (sin soltar) pierde', async ({ page }) => {
      await open(page, 26, speed);
      const p = await startPlay(page);
      const mpb = p.totalMs / 8;
      await k.until(page, (s) => s.t >= s.totalMs - 1.5 * mpb);
      await k.press(page, 80, 160);
      const s = await k.until(page, (s) => s.result !== null);
      expect(d(s).outcome).toBe('timeout');
      expect(d(s).level).toBeLessThan(d(s).bandMin);
    });
  });
}

test('framebuffer solo con bancos 0-2 mientras se llena', async ({ page }) => {
  await open(page, 27, 0);
  await startPlay(page);
  await k.press(page, 80, 160);
  await k.until(page, (s) => (s.debug as unknown as D).level > 60);
  expect(await page.evaluate(() => (window as any).__kiddo.fbOpaque())).toBe(true);
});

test('el chorro suena solo mientras se mantiene; la espuma crece al servir y baja al soltar', async ({ page }) => {
  await open(page, 29, 0);
  await startPlay(page);
  expect(d(await k.state(page)).pourLoop).toBe(false);
  await k.press(page, 80, 160);
  await k.step(page, 1);
  let s = await k.state(page);
  expect(d(s).pourLoop).toBe(true);
  const f0 = d(s).foam;
  await k.step(page, 20);
  s = await k.state(page);
  expect(d(s).foam).toBeGreaterThan(f0);
  s = await fillTo(page, (x) => x.level >= 85);
  expect(s.result).toBe('win');
  expect(d(s).pourLoop).toBe(false);
  const top = d(s).foam;
  await k.step(page, 50);
  expect(d(await k.state(page)).foam).toBeLessThan(top);
});

test('rebalsar corta el chorro', async ({ page }) => {
  await open(page, 30, 2);
  await startPlay(page);
  await k.press(page, 80, 160);
  const s = await k.until(page, (s) => s.result !== null);
  expect(d(s).outcome).toBe('spill');
  expect(d(s).pourLoop).toBe(false);
});

test('toques rapidos: el primer soltar decide (corto) y lo demas se ignora', async ({ page }) => {
  await open(page, 31, 1);
  await startPlay(page);
  await page.evaluate(() => {
    const a = (window as any).__kiddo;
    for (let i = 0; i < 12; i++) { a.press(80, 160); a.step(1); a.release(80, 160); a.step(4); }
  });
  const s = await k.state(page);
  expect(s.result).toBe('lose');
  expect(d(s).outcome).toBe('short');
  expect(d(s).pourLoop).toBe(false);
  expect(d(s).level).toBeLessThan(5);
});

test('capturas', async ({ page }, info) => {
  test.skip(!process.env.SHOTS || info.project.name !== 'android-chromium', 'solo con SHOTS=1');
  fs.mkdirSync('out/greybox', { recursive: true });
  await open(page, 28, 0);
  await k.until(page, (s) => s.state === 'play' && s.t > 600);
  await page.screenshot({ path: 'out/greybox/hasta-ahi.png' });
  await k.press(page, 80, 160);
  await k.until(page, (s) => (s.debug as unknown as D).level > 40);
  await page.screenshot({ path: 'out/greybox/hasta-ahi-llenando.png' });
  await k.until(page, (s) => (s.debug as unknown as D).level > 83);
  await page.screenshot({ path: 'out/greybox/hasta-ahi-banda.png' });
  await k.release(page, 80, 160);
  await k.step(page, 30);
  await page.screenshot({ path: 'out/greybox/hasta-ahi-gana.png' });
  await open(page, 28, 0);
  await startPlay(page);
  await k.press(page, 80, 160);
  await k.until(page, (s) => s.result !== null);
  await k.step(page, 40);
  await page.screenshot({ path: 'out/greybox/hasta-ahi-rebalsa.png' });
});
