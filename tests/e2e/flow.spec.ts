import { expect, test } from '@playwright/test';
import { k } from './helpers';

const VJ = 'game=vuelta-justa&skip';

test('tap en la ventana dorada gana y suma 100-150', async ({ page }) => {
  await k.open(page, `seed=11&${VJ}&speed=0`);
  let s = await k.until(page, (s) => s.state === 'play');
  expect(s.totalMs).toBeCloseTo(6857, 0);
  const c = s.debug!.windowCenter;
  await page.evaluate((c) => { const a = (window as any).__kiddo; while (a.state().t < c) a.step(1); }, c);
  await k.press(page, 80, 150);
  await k.step(page, 2);
  s = await k.state(page);
  expect(s.result).toBe('win');
  expect(s.debug!.outcome).toBe('golden');
  s = await k.until(page, (s) => s.state === 'result');
  expect(s.score).toBeGreaterThanOrEqual(140);
  expect(s.lives).toBe(3);
});

test('tap temprano = cruda, pierde una vida', async ({ page }) => {
  await k.open(page, `seed=12&${VJ}`);
  await k.until(page, (s) => s.state === 'play' && s.t > 600);
  await k.press(page, 80, 150);
  await k.step(page, 2);
  const s = await k.state(page);
  expect(s.result).toBe('lose');
  expect(s.debug!.outcome).toBe('raw');
  expect((await k.until(page, (s) => s.state === 'result')).lives).toBe(2);
});

test('sin tap = quemada al pasar la ventana', async ({ page }) => {
  await k.open(page, `seed=13&${VJ}`);
  const s = await k.until(page, (s) => s.state === 'play' && s.result !== null);
  expect(s.result).toBe('lose');
  expect(s.debug!.outcome).toBe('burnt');
  expect(s.t).toBeGreaterThan(s.debug!.windowEnd);
});

test('3 derrotas = game over, reintento con 3 vidas', async ({ page }) => {
  await k.open(page, `seed=14&${VJ}&force=lose`);
  await k.until(page, (s) => s.state === 'over', 5000);
  await k.step(page, 60);
  await k.press(page, 80, 100);
  await k.step(page, 2);
  const s = await k.state(page);
  expect(s.state).toBe('hub');
  expect(s.lives).toBe(3);
  expect(s.score).toBe(0);
});

test('acelera cada 4 rondas: 140 -> 160 -> 192 BPM', async ({ page }) => {
  await k.open(page, `seed=15&${VJ}&force=win`);
  await k.until(page, (s) => s.state === 'speedup', 6000);
  expect((await k.state(page)).bpm).toBe(160);
  const s = await k.until(page, (s) => s.state === 'play');
  expect(s.totalMs).toBe(6000);
  await k.until(page, (s) => s.bpm === 192, 8000);
});

test('ocultar la pestana pausa y congela el reloj; tocar retoma exacto', async ({ page }) => {
  await k.open(page, `seed=16&${VJ}`);
  const before = await k.until(page, (s) => s.state === 'play' && s.t > 1000);
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await k.step(page, 120);
  let s = await k.state(page);
  expect(s.state).toBe('pause');
  expect(s.t).toBe(before.t);
  await k.press(page, 80, 100);
  await k.step(page, 2);
  s = await k.state(page);
  expect(s.state).toBe('play');
  expect(s.t).toBeGreaterThan(before.t);
});

test('el framebuffer solo contiene indices de paleta definidos', async ({ page }) => {
  await k.open(page, `seed=17&${VJ}`);
  await k.until(page, (s) => s.state === 'play' && s.t > 2000);
  const idx: number[] = await page.evaluate(() => (window as any).__kiddo.fbIndices());
  expect(Math.max(...idx)).toBeLessThan(48); // bancos 0-2 definidos
});
