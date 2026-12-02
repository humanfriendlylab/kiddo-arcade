import { describe, expect, it } from 'vitest';
import { Rng } from '../../../src/engine/rng';
import { CENTER_BEATS, WINDOW_BEATS, doneness, judge, liftsBasket, makeWindow, resultLabel } from '../../../src/games/en-su-punto/logic';
import mod from '../../../src/games/en-su-punto';

const MPB = { 0: 60000 / 140, 1: 60000 / 160, 2: 60000 / 192 } as const;

describe('en-su-punto', () => {
  it('meta cumple el contrato', () => {
    expect(mod.meta).toMatchObject({ id: 'en-su-punto', verb: 'SACALAS!', gesture: 'swipe', beats: 8, timeoutResult: 'lose' });
  });

  it('solo el swipe hacia arriba saca la canasta', () => {
    expect(liftsBasket('up')).toBe(true);
    for (const d of ['down', 'left', 'right'] as const) expect(liftsBasket(d)).toBe(false);
  });

  it.each([0, 1, 2] as const)('vel %i: ventana igual a Vuelta Justa y dentro del juego', (speed) => {
    for (let seed = 1; seed < 40; seed++) {
      const w = makeWindow(new Rng(seed), speed, MPB[speed]);
      expect(w.end - w.start).toBeCloseTo(WINDOW_BEATS[speed] * MPB[speed], 6);
      expect(w.center / MPB[speed]).toBeGreaterThanOrEqual(CENTER_BEATS[0]);
      expect(w.center / MPB[speed]).toBeLessThanOrEqual(CENTER_BEATS[1]);
      expect(w.end).toBeLessThan(8 * MPB[speed]); // se queman antes del timeout
      expect(w.start).toBeGreaterThan(MPB[speed]); // despues de la consigna
    }
  });

  it('claras -> doradas -> quemadas, bonus maximo en el centro', () => {
    const w = makeWindow(new Rng(3), 0, MPB[0]);
    expect(doneness(w.start - 1, w)).toBe('raw');
    expect(judge(w.start - 1, w)).toEqual({ kind: 'raw', bonus01: 0 });
    expect(judge(w.center, w)).toEqual({ kind: 'golden', bonus01: 1 });
    expect(judge(w.start, w).kind).toBe('golden');
    expect(judge(w.end + 1, w)).toEqual({ kind: 'burnt', bonus01: 0 });
  });

  it('microcopy por resultado', () => {
    expect(resultLabel('golden')).toBe('EN SU PUNTO!');
    expect(resultLabel('raw')).toBe('CRUDAS');
    expect(resultLabel('burnt')).toBe('QUEMADAS');
  });
});
