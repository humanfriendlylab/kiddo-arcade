// El audio se habilita con el primer toque (requisito de iOS) y la musica se
// programa siguiendo el reloj del juego: avanza en juego, se detiene en pausa.
import { expect, test } from '@playwright/test';

test('el toque de encendido habilita el audio y la musica sigue al juego', async ({ page }, info) => {
  test.skip(info.project.name !== 'android-chromium', 'una vez alcanza');
  await page.goto('/?test&seed=2&game=vuelta-justa');
  await page.waitForFunction(() => (window as any).__kiddo);
  const k = (fn: string) => page.evaluate(fn);
  await page.locator('#screen').tap();
  await k('window.__kiddo.step(2)');
  expect(await k('window.__kiddo.audio().state')).toBe('running');
  // llegar al juego: boot -> carga -> titulo -> menu -> JUGAR
  // avanza cediendo el control entre pasos: la carga de sonidos es asincronica (en la
  // pantalla de carga el juego espera el progreso real, no un tiempo fijo)
  await page.waitForFunction(() => { const a = (window as any).__kiddo; a.step(4); return a.state().state === 'title'; }, null, { polling: 30, timeout: 30000 });
  expect(await k('window.__kiddo.sfx()')).toContain('chime');
  const before = (await k('window.__kiddo.audio().step')) as number;
  await k('window.__kiddo.step(120)');
  const after = (await k('window.__kiddo.audio().step')) as number;
  expect(after - before).toBeGreaterThanOrEqual(17); // 2 s a 140 BPM = 18,7 semicorcheas
  expect(after - before).toBeLessThanOrEqual(22);
  // titulo -> menu -> JUGAR (boton en y=128..152 de la pantalla = y 88..112 del escenario)
  const tapAt = (x: number, y: number) => k(`(() => { const a = window.__kiddo; a.press(${x},${y}); a.step(1); a.release(${x},${y}); a.step(2); })()`);
  await tapAt(80, 100);
  expect(await k('window.__kiddo.state().state')).toBe('menu');
  await tapAt(80, 100);
  expect(await k('window.__kiddo.state().state')).toBe('hub');
  // en pausa la musica no avanza (queda congelada con el juego)
  await k('window.__kiddo.step(30)');
  await k('window.__kiddo.pause()');
  const p0 = (await k('window.__kiddo.audio().step')) as number;
  await k('window.__kiddo.step(120)');
  expect(await k('window.__kiddo.audio().step')).toBe(p0);
  await tapAt(80, 100);
  await k('window.__kiddo.step(60)');
  expect((await k('window.__kiddo.audio().step')) as number).toBeGreaterThan(p0);
});
