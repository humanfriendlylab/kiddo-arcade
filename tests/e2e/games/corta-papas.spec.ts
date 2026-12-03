import { expect, test, type Page } from '@playwright/test';
import fs from 'node:fs';
import { k, type KState } from '../helpers';

const G = 'game=corta-papas&skip';
type D = { cuts: number; completed: number; onPotato: number; goal: number; goalMet: boolean; outcome: string | null; bonus01: number | null };
const d = (s: KState) => s.debug as unknown as D;
const open = (page: Page, seed: number, speed: number) => k.open(page, `seed=${seed}&${G}&speed=${speed}`);
const startPlay = (page: Page) => k.until(page, (s) => s.state === 'play');

/**
 * n toques seguidos dentro de la pagina: apoyar y soltar, y avanzar `every` ticks
 * (60 Hz: every=5 son 12 toques/s, 2 son 30/s, 1 son 60/s). perTick > 1 mete
 * varios toques completos en el mismo tick.
 */
const taps = (page: Page, n: number, every = 5, perTick = 1) =>
  page.evaluate(([n, every, perTick]) => {
    const a = (window as any).__kiddo;
    for (let i = 0; i < n; i += perTick) {
      for (let j = 0; j < perTick && i + j < n; j++) { a.press(70, 150); a.release(70, 150); }
      a.step(every);
    }
  }, [n, every, perTick]);

for (const [speed, goal] of [[0, 2], [2, 3]] as const) {
  test(`vel ${speed}: ${goal} papas (${goal * 4} cortes) ganan al terminar el tiempo`, async ({ page }) => {
    await open(page, 31, speed);
    await startPlay(page);
    await taps(page, goal * 4);
    let s = await k.state(page);
    expect(d(s)).toMatchObject({ cuts: goal * 4, completed: goal, goal, goalMet: true });
    expect(s.result).toBeNull(); // se sigue jugando hasta el final
    s = await k.until(page, (s) => s.result !== null);
    expect(s.result).toBe('win');
    expect(d(s).outcome).toBe('win');
    expect(s.t).toBeGreaterThanOrEqual(s.totalMs);
    expect((await k.until(page, (s) => s.state === 'result')).score).toBeGreaterThanOrEqual(100);
  });

  test(`vel ${speed}: con un corte menos pierde al terminar el tiempo`, async ({ page }) => {
    await open(page, 32, speed);
    await startPlay(page);
    await taps(page, goal * 4 - 1);
    const s = await k.until(page, (s) => s.result !== null);
    expect(s.result).toBe('lose');
    expect(d(s)).toMatchObject({ cuts: goal * 4 - 1, completed: goal - 1, outcome: 'lose' });
    expect(s.t).toBeGreaterThanOrEqual(s.totalMs);
    expect((await k.until(page, (s) => s.state === 'result')).lives).toBe(2);
  });
}

test('sin tocar nada pierde al terminar el tiempo', async ({ page }) => {
  await open(page, 33, 0);
  const s = await k.until(page, (s) => s.state === 'play' && s.result !== null);
  expect(s.result).toBe('lose');
  expect(d(s).cuts).toBe(0);
  expect(s.t).toBeGreaterThanOrEqual(s.totalMs);
});

for (const [label, every, perTick, n] of [['12/s', 5, 1, 30], ['30/s', 2, 1, 60], ['60/s', 1, 1, 120], ['4 en el mismo tick', 1, 4, 80]] as const) {
  test(`toques rapidos (${label}): ningun toque se pierde y no hay tope de cortes`, async ({ page }) => {
    await open(page, 35, 2);
    await startPlay(page);
    await taps(page, n, every, perTick);
    const s = await k.state(page);
    expect(s.result).toBeNull();
    expect(d(s).cuts).toBe(n);
    expect(d(s).completed).toBe(Math.floor(n / 4));
    expect(d(s).onPotato).toBe(n % 4);
    const end = await k.until(page, (s) => s.result !== null);
    expect(end.result).toBe('win');
    expect(d(end).cuts).toBe(n);
    expect(d(end).bonus01).toBe(1);
  });
}

test('se puede seguir cortando despues de la meta (suma bonus) y la papa nueva recibe los toques de su entrada', async ({ page }) => {
  await open(page, 36, 1);
  await startPlay(page);
  await taps(page, 8, 4); // meta: 2 papas
  let s = await k.state(page);
  expect(d(s).goalMet).toBe(true);
  await taps(page, 2, 1); // apenas completada la papa, mientras entra la siguiente
  s = await k.state(page);
  expect(d(s)).toMatchObject({ cuts: 10, completed: 2, onPotato: 2 });
  await taps(page, 3, 6);
  s = await k.until(page, (s) => s.result !== null);
  expect(s.result).toBe('win');
  expect(d(s).cuts).toBe(13);
  expect(d(s).bonus01).toBeCloseTo(5 / 8);
});

test('el cuadro sigue opaco con bastones volando (alfa bien mezclado)', async ({ page }) => {
  await open(page, 37, 0);
  await startPlay(page);
  await taps(page, 4, 2);
  await k.step(page, 4);
  expect(await page.evaluate(() => (window as any).__kiddo.fbOpaque())).toBe(true);
});

test('capturas', async ({ page }, info) => {
  test.skip(!process.env.SHOTS || info.project.name !== 'android-chromium', 'solo con SHOTS=1');
  fs.mkdirSync('out/greybox', { recursive: true });
  await open(page, 34, 0);
  await k.until(page, (s) => s.state === 'play' && s.t > 800);
  await page.screenshot({ path: 'out/greybox/corta-papas.png' });
  await taps(page, 2, 8);
  await k.press(page, 70, 150);
  await k.step(page, 1);
  await page.screenshot({ path: 'out/greybox/corta-papas-corte.png' });
  await k.release(page, 70, 150);
  await taps(page, 1, 10);
  await page.screenshot({ path: 'out/greybox/corta-papas-vuelan.png' });
  await taps(page, 4, 6);
  await k.until(page, (s) => s.result !== null);
  await k.step(page, 10);
  await page.screenshot({ path: 'out/greybox/corta-papas-gana.png' });
});
