import { expect, test, type Page } from '@playwright/test';
import { k, type KState } from '../helpers';

type D = { level: number; holding: boolean; bandMin: number; bandMax: number; outcome: string | null; bonus01: number };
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
  const idx: number[] = await page.evaluate(() => (window as any).__kiddo.fbIndices());
  expect(Math.max(...idx)).toBeLessThan(48);
});

test('captura greybox', async ({ page }, info) => {
  test.skip(!process.env.SHOTS || info.project.name !== 'iphone-webkit', 'solo con SHOTS=1');
  await open(page, 28, 0);
  await startPlay(page);
  await k.press(page, 80, 160);
  await k.until(page, (s) => (s.debug as unknown as D).level > 82);
  await page.screenshot({ path: 'assets/out/greybox/hasta-ahi.png' });
});
