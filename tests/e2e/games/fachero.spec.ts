import { expect, test, type Page } from '@playwright/test';
import { k } from '../helpers';

type P = { x: number; y: number };
type D = { glasses: P; target: P; tol: number; dragging: boolean; placed: boolean; misses: number; outcome: string | null };
const dbg = async (page: Page) => (await k.state(page)).debug as unknown as D;
const move = (page: Page, x: number, y: number) => page.evaluate(([x, y]) => (window as any).__kiddo.move(x, y), [x, y]);

async function start(page: Page, seed: number, speed: number) {
  await k.open(page, `seed=${seed}&game=fachero&skip&speed=${speed}`);
  return k.until(page, (s) => s.state === 'play' && s.t > 0);
}

/**
 * Agarra los lentes (con un desfase dentro del area tactil), los arrastra y
 * suelta de modo que su centro quede en target + (ox, oy). Todo en el mismo
 * tick, asi el objetivo que reporta debug es el que se evalua.
 */
async function dragTo(page: Page, ox: number, oy: number, grab: P = { x: 14, y: 6 }) {
  const d = await dbg(page);
  const g = d.glasses, t = d.target;
  const px = g.x + grab.x, py = g.y + grab.y;
  const tx = t.x + ox + grab.x, ty = t.y + oy + grab.y;
  await k.press(page, px, py);
  await k.step(page, 1);
  expect((await dbg(page)).dragging).toBe(true);
  const t2 = (await dbg(page)).target; // el objetivo puede moverse (velocidad 2)
  const fx = t2.x + ox + grab.x, fy = t2.y + oy + grab.y;
  await move(page, (px + tx) / 2, (py + ty) / 2);
  await move(page, fx, fy);
  await k.release(page, fx, fy);
  await k.step(page, 1);
}

for (const speed of [0, 2] as const) {
  const tol = speed === 0 ? 12 : 8;

  test(`velocidad ${speed}: soltar dentro de ${tol} px encaja y gana`, async ({ page }) => {
    await start(page, 101 + speed, speed);
    expect((await dbg(page)).tol).toBe(tol);
    await k.until(page, (s) => s.t > s.totalMs / 8 * 1.5);
    await dragTo(page, tol - 2, 0);
    const s = await k.state(page);
    expect(s.result).toBe('win');
    const d = s.debug as unknown as D;
    expect(d.placed).toBe(true);
    expect(d.glasses).toEqual(d.target);
    expect((await k.until(page, (s) => s.state === 'result')).score).toBeGreaterThan(100);
  });

  test(`velocidad ${speed}: soltar afuera (${tol + 3} px) los deja ahi y se puede reintentar`, async ({ page }) => {
    await start(page, 111 + speed, speed);
    await k.until(page, (s) => s.t > s.totalMs / 8 * 1.2);
    await dragTo(page, 0, tol + 3);
    let s = await k.state(page);
    let d = s.debug as unknown as D;
    expect(s.result).toBeNull();
    expect(d.placed).toBe(false);
    expect(d.misses).toBe(1);
    expect(d.glasses.y).toBeGreaterThan(d.target.y + tol);
    expect(d.glasses.y).toBeLessThan(d.target.y + tol + 5);
    // reintento desde donde quedaron
    await dragTo(page, 0, 1);
    s = await k.state(page);
    d = s.debug as unknown as D;
    expect(s.result).toBe('win');
    expect(d.placed).toBe(true);
  });

  test(`velocidad ${speed}: timeout pierde`, async ({ page }) => {
    await start(page, 121 + speed, speed);
    const s = await k.until(page, (s) => s.result !== null, 4000);
    expect(s.result).toBe('lose');
    expect(s.t).toBeGreaterThanOrEqual(s.totalMs);
    expect((s.debug as any).placed).toBe(false);
  });
}

test('tocar fuera de los lentes no los agarra', async ({ page }) => {
  await start(page, 131, 0);
  const g = (await dbg(page)).glasses;
  await k.press(page, g.x + 40, g.y - 30);
  await k.step(page, 1);
  expect((await dbg(page)).dragging).toBe(false);
  await move(page, 80, 112);
  await k.release(page, 80, 112);
  await k.step(page, 1);
  const d = await dbg(page);
  expect(d.glasses).toEqual(g);
  expect((await k.state(page)).result).toBeNull();
});

test('area tactil generosa: agarra a 24 px del centro', async ({ page }) => {
  await start(page, 141, 0);
  const g = (await dbg(page)).glasses;
  await k.press(page, g.x - 24, g.y + 12);
  await k.step(page, 1);
  expect((await dbg(page)).dragging).toBe(true);
});

test('velocidad 2: Quillito se balancea (el objetivo se mueve); velocidad 0 no', async ({ page }) => {
  await start(page, 151, 2);
  const xs = new Set<number>();
  for (let i = 0; i < 8; i++) { xs.add(Math.round((await dbg(page)).target.x)); await k.step(page, 10); }
  expect(xs.size).toBeGreaterThan(3);
  await start(page, 152, 0);
  const x0 = (await dbg(page)).target.x;
  await k.step(page, 60);
  expect((await dbg(page)).target.x).toBe(x0);
});

test('mover el punto "ojos" del manifiesto mueve el objetivo (sin tocar codigo)', async ({ page }) => {
  // El juego sin cambios: objetivo original.
  await start(page, 161, 0);
  const t0 = (await dbg(page)).target;
  // Mismo juego con el manifiesto editado (como si la diseñadora moviera los ojos).
  await page.route(/graphics\/games\/fachero\/manifest\.json/, async (route) => {
    const res = await route.fetch();
    const m = await res.json();
    const q = m.assets.find((a: { id: string }) => a.id === 'fachero/quillito');
    q.points.ojos = [q.points.ojos[0] + 12, q.points.ojos[1] - 9];
    await route.fulfill({ response: res, json: m });
  });
  await start(page, 161, 0);
  const d = await dbg(page);
  expect(d.target).toEqual({ x: t0.x + 12, y: t0.y - 9 });
  // soltar donde estaban los ojos antes ya no encaja...
  await dragTo(page, t0.x - d.target.x, t0.y - d.target.y);
  let s = await k.state(page);
  expect(s.result).toBeNull();
  expect((s.debug as unknown as D).misses).toBe(1);
  // ...y en el punto nuevo, si
  await dragTo(page, 0, 0);
  s = await k.state(page);
  expect(s.result).toBe('win');
});

test('captura greybox', async ({ page }, info) => {
  test.skip(info.project.name !== 'android-chromium', 'una sola captura');
  await start(page, 101, 2);
  await k.until(page, (s) => s.t > s.totalMs / 8 * 1.5);
  const d = await dbg(page);
  await k.press(page, d.glasses.x, d.glasses.y);
  await k.step(page, 1);
  await move(page, d.glasses.x + 10, d.glasses.y - 50);
  await k.step(page, 2);
  await page.screenshot({ path: 'out/greybox/fachero.png' });
  await k.release(page, d.glasses.x + 10, d.glasses.y - 50);
  await k.step(page, 2);
  await dragTo(page, 2, 1);
  await k.step(page, 10);
  await page.screenshot({ path: 'out/greybox/fachero-gana.png' });
});
