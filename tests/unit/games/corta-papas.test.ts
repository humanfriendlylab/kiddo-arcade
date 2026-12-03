import { describe, expect, it } from 'vitest';
import manifest from '../../../assets/graphics/games/corta-papas/manifest.json';
import {
  BONUS_EXTRA_POTATOES, CUT_X, CUTS_PER_POTATO, Cutter, GOAL, POTATO_W, STICK_GAP, STICKS_PER_POTATO, nextCutX, stickOffset, stickSpan,
} from '../../../src/games/corta-papas/logic';
import mod from '../../../src/games/corta-papas';

describe('corta-papas: contrato y parametros', () => {
  it('meta cumple el contrato', () => {
    expect(mod.meta).toMatchObject({ id: 'corta-papas', verb: 'CORTALAS!', gesture: 'tap-repeat', beats: 8, timeoutResult: 'lose' });
  });

  it('4 cortes = 5 bastones; meta 2 / 2 / 3 papas', () => {
    expect(CUTS_PER_POTATO).toBe(4);
    expect(STICKS_PER_POTATO).toBe(5);
    expect(GOAL).toEqual({ 0: 2, 1: 2, 2: 3 });
  });

  it.each([0, 1, 2] as const)('vel %i: la meta entra en 8 beats con un ritmo humano (<= 6 toques/s, arrancando en el beat 1)', (speed) => {
    const mpb = 60000 / [140, 160, 192][speed];
    const taps = GOAL[speed] * CUTS_PER_POTATO;
    expect(taps / ((7 * mpb) / 1000)).toBeLessThanOrEqual(6);
  });
});

describe('corta-papas: cortes sin tope', () => {
  it('cada toque cuenta: no hay maximo de cortes', () => {
    const c = new Cutter(0);
    for (let i = 0; i < 200; i++) c.chop(i * 10);
    expect(c.cuts).toBe(200);
    expect(c.completed).toBe(50);
    expect(c.cutT).toHaveLength(200);
    expect(c.doneT).toHaveLength(50);
  });

  it('una papa se completa cada 4 cortes y la siguiente arranca en 0', () => {
    const c = new Cutter(1);
    const done = [1, 2, 3, 4, 5, 6, 7, 8].map((i) => c.chop(i));
    expect(done).toEqual([false, false, false, true, false, false, false, true]);
    expect(c.doneT).toEqual([4, 8]);
    expect(c.onPotato).toBe(0);
    c.chop(9);
    expect(c.onPotato).toBe(1);
    expect(c.completed).toBe(2);
  });

  it('varios cortes en el mismo instante cuentan todos', () => {
    const c = new Cutter(2);
    for (let i = 0; i < 6; i++) c.chop(500);
    expect(c.cuts).toBe(6);
    expect(c.completed).toBe(1);
    expect(c.onPotato).toBe(2);
  });
});

describe('corta-papas: juicio al final', () => {
  it.each([0, 1, 2] as const)('vel %i: pierde con una papa menos que la meta aunque falte un solo corte', (speed) => {
    const c = new Cutter(speed);
    for (let i = 0; i < GOAL[speed] * CUTS_PER_POTATO - 1; i++) c.chop(i);
    expect(c.goalMet).toBe(false);
    expect(c.judge()).toEqual({ result: 'lose', bonus01: 0 });
    c.chop(999);
    expect(c.goalMet).toBe(true);
    expect(c.judge()).toEqual({ result: 'win', bonus01: 0 });
  });

  it('el bonus crece con los cortes de mas y topea en 2 papas extra', () => {
    const c = new Cutter(0);
    for (let i = 0; i < 2 * CUTS_PER_POTATO + 4; i++) c.chop(i);
    expect(c.judge().bonus01).toBeCloseTo(4 / (BONUS_EXTRA_POTATOES * CUTS_PER_POTATO));
    for (let i = 0; i < 40; i++) c.chop(100 + i);
    expect(c.judge().bonus01).toBe(1);
  });
});

describe('corta-papas: geometria de los bastones', () => {
  it('los 5 tramos cubren la papa sin huecos, de la punta derecha a la mano', () => {
    const spans = [0, 1, 2, 3, 4].map(stickSpan);
    expect(spans[0]).toEqual([CUT_X[0], POTATO_W]);
    expect(spans[4]).toEqual([0, CUT_X[3]]);
    for (let i = 1; i < 5; i++) expect(spans[i][1]).toBe(spans[i - 1][0]);
    expect(spans.reduce((a, [x0, x1]) => a + x1 - x0, 0)).toBe(POTATO_W);
    expect([...CUT_X]).toEqual([...CUT_X].sort((a, b) => b - a));
  });

  it('los bastones sueltos quedan separados por el mismo hueco', () => {
    for (let cuts = 1; cuts <= CUTS_PER_POTATO; cuts++) {
      const free = cuts >= CUTS_PER_POTATO ? STICKS_PER_POTATO : cuts + 1; // + la papa que queda
      for (let i = 1; i < free; i++) {
        const right = stickSpan(i - 1)[0] + stickOffset(i - 1, cuts);
        const left = stickSpan(i)[1] + stickOffset(i, cuts);
        expect(right - left).toBe(STICK_GAP);
      }
    }
    expect(stickOffset(2, 1)).toBe(0); // todavia pegado a la papa
  });

  it('el cuchillo apunta al proximo corte de la papa actual', () => {
    expect([0, 1, 2, 3].map(nextCutX)).toEqual([...CUT_X]);
    expect(nextCutX(4)).toBe(CUT_X[0]);
  });

  it('los puntos del manifiesto coinciden con la logica (la diseñadora dibuja sobre esos cortes)', () => {
    const m = manifest as { assets: { id: string; anchor: number[]; frames?: number; points?: Record<string, number[]> }[] };
    const papa = m.assets.find((a) => a.id === 'corta-papas/papa')!;
    const ax = papa.anchor[0];
    CUT_X.forEach((x, i) => expect(papa.points![`corte-${i + 1}`][0] - ax).toBe(x));
    expect(papa.frames).toBe(CUTS_PER_POTATO);
    expect(m.assets.find((a) => a.id === 'corta-papas/bandeja')!.frames).toBeGreaterThanOrEqual(GOAL[2] + 1);
  });
});
