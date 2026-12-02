import { expect, test, type Page } from '@playwright/test';
import fs from 'node:fs';
import { k } from '../helpers';

const G = 'game=corta-papas&skip';

/** Un tap: apoyar, soltar y dejar correr unos ticks. */
async function tap(page: Page, ticks = 4) {
  await k.press(page, 80, 140);
  await k.step(page, 1);
  await k.release(page, 80, 140);
  await k.step(page, ticks);
}

for (const [speed, need] of [[0, 6], [2, 8]] as const) {
  test(`vel ${speed}: ${need} cortes ganan`, async ({ page }) => {
    await k.open(page, `seed=31&${G}&speed=${speed}`);
    await k.until(page, (s) => s.state === 'play');
    for (let i = 0; i < need - 1; i++) await tap(page);
    let s = await k.state(page);
    expect((s.debug as any).need).toBe(need);
    expect((s.debug as any).cuts).toBe(need - 1);
    expect(s.result).toBeNull();
    await tap(page);
    s = await k.state(page);
    expect(s.result).toBe('win');
    expect(s.debug!.outcome).toBe('done');
    s = await k.until(page, (s) => s.state === 'result');
    expect(s.score).toBeGreaterThan(100);
  });

  test(`vel ${speed}: con ${need - 1} cortes pierde al timeout`, async ({ page }) => {
    await k.open(page, `seed=32&${G}&speed=${speed}`);
    await k.until(page, (s) => s.state === 'play');
    for (let i = 0; i < need - 1; i++) await tap(page);
    const s = await k.until(page, (s) => s.state === 'play' && s.result !== null);
    expect(s.result).toBe('lose');
    expect(s.debug!.outcome).toBe('short');
    expect((s.debug as any).cuts).toBe(need - 1);
    expect(s.t).toBeGreaterThanOrEqual(s.totalMs);
  });
}

test('sin tocar nada pierde al timeout', async ({ page }) => {
  await k.open(page, `seed=33&${G}&speed=0`);
  const s = await k.until(page, (s) => s.state === 'play' && s.result !== null);
  expect(s.result).toBe('lose');
  expect((s.debug as any).cuts).toBe(0);
  expect(s.t).toBeGreaterThanOrEqual(s.totalMs);
});

test('captura greybox', async ({ page }, info) => {
  test.skip(info.project.name !== 'android-chromium');
  fs.mkdirSync('assets/out/greybox', { recursive: true });
  await k.open(page, `seed=34&${G}&speed=0`);
  await k.until(page, (s) => s.state === 'play');
  await k.step(page, 70);
  for (let i = 0; i < 3; i++) await tap(page, 6);
  await page.screenshot({ path: 'assets/out/greybox/corta-papas.png' });
  await k.press(page, 80, 140);
  await k.step(page, 1);
  await page.screenshot({ path: 'assets/out/greybox/corta-papas-chop.png' });
  await k.release(page, 80, 140);
  for (let i = 0; i < 2; i++) await tap(page, 6);
  await k.step(page, 20);
  await page.screenshot({ path: 'assets/out/greybox/corta-papas-win.png' });
  await k.open(page, `seed=34&${G}&speed=0`);
  await k.until(page, (s) => s.state === 'play');
  for (let i = 0; i < 2; i++) await tap(page, 6);
  await k.until(page, (s) => s.result !== null);
  await k.step(page, 10);
  await page.screenshot({ path: 'assets/out/greybox/corta-papas-lose.png' });
});
