import { expect, test, type Page } from '@playwright/test';
import { k } from './helpers';

type Tut = { lesson: number; phase: string; page: number; pages: number; game: string | null; result: string | null; choices: boolean };
const tut = (page: Page) => page.evaluate(() => (window as any).__kiddo.state().tutorial) as Promise<Tut | null>;
/** Toque en coordenadas del escenario (la pantalla corre 10,40). */
const tap = async (page: Page, x: number, y: number) => {
  await k.press(page, x, y);
  await k.step(page, 1);
  await k.release(page, x, y);
  await k.step(page, 2);
};
/** Botones del tutorial en coordenadas del escenario (pantalla de 180x320). */
const BTN = { help: [37, 260], skip: [114, 260], choice0: [112, 229], choice1: [112, 260] } as const;

async function toTutorial(page: Page) {
  await k.open(page, 'seed=5');
  await tap(page, 80, 120); // encender
  await page.waitForFunction(() => { const a = (window as any).__kiddo; a.step(5); return a.state().state === 'title'; }, null, { polling: 20, timeout: 30000 });
  await k.step(page, 120);
  await tap(page, 80, 100); // titulo -> menu
  await k.step(page, 60);
  await tap(page, 110, 171); // Como jugar (tercer boton)
  expect((await k.state(page)).state).toBe('tutorial');
}

/** Toca el escenario hasta que termine de hablar y arranque la practica. */
async function talkThrough(page: Page) {
  for (let i = 0; i < 40; i++) {
    const t = await tut(page);
    if (t?.phase !== 'talk') return;
    await tap(page, 80, 100);
    await k.step(page, 4);
  }
  throw new Error('no termino de hablar');
}

test('cómo jugar: Kiddito explica, se practica sin reloj, otra vez y siguiente', async ({ page }) => {
  await toTutorial(page);
  let t = await tut(page);
  expect(t).toMatchObject({ lesson: 0, phase: 'talk', page: 0, game: 'al-palito' });
  expect(t!.pages).toBeGreaterThan(3); // saludo + explicacion
  await talkThrough(page);
  expect((await tut(page))!.phase).toBe('play');
  // sin reloj: 10 s despues sigue la practica (en la partida el pedido dura 3,4 s)
  await k.step(page, 600);
  t = await tut(page);
  expect(t).toMatchObject({ phase: 'play', result: null });
  // tres tiros terminan la practica y Kiddito comenta
  for (let i = 0; i < 12 && !(await tut(page))!.result; i++) { await tap(page, 80, 150); await k.step(page, 90); }
  expect((await tut(page))!.result).not.toBeNull();
  await page.waitForFunction(() => { const a = (window as any).__kiddo; a.step(2); return a.state().tutorial.phase === 'react'; }, null, { polling: 20 });
  for (let i = 0; i < 10 && !(await tut(page))!.choices; i++) { await tap(page, 80, 100); await k.step(page, 10); }
  expect((await tut(page))!.choices).toBe(true);
  // Otra vez: misma leccion, practica nueva
  await tap(page, ...BTN.choice0);
  expect(await tut(page)).toMatchObject({ lesson: 0, phase: 'play', result: null });
  // Siguiente durante la practica: pasa a la leccion 2
  await k.step(page, 30);
  await tap(page, ...BTN.skip);
  expect(await tut(page)).toMatchObject({ lesson: 1, phase: 'talk', game: 'sale-esa' });
  // Ayuda: vuelve a explicar la leccion
  await talkThrough(page);
  await tap(page, ...BTN.help);
  expect(await tut(page)).toMatchObject({ lesson: 1, phase: 'talk', page: 0 });
});

test('cómo jugar: pausa y vuelta al menú', async ({ page }) => {
  await toTutorial(page);
  await talkThrough(page);
  await page.evaluate(() => (window as any).__kiddo.pause());
  expect((await k.state(page)).state).toBe('pause');
  await k.press(page, 80, 138); // Menú
  await k.step(page, 2);
  const s = await k.state(page);
  expect(s.state).toBe('menu');
  expect(s.tutorial).toBeNull();
});

test('cómo jugar: al final Kiddito cierra y Jugar arranca la partida', async ({ page }) => {
  await toTutorial(page);
  for (let l = 0; l < 10; l++) {
    await talkThrough(page);
    expect((await tut(page))!.lesson).toBe(l);
    await tap(page, ...BTN.skip);
  }
  expect((await tut(page))!.phase).toBe('outro');
  for (let i = 0; i < 12 && !(await tut(page))!.choices; i++) { await tap(page, 80, 100); await k.step(page, 10); }
  await tap(page, ...BTN.choice0); // Jugar
  expect((await k.state(page)).state).toBe('hub');
});
