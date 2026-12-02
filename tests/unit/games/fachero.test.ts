import { describe, expect, it } from 'vitest';
import {
  canGrab, clampStage, GLASSES_START, GRAB, judgeDrop, KIDDITO, SWAY, swayX, target, TOL,
} from '../../../src/games/fachero/logic';

const MPB = 60000 / 192;

describe('fachero', () => {
  it('tolerancia 12 / 10 / 8 px', () => {
    expect(TOL).toEqual({ 0: 12, 1: 10, 2: 8 });
  });

  it('encaja dentro de la tolerancia, con bonus por precision', () => {
    const t = { x: 80, y: 112 };
    expect(judgeDrop({ x: 80, y: 112 }, t, 8)).toMatchObject({ fits: true, bonus01: 1 });
    const edge = judgeDrop({ x: 88, y: 112 }, t, 8);
    expect(edge.fits).toBe(true);
    expect(edge.bonus01).toBe(0);
    expect(judgeDrop({ x: 89, y: 112 }, t, 8).fits).toBe(false);
    expect(judgeDrop({ x: 89, y: 112 }, t, 12).fits).toBe(true);
    expect(judgeDrop({ x: 80, y: 150 }, t, 12)).toMatchObject({ fits: false, bonus01: 0 });
  });

  it('solo se balancea en velocidad 2, suave y periodico', () => {
    for (const t of [0, 100, 400, 900]) {
      expect(swayX(0, t, MPB)).toBe(0);
      expect(swayX(1, t, MPB)).toBe(0);
      expect(Math.abs(swayX(2, t, MPB))).toBeLessThanOrEqual(SWAY.amp);
    }
    expect(swayX(2, (SWAY.periodBeats * MPB) / 4, MPB)).toBeCloseTo(SWAY.amp);
    expect(target(2, (SWAY.periodBeats * MPB) / 4, MPB).x).toBeCloseTo(KIDDITO.x + SWAY.amp);
    expect(target(0, 500, MPB).x).toBe(KIDDITO.x);
  });

  it('area tactil de los lentes generosa (>= 24 px)', () => {
    expect(GRAB.hw).toBeGreaterThanOrEqual(24);
    expect(GRAB.hh * 2).toBeGreaterThanOrEqual(24);
    const g = GLASSES_START;
    expect(canGrab(g, g.x + 24, g.y - 12)).toBe(true);
    expect(canGrab(g, g.x, g.y - 40)).toBe(false);
  });

  it('los lentes empiezan lejos del objetivo y dentro del escenario', () => {
    expect(judgeDrop(GLASSES_START, target(0, 0, MPB), TOL[0]).fits).toBe(false);
    expect(GLASSES_START.y).toBeLessThan(240);
  });

  it('clampStage mantiene los lentes en el escenario', () => {
    expect(clampStage({ x: -5, y: 300 }, 160, 240)).toEqual({ x: 0, y: 240 });
  });
});
