import { expect, test, type Page } from '@playwright/test';
import { k, type KState } from '../helpers';

type D = { ringX: number; stickX: number; tol: number; falling: boolean; misses: number; outcome: string | null; bonus01: number };
const d = (s: KState) => s.debug as unknown as D;
const open = (page: Page, seed: number, speed: number) => k.open(page, `seed=${seed}&game=al-palito&skip&speed=${speed}`);
const startPlay = (page: Page) => k.until(page, (s) => s.state === 'play');
const dx = (s: KState) => Math.abs(d(s).ringX - d(s).stickX);

/** Espera a que el aro oscilante cumpla la condicion y lo suelta. */
async function dropWhen(page: Page, cond: (s: KState) => boolean) {
  await k.until(page, (s) => !d(s).falling && cond(s));
  await k.press(page, 80, 120);
  await k.step(page, 1);
  await k.release(page, 80, 120);
  await k.step(page, 1);
  return k.state(page);
}

for (const speed of [0, 2]) {
  test.describe(`al-palito vel ${speed}`, () => {
    test('soltar alineado con el palillo lo ensarta y gana al caer', async ({ page }) => {
      await open(page, 41, speed);
      await startPlay(page);
      // margen de 1,5 px: a vel. 2 el aro avanza hasta ~7 px por tick
      let s = await dropWhen(page, (s) => dx(s) <= d(s).tol - 1.5);
      expect(d(s).falling).toBe(true);
      expect(s.result).toBeNull(); // se resuelve al aterrizar
      s = await k.until(page, (s) => s.result !== null);
      expect(s.result).toBe('win');
      expect(d(s).outcome).toBe('win');
      expect(d(s).misses).toBe(0);
      const r = await k.until(page, (s) => s.state === 'result');
      expect(r.score).toBeGreaterThanOrEqual(100);
      expect(r.lives).toBe(3);
    });

    test('dos fallos pierde (el aro vuelve a oscilar despues del primero)', async ({ page }) => {
      await open(page, 42, speed);
      await startPlay(page);
      await dropWhen(page, (s) => dx(s) > d(s).tol + 6);
      let s = await k.until(page, (s) => d(s).misses === 1);
      expect(s.result).toBeNull();
      expect(d(s).falling).toBe(false);
      await dropWhen(page, (s) => dx(s) > d(s).tol + 6);
      s = await k.until(page, (s) => s.result !== null);
      expect(s.result).toBe('lose');
      expect(d(s).outcome).toBe('misses');
      expect(d(s).misses).toBe(2);
      expect(s.t).toBeLessThan(s.totalMs);
    });

    test('un fallo y despues acierto gana', async ({ page }) => {
      await open(page, 43, speed);
      await startPlay(page);
      await dropWhen(page, (s) => dx(s) > d(s).tol + 6);
      await k.until(page, (s) => d(s).misses === 1);
      await dropWhen(page, (s) => dx(s) <= d(s).tol - 1.5);
      const s = await k.until(page, (s) => s.result !== null);
      expect(s.result).toBe('win');
      expect(d(s).misses).toBe(1);
    });

    test('timeout sin soltar pierde', async ({ page }) => {
      await open(page, 44, speed);
      const s = await k.until(page, (s) => s.state === 'play' && s.result !== null);
      expect(s.result).toBe('lose');
      expect(d(s).outcome).toBe('timeout');
      expect(s.t).toBeGreaterThanOrEqual(s.totalMs);
    });
  });
}

test('framebuffer solo con bancos 0-2 con el aro cayendo', async ({ page }) => {
  await open(page, 45, 0);
  await startPlay(page);
  await dropWhen(page, () => true);
  await k.step(page, 4);
  const idx: number[] = await page.evaluate(() => (window as any).__kiddo.fbIndices());
  expect(Math.max(...idx)).toBeLessThan(48);
});

test('captura greybox', async ({ page }, info) => {
  test.skip(!process.env.SHOTS || info.project.name !== 'iphone-webkit', 'solo con SHOTS=1');
  await open(page, 46, 0);
  await startPlay(page);
  await dropWhen(page, (s) => s.t > s.totalMs / 8 + 50 && dx(s) > d(s).tol + 6);
  await k.until(page, (s) => d(s).misses === 1);
  await k.step(page, 12);
  await page.screenshot({ path: 'assets/out/greybox/al-palito.png' });
});
