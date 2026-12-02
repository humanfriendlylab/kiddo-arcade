import { describe, expect, it } from 'vitest';
import { CUTS, cut, isDone, newCuts, nextCutX, pieces, timeBonus } from '../../../src/games/corta-papas/logic';
import mod from '../../../src/games/corta-papas';

describe('corta-papas', () => {
  it('meta cumple el contrato', () => {
    expect(mod.meta).toMatchObject({ id: 'corta-papas', verb: 'CORTALAS!', gesture: 'tap-repeat', beats: 8, timeoutResult: 'lose' });
  });

  it('cortes por velocidad: 6 / 7 / 8', () => {
    expect(CUTS).toEqual({ 0: 6, 1: 7, 2: 8 });
    expect(newCuts(2)).toEqual({ need: 8, done: 0 });
  });

  it.each([0, 1, 2] as const)('vel %i: gana justo en el ultimo corte y no cuenta cortes de mas', (speed) => {
    const s = newCuts(speed);
    for (let i = 1; i < CUTS[speed]; i++) {
      expect(cut(s)).toBe(false);
      expect(isDone(s)).toBe(false);
    }
    expect(cut(s)).toBe(true);
    expect(isDone(s)).toBe(true);
    expect(cut(s)).toBe(false);
    expect(s.done).toBe(CUTS[speed]);
  });

  it('cada corte separa un baston y la papa queda centrada', () => {
    const s = newCuts(0);
    let ps = pieces(s, 112, 4);
    expect(ps).toHaveLength(7);
    expect(ps.reduce((a, p) => a + p.w, 0)).toBe(112);
    expect(ps.every((p) => !p.separated)).toBe(true);
    expect(ps[0].x).toBe(-56);
    const x0 = nextCutX(s, 112, 4)!;
    cut(s);
    ps = pieces(s, 112, 4);
    expect(ps.filter((p) => p.separated)).toHaveLength(1);
    expect(ps[1].x - (ps[0].x + ps[0].w)).toBe(4); // hueco del corte
    expect(ps[0].x + ps[6].x + ps[6].w).toBeCloseTo(0, 6); // centrado
    expect(nextCutX(s, 112, 4)).not.toBe(x0);
    while (!isDone(s)) cut(s);
    expect(pieces(s, 112, 4).every((p) => p.separated)).toBe(true);
    expect(nextCutX(s, 112, 4)).toBeNull();
  });

  it('bonus por tiempo sobrante', () => {
    expect(timeBonus(0, 3000)).toBe(1);
    expect(timeBonus(1500, 3000)).toBe(0.5);
    expect(timeBonus(4000, 3000)).toBe(0);
  });
});
