import { expect, test, type Page } from '@playwright/test';
import { k } from '../helpers';

type D = {
  layout: string[]; asked: string; answer: number; revealEnd: number; closed: boolean;
  chosen: number | null; ignored: number; outcome: string | null; bags: { x: number; y: number }[];
};
const dbg = async (page: Page) => (await k.state(page)).debug as unknown as D;

async function start(page: Page, seed: number, speed: number) {
  await k.open(page, `seed=${seed}&game=en-que-bolsa&skip&speed=${speed}`);
  return k.until(page, (s) => s.state === 'play' && s.t > 0);
}

async function tapBag(page: Page, i: number) {
  const b = (await dbg(page)).bags[i];
  await k.press(page, b.x, b.y);
  await k.step(page, 1);
  await k.release(page, b.x, b.y);
  await k.step(page, 1);
}

const REVEAL = { 0: 2, 2: 1.5 } as const;

for (const speed of [0, 2] as const) {
  test(`velocidad ${speed}: revelado de ${REVEAL[speed]} beats tras la consigna; taps ahi se ignoran`, async ({ page }) => {
    const s0 = await start(page, 61 + speed, speed);
    const mpb = s0.totalMs / 8;
    const d0 = await dbg(page);
    expect(d0.revealEnd).toBeCloseTo((1 + REVEAL[speed]) * mpb, 3);
    expect([...d0.layout].sort()).toEqual(['CHEESE', 'MELVIN', 'PARK']);
    // tap a la bolsa incorrecta y a la correcta durante el revelado: nada
    await k.until(page, (s) => s.t > mpb * 1.2);
    await tapBag(page, (d0.answer + 1) % 3);
    await tapBag(page, d0.answer);
    const s = await k.state(page);
    expect(s.result).toBeNull();
    expect((s.debug as any).ignored).toBe(2);
    expect((s.debug as any).closed).toBe(false);
  });

  test(`velocidad ${speed}: bolsa correcta gana`, async ({ page }) => {
    await start(page, 71 + speed, speed);
    const d0 = await dbg(page);
    await k.until(page, (s) => s.t >= d0.revealEnd);
    await tapBag(page, d0.answer);
    const s = await k.state(page);
    expect(s.result).toBe('win');
    expect((s.debug as any).outcome).toBe('win');
    expect((s.debug as any).chosen).toBe(d0.answer);
    expect((await k.until(page, (s) => s.state === 'result')).score).toBeGreaterThan(100);
  });

  test(`velocidad ${speed}: bolsa incorrecta pierde`, async ({ page }) => {
    await start(page, 81 + speed, speed);
    const d0 = await dbg(page);
    await k.until(page, (s) => s.t >= d0.revealEnd);
    await tapBag(page, (d0.answer + 2) % 3);
    const s = await k.state(page);
    expect(s.result).toBe('lose');
    expect((s.debug as any).outcome).toBe('lose');
    expect((await k.until(page, (s) => s.state === 'result')).lives).toBe(2);
  });

  test(`velocidad ${speed}: timeout pierde`, async ({ page }) => {
    await start(page, 91 + speed, speed);
    const s = await k.until(page, (s) => s.result !== null, 4000);
    expect(s.result).toBe('lose');
    expect(s.t).toBeGreaterThanOrEqual(s.totalMs);
    expect((s.debug as any).outcome).toBeNull();
  });
}

test('graficos por id: cargan de su archivo, sin problemas', async ({ page }) => {
  await start(page, 71, 0);
  const ids = ['fondo', 'ticket', 'sello', 'papel', 'bolsa', 'bolsa-abierta', 'error'].map((n) => `en-que-bolsa/${n}`)
    .concat(['cheese', 'melvin', 'park'].map((n) => `shared/burger-${n}`));
  const info = await page.evaluate((ids) => ids.map((id) => ({ id, ...(window as any).__kiddo.gfx(id) })), ids);
  for (const g of info) expect(g, g.id).toMatchObject({ source: 'file', error: null });
  const probs = await page.evaluate(() => (window as any).__kiddo.problems());
  expect(probs.filter((p: any) => p.id.startsWith('en-que-bolsa/') || p.id.startsWith('shared/burger-'))).toEqual([]);
});

test('captura greybox', async ({ page }, info) => {
  test.skip(info.project.name !== 'android-chromium', 'una sola captura');
  await start(page, 71, 0);
  const d0 = await dbg(page);
  await k.until(page, (s) => s.t > s.totalMs / 8 * 1.5);
  await page.screenshot({ path: 'out/greybox/en-que-bolsa-revelado.png' });
  await k.until(page, (s) => s.t >= d0.revealEnd + 300);
  await page.screenshot({ path: 'out/greybox/en-que-bolsa.png' });
  await tapBag(page, (d0.answer + 1) % 3);
  await k.step(page, 20);
  await page.screenshot({ path: 'out/greybox/en-que-bolsa-pierde.png' });
});
