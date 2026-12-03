import { expect, test, type Page } from '@playwright/test';
import fs from 'node:fs';
import { k, type KState } from '../helpers';

type D = { folded: string[]; count: number; foldedAt: Record<string, number>; wrongs: number; outcome: string | null };
const d = (s: KState) => s.debug as unknown as D;
const open = (page: Page, seed: number, speed: number) => k.open(page, `seed=${seed}&game=envuelta&skip&speed=${speed}`);
const startPlay = (page: Page) => k.until(page, (s) => s.state === 'play');
const sfx = (page: Page) => page.evaluate(() => (window as any).__kiddo.sfx() as string[]);

/** Trazo de (x,y) desplazandose (dx,dy): apoyar, arrastrar en `ticks` y soltar. */
async function swipe(page: Page, x: number, y: number, dx: number, dy: number, ticks = 2) {
  await page.evaluate(([x, y, dx, dy, ticks]) => {
    const a = (window as any).__kiddo;
    a.press(x, y);
    a.step(1);
    for (let i = 1; i <= ticks; i++) {
      a.move(x + (dx * i) / ticks, y + (dy * i) / ticks);
      if (i < ticks) a.step(1);
    }
    a.release(x + dx, y + dy);
    a.step(1);
  }, [x, y, dx, dy, ticks]);
  return k.state(page);
}
// Hacia adentro: arriba pliega la de abajo, abajo la de arriba, etc. (se puede deslizar en cualquier parte)
const UP = (p: Page, t?: number) => swipe(p, 80, 190, 0, -30, t);
const DOWN = (p: Page, t?: number) => swipe(p, 80, 90, 0, 30, t);
const LEFT = (p: Page, t?: number) => swipe(p, 140, 140, -30, 0, t);
const RIGHT = (p: Page, t?: number) => swipe(p, 20, 140, 30, 0, t);

for (const speed of [0, 2]) {
  test.describe(`envuelta vel ${speed}`, () => {
    test('plegar las 4 solapas gana (orden abajo, derecha, arriba, izquierda)', async ({ page }) => {
      await open(page, 31, speed);
      await startPlay(page);
      let s = await UP(page);
      expect(d(s).folded).toEqual(['bottom']);
      s = await LEFT(page);
      expect(d(s).folded).toEqual(['bottom', 'right']);
      s = await DOWN(page);
      expect(s.result).toBeNull();
      s = await RIGHT(page);
      expect(s.result).toBe('win');
      expect(d(s).outcome).toBe('wrapped');
      expect(d(s).folded).toEqual(['bottom', 'right', 'top', 'left']);
      expect((await sfx(page)).filter((x) => x === 'fold')).toHaveLength(4);
      const r = await k.until(page, (s) => s.state === 'result');
      expect(r.score).toBeGreaterThan(100);
      expect(r.lives).toBe(3);
    });

    test('otro orden tambien gana (izquierda, arriba, derecha, abajo)', async ({ page }) => {
      await open(page, 36, speed);
      await startPlay(page);
      await RIGHT(page);
      await DOWN(page);
      await LEFT(page);
      const s = await UP(page);
      expect(s.result).toBe('win');
      expect(d(s).folded).toEqual(['left', 'top', 'right', 'bottom']);
    });

    test('repetir una solapa plegada avisa, no avanza ni pierde', async ({ page }) => {
      await open(page, 32, speed);
      await startPlay(page);
      let s = await UP(page);
      s = await UP(page);
      expect(d(s).count).toBe(1);
      expect(d(s).wrongs).toBe(1);
      expect(s.result).toBeNull();
      expect(await sfx(page)).toContain('wrong');
      await LEFT(page);
      s = await LEFT(page);
      expect(d(s).wrongs).toBe(2);
      expect(d(s).count).toBe(2);
      await DOWN(page);
      s = await RIGHT(page);
      expect(s.result).toBe('win');
    });

    test('timeout con solapas abiertas pierde', async ({ page }) => {
      await open(page, 33, speed);
      await startPlay(page);
      await UP(page);
      await DOWN(page);
      const s = await k.until(page, (s) => s.result !== null);
      expect(s.result).toBe('lose');
      expect(d(s).outcome).toBe('timeout');
      expect(d(s).count).toBe(2);
      expect(s.t).toBeGreaterThanOrEqual(s.totalMs);
      expect((await k.until(page, (s) => s.state === 'result')).lives).toBe(2);
    });

    test('interacciones rapidas: 4 trazos seguidos de un tick cada uno', async ({ page }) => {
      await open(page, 37, speed);
      await startPlay(page);
      await UP(page, 1);
      await DOWN(page, 1);
      await LEFT(page, 1);
      const s = await RIGHT(page, 1);
      expect(s.result).toBe('win');
      expect(d(s).count).toBe(4);
      // varias solapas se pliegan a la vez: el cuadro sigue siendo opaco
      expect(await page.evaluate(() => (window as any).__kiddo.fbOpaque())).toBe(true);
    });
  });
}

test('tocar sin deslizar no pliega nada', async ({ page }) => {
  await open(page, 38, 0);
  await startPlay(page);
  for (let i = 0; i < 4; i++) {
    await k.press(page, 80, 140);
    await k.step(page, 2);
    await k.release(page, 80, 140);
    await k.step(page, 2);
  }
  const s = await k.state(page);
  expect(d(s).count).toBe(0);
  expect(d(s).wrongs).toBe(0);
});

test('framebuffer opaco durante el pliegue (sombras y texturas con alfa)', async ({ page }) => {
  await open(page, 34, 0);
  await startPlay(page);
  await UP(page);
  for (let i = 0; i < 6; i++) {
    expect(await page.evaluate(() => (window as any).__kiddo.fbOpaque())).toBe(true);
    await k.step(page, 2);
  }
});

test('capturas', async ({ page }, info) => {
  test.skip(!process.env.SHOTS || info.project.name !== 'android-chromium', 'solo con SHOTS=1');
  fs.mkdirSync('out/envuelta', { recursive: true });
  const shot = async (name: string) => {
    const png: string = await page.evaluate(() => (window as any).__kiddo.native());
    fs.writeFileSync(`out/envuelta/${name}.png`, Buffer.from(png.split(',')[1], 'base64'));
  };
  await open(page, 35, 0);
  await startPlay(page);
  await k.until(page, (s) => s.t > s.totalMs / 8 + 50);
  await shot('1-abierto');
  await UP(page, 1);
  await k.step(page, 2);
  await shot('2-plegando');
  await k.step(page, 12);
  await LEFT(page);
  await k.step(page, 12);
  await DOWN(page);
  await k.step(page, 12);
  await shot('3-tres');
  await RIGHT(page);
  await k.step(page, 30);
  await shot('4-envuelta');
});
