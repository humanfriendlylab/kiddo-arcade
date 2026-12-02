import { describe, expect, it } from 'vitest';
import { Rng } from '../../../src/engine/rng';
import type { Speed } from '../../../src/engine/types';
import {
  AMPLITUDE, MAX_MISSES, PERIOD_BEATS, RingToss, STICK_OFFSET, TOL_PX, judgeDrop, makeSwing, ringX, type Swing,
} from '../../../src/games/al-palito/logic';

const MPB: Record<Speed, number> = { 0: 60000 / 140, 1: 60000 / 160, 2: 60000 / 192 };
const SPEEDS: Speed[] = [0, 1, 2];
const swing = (over: Partial<Swing> = {}): Swing => ({ cx: 80, amp: AMPLITUDE, periodMs: 1000, phase: 0, stickX: 80, tol: 10, ...over });

describe('al-palito: parametros', () => {
  it('tolerancia 14/12/10 px y periodo 3/2,75/2,5 beats (recalibrado 2/12)', () => {
    expect(TOL_PX).toEqual({ 0: 14, 1: 12, 2: 10 });
    expect(PERIOD_BEATS).toEqual({ 0: 3, 1: 2.75, 2: 2.5 });
    expect(MAX_MISSES).toBe(2);
  });

  it.each(SPEEDS)('vel %i: la pasada mas rapida por el palillo deja al menos 90 ms para tocar', (s) => {
    const w = makeSwing(new Rng(1), s, MPB[s], 160);
    const vMax = (w.amp * 2 * Math.PI) / w.periodMs; // px/ms en el centro
    expect((2 * w.tol) / vMax).toBeGreaterThanOrEqual(90);
  });

  it.each(SPEEDS)('vel %i: swing determinista por semilla, palillo corrido del centro', (s) => {
    for (let seed = 1; seed < 40; seed++) {
      const a = makeSwing(new Rng(seed), s, MPB[s], 160);
      expect(a).toEqual(makeSwing(new Rng(seed), s, MPB[s], 160));
      expect(a.tol).toBe(TOL_PX[s]);
      expect(a.periodMs).toBeCloseTo(PERIOD_BEATS[s] * MPB[s]);
      const off = Math.abs(a.stickX - 80);
      expect(off).toBeGreaterThanOrEqual(STICK_OFFSET[0]);
      expect(off).toBeLessThanOrEqual(STICK_OFFSET[1]);
    }
  });

  it('el palillo siempre queda dentro del recorrido del aro', () => {
    expect(STICK_OFFSET[1] + 2).toBeLessThan(AMPLITUDE);
  });
});

describe('al-palito: oscilacion sinusoidal', () => {
  it('periodo completo y amplitud', () => {
    const s = swing({ phase: 0.7 });
    expect(ringX(250, s)).toBeCloseTo(ringX(1250, s));
    const xs = Array.from({ length: 1000 }, (_, i) => ringX(i, s));
    expect(Math.max(...xs)).toBeCloseTo(80 + AMPLITUDE, 1);
    expect(Math.min(...xs)).toBeCloseTo(80 - AMPLITUDE, 1);
  });
});

describe('al-palito: juicio', () => {
  it('dentro de la tolerancia entra; bonus por alineacion', () => {
    const s = swing({ stickX: 70, tol: 8 });
    expect(judgeDrop(70, s)).toEqual({ hit: true, dx: 0, bonus01: 1 });
    expect(judgeDrop(78, s).hit).toBe(true);
    expect(judgeDrop(66, s).bonus01).toBeCloseTo(0.5);
    expect(judgeDrop(78.1, s).hit).toBe(false);
    expect(judgeDrop(61.9, s).bonus01).toBe(0);
  });

  it('acierto: gana al aterrizar, no antes', () => {
    const s = swing({ phase: 0, stickX: 80 }); // en t=0 el aro esta en x=80
    const toss = new RingToss(s, 170);
    expect(toss.drop(0)).toBe(true);
    expect(toss.drop(10)).toBe(false); // ya esta cayendo
    expect(toss.update(169)).toBeNull();
    expect(toss.update(170)).toBe('hit');
    expect(toss.outcome).toBe('hit');
    expect(toss.bonus01).toBeCloseTo(1);
  });

  it('dos fallos pierde; despues del primero vuelve a oscilar', () => {
    const s = swing({ phase: Math.PI / 2, stickX: 80 }); // en t=0 x=112: lejos
    const toss = new RingToss(s, 170);
    toss.drop(0);
    expect(toss.update(170)).toBe('miss');
    expect(toss.misses).toBe(1);
    expect(toss.fall).toBeNull();
    expect(toss.drop(1000)).toBe(true); // periodo 1000: de nuevo en x=112
    expect(toss.update(1170)).toBe('lose');
    expect(toss.outcome).toBe('lose');
    expect(toss.drop(2000)).toBe(false);
  });

  it('timeout: sin aro en el aire pierde; con acierto en el aire gana', () => {
    const a = new RingToss(swing(), 170);
    expect(a.timeout()).toBe('lose');
    const b = new RingToss(swing({ phase: 0 }), 170);
    b.drop(0);
    expect(b.timeout()).toBe('hit');
    const c = new RingToss(swing({ phase: Math.PI / 2 }), 170);
    c.drop(0);
    expect(c.timeout()).toBe('lose');
  });
});
