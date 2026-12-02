import { describe, expect, it } from 'vitest';
import { BAND, BRIM, FLOW_PER_BEAT, Glass, flowPerMs, judgeRelease } from '../../../src/games/hasta-ahi/logic';
import type { Speed } from '../../../src/engine/types';

const MPB: Record<Speed, number> = { 0: 60000 / 140, 1: 60000 / 160, 2: 60000 / 192 };
const SPEEDS: Speed[] = [0, 1, 2];
/** ms de carga para llegar a un nivel. */
const msFor = (level: number, s: Speed) => level / flowPerMs(s, MPB[s]);

describe('hasta-ahi: parametros por velocidad', () => {
  it('flujo 16 % por beat y banda 78-92 / 80-90 / 81-89 (recalibrado 2/12)', () => {
    expect(FLOW_PER_BEAT).toEqual({ 0: 16, 1: 16, 2: 16 });
    expect(BAND).toEqual({ 0: [78, 92], 1: [80, 90], 2: [81, 89] });
    for (const s of SPEEDS) expect(flowPerMs(s, MPB[s]) * MPB[s]).toBeCloseTo(FLOW_PER_BEAT[s]);
  });

  it.each(SPEEDS)('vel %i: la ventana para soltar dura al menos 150 ms (jugable)', (s) => {
    const [lo, hi] = BAND[s];
    expect(((hi - lo) / FLOW_PER_BEAT[s]) * MPB[s]).toBeGreaterThanOrEqual(150);
  });

  it.each(SPEEDS)('vel %i: llegar al 85 %% entra en los 8 beats aunque se empiece despues de la consigna', (s) => {
    expect(msFor(85, s) + MPB[s]).toBeLessThan(8 * MPB[s]);
  });
});

describe('hasta-ahi: juicio al soltar', () => {
  it.each(SPEEDS)('vel %i: bordes de la banda inclusivos', (s) => {
    const [lo, hi] = BAND[s];
    expect(judgeRelease(lo, s).kind).toBe('ok');
    expect(judgeRelease(hi, s).kind).toBe('ok');
    expect(judgeRelease(lo - 0.01, s).kind).toBe('short');
    expect(judgeRelease(hi + 0.01, s).kind).toBe('over');
  });

  it('bonus maximo en 85 % y 0 en los bordes', () => {
    expect(judgeRelease(85, 0).bonus01).toBe(1);
    expect(judgeRelease(78, 0).bonus01).toBeCloseTo(0);
    expect(judgeRelease(88.5, 0).bonus01).toBeCloseTo(0.5);
    expect(judgeRelease(70, 0).bonus01).toBe(0);
  });
});

describe('hasta-ahi: vaso', () => {
  it('gana soltando dentro de la banda', () => {
    const g = new Glass(0, MPB[0]);
    g.press(1000);
    expect(g.tick(1000 + msFor(50, 0))).toBeNull();
    expect(g.release(1000 + msFor(85, 0))).toBe('ok');
    expect(g.level).toBeCloseTo(85);
    expect(g.bonus01).toBeCloseTo(1);
  });

  it('soltar antes de la banda = corto; despues = se paso', () => {
    const a = new Glass(2, MPB[2]);
    a.press(0);
    expect(a.release(msFor(60, 2))).toBe('short');
    const b = new Glass(2, MPB[2]);
    b.press(0);
    expect(b.release(msFor(95, 2))).toBe('over');
  });

  it.each(SPEEDS)('vel %i: mantener hasta el 100 %% rebalsa al instante', (s) => {
    const g = new Glass(s, MPB[s]);
    g.press(500);
    expect(g.tick(500 + msFor(99.9, s))).toBeNull();
    expect(g.tick(500 + msFor(BRIM, s))).toBe('spill');
    expect(g.outcome).toBe('spill');
    expect(g.release(600 + msFor(BRIM, s))).toBeNull(); // ya termino
  });

  it('sin apretar o soltando sin haber apretado no evalua; timeout pierde', () => {
    const g = new Glass(0, MPB[0]);
    expect(g.release(100)).toBeNull();
    expect(g.tick(3000)).toBeNull();
    expect(g.levelAt(3000)).toBe(0);
    expect(g.timeout()).toBe('timeout');
  });

  it('una sola carga: un segundo press no reinicia el nivel', () => {
    const g = new Glass(1, MPB[1]);
    g.press(0);
    g.press(500);
    expect(g.levelAt(1000)).toBeCloseTo(1000 * flowPerMs(1, MPB[1]));
  });
});
