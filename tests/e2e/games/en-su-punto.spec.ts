import { expect, test, type Page } from '@playwright/test';
import fs from 'node:fs';
import { k, type KState } from '../helpers';

type D = {
  basket: string; lowerAt: number | null; liftAt: number | null; cookMs: number; fry: string;
  goldAt: number; goldEnd: number; charAt: number;
  windowStart: number | null; windowEnd: number | null; windowCenter: number | null;
  wrongs: number; outcome: string | null;
};
const d = (s: KState) => s.debug as unknown as D;
const G = 'game=en-su-punto&skip';
const open = (page: Page, seed: number, speed: number) => k.open(page, `seed=${seed}&${G}&speed=${speed}`);
const startPlay = (page: Page) => k.until(page, (s) => s.state === 'play');
const sfx = (page: Page) => page.evaluate(() => (window as any).__kiddo.sfx() as string[]);

/** Avanza ticks hasta que ctx.t alcance ms. */
const stepTo = (page: Page, ms: number) =>
  page.evaluate((ms) => { const a = (window as any).__kiddo; while (a.state().t < ms) a.step(1); }, ms);

/** Swipe completo en un tick: apoyar, arrastrar 24 px y soltar. */
async function swipe(page: Page, dx: number, dy: number) {
  await k.press(page, 80, 170);
  await page.evaluate(([dx, dy]) => (window as any).__kiddo.move(80 + dx, 170 + dy), [dx, dy]);
  await page.evaluate(([dx, dy]) => (window as any).__kiddo.release(80 + dx, 170 + dy), [dx, dy]);
  await k.step(page, 1);
  return k.state(page);
}
const DOWN = (p: Page) => swipe(p, 0, 24);
const UP = (p: Page) => swipe(p, 0, -24);

for (const speed of [0, 2]) {
  test.describe(`en-su-punto vel ${speed}`, () => {
    test('bajar, esperar el dorado y sacarlas gana', async ({ page }) => {
      await open(page, 21, speed);
      await startPlay(page);
      let s = await DOWN(page);
      expect(d(s).basket).toBe('down');
      expect(s.result).toBeNull();
      await stepTo(page, d(s).windowCenter!);
      s = await k.state(page);
      expect(d(s).fry).toBe('dorada');
      s = await UP(page);
      expect(s.result).toBe('win');
      expect(d(s).outcome).toBe('golden');
      expect(d(s).basket).toBe('out');
      s = await k.until(page, (s) => s.state === 'result');
      expect(s.score).toBeGreaterThanOrEqual(140);
      expect(s.lives).toBe(3);
    });

    test('sacarlas antes del punto = crudas', async ({ page }) => {
      await open(page, 22, speed);
      await startPlay(page);
      const s0 = await DOWN(page);
      await stepTo(page, d(s0).windowStart! - 120);
      const s = await UP(page);
      expect(s.result).toBe('lose');
      expect(d(s).outcome).toBe('raw');
      expect(['inicial', 'intermedia']).toContain(d(s).fry);
    });

    test('sacarlas tarde = quemadas', async ({ page }) => {
      await open(page, 25, speed);
      await startPlay(page);
      const s0 = await DOWN(page);
      await stepTo(page, d(s0).windowEnd! + 60);
      let s = await k.state(page);
      expect(d(s).fry).toBe('pasada');
      s = await UP(page);
      expect(s.result).toBe('lose');
      expect(d(s).outcome).toBe('burnt');
    });

    test('sin sacarlas se carbonizan antes del timeout', async ({ page }) => {
      await open(page, 23, speed);
      await startPlay(page);
      await DOWN(page);
      const s = await k.until(page, (s) => s.result !== null);
      expect(s.result).toBe('lose');
      expect(d(s).outcome).toBe('burnt');
      expect(s.t).toBeLessThan(s.totalMs);
    });

    test('sin bajarlas: no se cocinan y el timeout pierde (crudas)', async ({ page }) => {
      await open(page, 27, speed);
      await startPlay(page);
      const s = await k.until(page, (s) => s.result !== null);
      expect(s.result).toBe('lose');
      expect(d(s).outcome).toBe('raw');
      expect(d(s).cookMs).toBe(0);
      expect(s.t).toBeGreaterThanOrEqual(s.totalMs);
    });

    test('interaccion rapida: bajar y subir enseguida = crudas', async ({ page }) => {
      await open(page, 28, speed);
      await startPlay(page);
      await DOWN(page);
      const s = await UP(page);
      expect(s.result).toBe('lose');
      expect(d(s).outcome).toBe('raw');
      expect(d(s).fry).toBe('cruda');
    });
  });
}

test('gestos que no corresponden avisan y no pierden; despues se juega normal', async ({ page }) => {
  await open(page, 24, 0);
  await startPlay(page);
  let s = await UP(page); // todavia colgando
  s = await swipe(page, 24, 0);
  expect(s.result).toBeNull();
  expect(d(s).basket).toBe('up');
  expect(d(s).cookMs).toBe(0);
  s = await DOWN(page);
  s = await DOWN(page); // ya esta abajo
  s = await swipe(page, -24, 0);
  expect(d(s).wrongs).toBe(4);
  expect(s.result).toBeNull();
  expect((await sfx(page)).filter((x) => x === 'wrong')).toHaveLength(4);
  await stepTo(page, d(s).windowCenter!);
  s = await UP(page);
  expect(s.result).toBe('win');
});

test('la coccion solo avanza sumergida (bajar tarde corre la ventana)', async ({ page }) => {
  await open(page, 29, 1);
  await startPlay(page);
  await stepTo(page, 700);
  let s = await k.state(page);
  expect(d(s).cookMs).toBe(0);
  s = await DOWN(page);
  expect(d(s).windowStart! - d(s).lowerAt!).toBeCloseTo(110 + d(s).goldAt, 3);
  expect(d(s).windowEnd! - d(s).windowStart!).toBeGreaterThanOrEqual(400);
});

test('framebuffer opaco con humo y salpicadura', async ({ page }) => {
  await open(page, 26, 0);
  await startPlay(page);
  const s0 = await DOWN(page);
  await k.step(page, 8);
  expect(await page.evaluate(() => (window as any).__kiddo.fbOpaque())).toBe(true);
  await stepTo(page, d(s0).windowEnd! + 200);
  expect(await page.evaluate(() => (window as any).__kiddo.fbOpaque())).toBe(true);
});

test('capturas', async ({ page }, info) => {
  test.skip(!process.env.SHOTS || info.project.name !== 'android-chromium', 'solo con SHOTS=1');
  fs.mkdirSync('out/en-su-punto', { recursive: true });
  const shot = async (name: string) => {
    const png: string = await page.evaluate(() => (window as any).__kiddo.native());
    fs.writeFileSync(`out/en-su-punto/${name}.png`, Buffer.from(png.split(',')[1], 'base64'));
  };
  await open(page, 26, 0);
  await startPlay(page);
  await stepTo(page, 450);
  await shot('1-colgando');
  const s0 = await DOWN(page);
  await k.step(page, 10);
  await shot('2-hierve');
  await stepTo(page, d(s0).windowStart! - 150);
  await shot('3-intermedia');
  await stepTo(page, d(s0).windowCenter!);
  await shot('4-dorada');
  await UP(page);
  await k.step(page, 20);
  await shot('5-sacadas');
  await open(page, 26, 0);
  await startPlay(page);
  await DOWN(page);
  await k.until(page, (s) => s.result !== null);
  await k.step(page, 20);
  await shot('6-quemadas');
});
