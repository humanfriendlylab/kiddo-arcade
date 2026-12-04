import { expect, test, type Page } from '@playwright/test';
import { k, type KState } from '../helpers';

type D = {
  aim: number; bottleX: number; tol: number; ready: boolean; flying: boolean; kind: string | null;
  throws: number; misses: number; hits: number; extra: number; outcome: string | null; bonus01: number; flightMs: number;
};
const CAP_BAND = 14; // logic.ts
const d = (s: KState) => s.debug as unknown as D;
const open = (page: Page, seed: number, speed: number) => k.open(page, `seed=${seed}&game=al-palito&skip&speed=${speed}`);
const startPlay = (page: Page) => k.until(page, (s) => s.state === 'play');
const off = (s: KState) => Math.abs(d(s).aim - d(s).bottleX);
const tap = async (page: Page) => {
  await k.press(page, 80, 120);
  await k.step(page, 1);
  await k.release(page, 80, 120);
  await k.step(page, 1);
};

/** Espera a que haya un aro listo y la punteria cumpla la condicion, y lanza. */
async function throwWhen(page: Page, cond: (s: KState) => boolean) {
  await k.until(page, (s) => d(s).ready && cond(s));
  await tap(page);
  return k.state(page);
}

// margen de 7 px: a vel. 2 la punteria avanza hasta ~6,6 px por tick en el centro
const aligned = (s: KState) => off(s) <= d(s).tol - 7;
const wide = (s: KState) => off(s) > d(s).tol + CAP_BAND + 6;
const onCap = (s: KState) => off(s) > d(s).tol + 3 && off(s) < d(s).tol + CAP_BAND - 3;

for (const speed of [0, 2]) {
  test.describe(`al-palito vel ${speed}`, () => {
    test('lanzar alineado con el pico lo emboca; con un aro adentro gana al terminar el reloj', async ({ page }) => {
      await open(page, 41, speed);
      await startPlay(page);
      let s = await throwWhen(page, aligned);
      expect(d(s).flying).toBe(true);
      expect(d(s).kind).toBe('in');
      s = await k.until(page, (s) => d(s).hits === 1);
      expect(s.result).toBeNull(); // quedan aros: se puede seguir sumando
      expect(d(s).flying).toBe(false);
      s = await k.until(page, (s) => s.result !== null);
      expect(s.result).toBe('win');
      expect(d(s).outcome).toBe('win');
      expect(d(s).misses).toBe(0);
      expect(d(s).bonus01).toBeGreaterThan(0);
      const r = await k.until(page, (s) => s.state === 'result');
      expect(r.score).toBeGreaterThanOrEqual(100);
      expect(r.lives).toBe(3);
    });

    test('dos fallos no terminan (queda un tercer aro); sin aciertos pierde', async ({ page }) => {
      await open(page, 42, speed);
      await startPlay(page);
      let s = await throwWhen(page, wide);
      expect(d(s).kind).toBe('out');
      s = await k.until(page, (s) => d(s).misses === 1);
      expect(s.result).toBeNull();
      expect(d(s).ready).toBe(false); // el guante todavia sube con el otro aro
      await throwWhen(page, wide);
      s = await k.until(page, (s) => d(s).misses === 2);
      expect(s.result).toBeNull(); // con 2 aros afuera todavia se puede embocar el tercero
      s = await k.until(page, (s) => s.result !== null || d(s).ready);
      if (s.result === null) {
        s = await k.until(page, (s) => s.result !== null || (d(s).ready && wide(s)));
        if (s.result === null) await tap(page);
      }
      s = await k.until(page, (s) => s.result !== null);
      expect(s.result).toBe('lose');
      expect(['misses', 'timeout']).toContain(d(s).outcome);
      expect(d(s).hits).toBe(0);
    });

    test('tres aros adentro: Triple, gana al caer el ultimo y suma puntos extra', async ({ page }) => {
      await open(page, 48, speed);
      await startPlay(page);
      for (let i = 1; i <= 3; i++) {
        await throwWhen(page, aligned);
        await k.until(page, (s) => d(s).hits === i || s.result !== null);
      }
      const s = await k.until(page, (s) => s.result !== null);
      expect(s.result).toBe('win');
      expect(d(s).hits).toBe(3);
      expect(d(s).extra).toBe(100);
      expect(s.t).toBeLessThan(s.totalMs); // no espera al reloj: no quedan aros
      const r = await k.until(page, (s) => s.state === 'result');
      expect(r.score).toBeGreaterThanOrEqual(200);
    });

    test('pegar en la tapa cuenta como fallo; despues acierto gana', async ({ page }) => {
      await open(page, 43, speed);
      await startPlay(page);
      let s = await throwWhen(page, onCap);
      expect(d(s).kind).toBe('cap');
      s = await k.until(page, (s) => d(s).misses === 1);
      expect(s.result).toBeNull();
      await throwWhen(page, aligned);
      s = await k.until(page, (s) => s.result !== null);
      expect(s.result).toBe('win');
      expect(d(s).misses).toBe(1);
    });

    test('timeout sin lanzar pierde', async ({ page }) => {
      await open(page, 44, speed);
      const s = await k.until(page, (s) => s.state === 'play' && s.result !== null);
      expect(s.result).toBe('lose');
      expect(d(s).outcome).toBe('timeout');
      expect(d(s).throws).toBe(0);
      expect(s.t).toBeGreaterThanOrEqual(s.totalMs);
    });

    test('toques rapidos: un solo aro por vez (no se lanza en el aire ni mientras recarga)', async ({ page }) => {
      await open(page, 45, speed);
      await startPlay(page);
      await throwWhen(page, wide);
      for (let i = 0; i < 6; i++) await tap(page);
      let s = await k.state(page);
      expect(d(s).throws).toBe(1);
      s = await k.until(page, (s) => d(s).misses === 1);
      await tap(page); // recargando: se ignora
      s = await k.state(page);
      expect(d(s).ready).toBe(false);
      expect(d(s).throws).toBe(1);
      expect(s.result).toBeNull();
    });
  });
}

test('si el reloj termina con un acierto en el aire, gana', async ({ page }) => {
  // busca una semilla en la que la punteria pase por el pico en el ultimo vuelo posible
  for (let seed = 46; seed < 70; seed++) {
    await open(page, seed, 0);
    await startPlay(page);
    const late = (s: KState) => s.t > s.totalMs - d(s).flightMs + 20;
    const s0 = await k.until(page, (s) => s.result !== null || (late(s) && d(s).ready && aligned(s)));
    if (s0.result !== null) continue;
    await tap(page);
    let s = await k.state(page);
    expect(d(s).flying).toBe(true);
    s = await k.until(page, (s) => s.result !== null);
    expect(s.t).toBeGreaterThanOrEqual(s.totalMs); // lo resolvio el reloj, no el contacto
    expect(s.result).toBe('win');
    return;
  }
  throw new Error('ninguna semilla dejo lanzar al final');
});

test('framebuffer opaco con el aro volando', async ({ page }) => {
  await open(page, 47, 0);
  await startPlay(page);
  await throwWhen(page, () => true);
  await k.step(page, 8);
  expect(await page.evaluate(() => (window as any).__kiddo.fbOpaque())).toBe(true);
});

test('captura', async ({ page }, info) => {
  test.skip(!process.env.SHOTS || info.project.name !== 'iphone-webkit', 'solo con SHOTS=1');
  await open(page, 48, 0);
  await startPlay(page);
  await throwWhen(page, (s) => s.t > s.totalMs / 8 + 50 && aligned(s));
  await k.step(page, 14);
  await page.screenshot({ path: 'out/greybox/al-palito.png' });
});
