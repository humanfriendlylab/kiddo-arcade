import { expect, test, type Page } from '@playwright/test';
import { k } from '../helpers';

type Slot = { burger: string; x: number; y: number };
type D = { orders: string[]; served: number; want: string | null; outcome: string | null; slots: Slot[] };
const dbg = async (page: Page) => (await k.state(page)).debug as unknown as D;

async function start(page: Page, seed: number, speed: number) {
  await k.open(page, `seed=${seed}&game=sale-esa&skip&speed=${speed}`);
  await k.until(page, (s) => s.state === 'play' && s.t > 0);
}

async function tapBurger(page: Page, name: string) {
  const s = (await dbg(page)).slots.find((s) => s.burger === name)!;
  await k.press(page, s.x, s.y);
  await k.step(page, 1);
  await k.release(page, s.x, s.y);
  await k.step(page, 1);
}

for (const [speed, n] of [[0, 2], [2, 3]] as const) {
  test(`velocidad ${speed}: ${n} pedidos correctos ganan`, async ({ page }) => {
    await start(page, 21 + speed, speed);
    const d = await dbg(page);
    expect(d.orders).toHaveLength(n);
    for (let i = 0; i < n; i++) {
      const want = (await dbg(page)).want!;
      expect((await k.state(page)).result).toBeNull();
      await tapBurger(page, want);
      expect((await dbg(page)).served).toBe(i + 1);
      await k.step(page, 4);
    }
    const s = await k.state(page);
    expect(s.result).toBe('win');
    expect((s.debug as any).outcome).toBe('win');
    const r = await k.until(page, (s) => s.state === 'result');
    expect(r.score).toBeGreaterThan(100);
  });
}

for (const speed of [0, 2]) {
  test(`velocidad ${speed}: una burger incorrecta pierde al instante`, async ({ page }) => {
    await start(page, 31 + speed, speed);
    // primer pedido bien, el segundo mal
    await tapBurger(page, (await dbg(page)).want!);
    await k.step(page, 4);
    const want = (await dbg(page)).want!;
    const wrong = ['CHEESE', 'MELVIN', 'PARK'].find((b) => b !== want)!;
    await tapBurger(page, wrong);
    const s = await k.state(page);
    expect(s.result).toBe('lose');
    expect((s.debug as any).outcome).toBe('lose');
    expect((await k.until(page, (s) => s.state === 'result')).lives).toBe(2);
  });
}

test('tocar fuera de las burgers no cuenta', async ({ page }) => {
  await start(page, 41, 0);
  await k.press(page, 80, 90);
  await k.step(page, 2);
  await k.release(page, 80, 90);
  await k.step(page, 2);
  const d = await dbg(page);
  expect(d.served).toBe(0);
  expect((await k.state(page)).result).toBeNull();
});

for (const speed of [0, 2]) {
  test(`velocidad ${speed}: timeout pierde`, async ({ page }) => {
    await start(page, 51 + speed, speed);
    const s = await k.until(page, (s) => s.result !== null, 4000);
    expect(s.result).toBe('lose');
    expect(s.t).toBeGreaterThanOrEqual(s.totalMs);
    expect((s.debug as any).outcome).toBeNull();
  });
}

test('graficos por id: cargan de su archivo, sin problemas', async ({ page }) => {
  await start(page, 21, 0);
  const ids = ['fondo', 'ticket', 'sello', 'lugar', 'punto', 'error'].map((n) => `sale-esa/${n}`)
    .concat(['cheese', 'melvin', 'park'].map((n) => `shared/burger-${n}`));
  const info = await page.evaluate((ids) => ids.map((id) => ({ id, ...(window as any).__kiddo.gfx(id) })), ids);
  for (const g of info) expect(g, g.id).toMatchObject({ source: 'file', error: null });
  const probs = await page.evaluate(() => (window as any).__kiddo.problems());
  expect(probs.filter((p: any) => p.id.startsWith('sale-esa/') || p.id.startsWith('shared/burger-'))).toEqual([]);
});

test('captura greybox', async ({ page }, info) => {
  test.skip(info.project.name !== 'android-chromium', 'una sola captura');
  await start(page, 21, 2);
  await tapBurger(page, (await dbg(page)).want!);
  await k.step(page, 40);
  await page.screenshot({ path: 'out/greybox/sale-esa.png' });
  const want = (await dbg(page)).want!;
  await tapBurger(page, ['CHEESE', 'MELVIN', 'PARK'].find((b) => b !== want)!);
  await k.step(page, 20);
  await page.screenshot({ path: 'out/greybox/sale-esa-pierde.png' });
});
