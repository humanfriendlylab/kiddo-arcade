import { expect, test, type Page } from '@playwright/test';
import { k, type KState } from '../helpers';

type D = { step: number; active: string | null; expected: string | null; wrongs: number; outcome: string | null };
const d = (s: KState) => s.debug as unknown as D;
const open = (page: Page, seed: number, speed: number) => k.open(page, `seed=${seed}&game=envuelta&skip&speed=${speed}`);
const startPlay = (page: Page) => k.until(page, (s) => s.state === 'play');
const move = (page: Page, x: number, y: number) => page.evaluate(([x, y]) => (window as any).__kiddo.move(x, y), [x, y]);

/** Trazo rapido de (x,y) desplazandose (dx,dy) en 3 ticks. */
async function swipe(page: Page, x: number, y: number, dx: number, dy: number) {
  await k.press(page, x, y);
  await k.step(page, 1);
  await move(page, x + dx / 2, y + dy / 2);
  await k.step(page, 1);
  await move(page, x + dx, y + dy);
  await k.release(page, x + dx, y + dy);
  await k.step(page, 1);
  return k.state(page);
}
const RIGHT = (p: Page) => swipe(p, 20, 120, 34, 0);
const LEFT = (p: Page) => swipe(p, 140, 120, -34, 0);
const UP = (p: Page) => swipe(p, 80, 180, 0, -34);

for (const speed of [0, 2]) {
  test.describe(`envuelta vel ${speed}`, () => {
    test('cerrar las 3 solapas en orden gana', async ({ page }) => {
      await open(page, 31, speed);
      await startPlay(page);
      let s = await RIGHT(page);
      expect(d(s).step).toBe(1);
      expect(d(s).active).toBe('right');
      s = await LEFT(page);
      expect(d(s).step).toBe(2);
      expect(d(s).active).toBe('bottom');
      s = await UP(page);
      expect(s.result).toBe('win');
      expect(d(s).outcome).toBe('wrapped');
      const r = await k.until(page, (s) => s.state === 'result');
      expect(r.score).toBeGreaterThan(100);
      expect(r.lives).toBe(3);
    });

    test('un swipe equivocado no avanza ni pierde', async ({ page }) => {
      await open(page, 32, speed);
      await startPlay(page);
      let s = await LEFT(page);
      expect(d(s).step).toBe(0);
      expect(d(s).wrongs).toBe(1);
      expect(s.result).toBeNull();
      s = await UP(page);
      expect(d(s).step).toBe(0);
      s = await RIGHT(page);
      expect(d(s).step).toBe(1);
      s = await RIGHT(page); // repetir la direccion anterior tampoco
      expect(d(s).step).toBe(1);
      expect(d(s).wrongs).toBe(3);
      await LEFT(page);
      s = await UP(page);
      expect(s.result).toBe('win');
    });

    test('timeout con solapas abiertas pierde', async ({ page }) => {
      await open(page, 33, speed);
      await startPlay(page);
      await RIGHT(page);
      await LEFT(page);
      const s = await k.until(page, (s) => s.result !== null);
      expect(s.result).toBe('lose');
      expect(d(s).outcome).toBe('timeout');
      expect(d(s).step).toBe(2);
      expect(s.t).toBeGreaterThanOrEqual(s.totalMs);
      expect((await k.until(page, (s) => s.state === 'result')).lives).toBe(2);
    });
  });
}

test('framebuffer solo con bancos 0-2 durante el pliegue', async ({ page }) => {
  await open(page, 34, 0);
  await startPlay(page);
  await RIGHT(page);
  const idx: number[] = await page.evaluate(() => (window as any).__kiddo.fbIndices());
  expect(Math.max(...idx)).toBeLessThan(48);
});

test('captura greybox', async ({ page }, info) => {
  test.skip(!process.env.SHOTS || info.project.name !== 'iphone-webkit', 'solo con SHOTS=1');
  await open(page, 35, 0);
  await startPlay(page);
  await k.until(page, (s) => s.t > s.totalMs / 8 + 50);
  await RIGHT(page);
  await k.step(page, 20);
  await page.screenshot({ path: 'assets/out/greybox/envuelta.png' });
});
