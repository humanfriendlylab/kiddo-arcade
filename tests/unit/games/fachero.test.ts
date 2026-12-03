import { describe, expect, it } from 'vitest';
import { GraphicStore, type GfxManifest, type GfxSpec } from '../../../src/assets/gfx';
import mod, { eyesOffset } from '../../../src/games/fachero';
import manifestJson from '../../../assets/graphics/games/fachero/manifest.json';
import {
  canGrab, clampStage, GLASSES_START, GRAB, judgeDrop, QUILLITO, SWAY, swayX, target, TOL,
} from '../../../src/games/fachero/logic';

const MPB = 60000 / 192;
const EYES = { x: 0, y: -53 };

/** Registro de graficos cargado con el manifiesto real del juego (sin navegador). */
function storeFromManifest(edit?: (q: GfxSpec) => void): GraphicStore {
  const m = structuredClone(manifestJson) as unknown as GfxManifest;
  const store = new GraphicStore();
  for (const s of m.assets) store.specs.set(s.id, s);
  if (edit) edit(store.specs.get('fachero/quillito')!);
  return store;
}

describe('fachero', () => {
  it('meta cumple el contrato', () => {
    expect(mod.meta).toMatchObject({ id: 'fachero', verb: 'PONELE LOS LENTES!', gesture: 'drag-drop', beats: 8, timeoutResult: 'lose' });
  });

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
    expect(target(2, (SWAY.periodBeats * MPB) / 4, MPB, EYES).x).toBeCloseTo(QUILLITO.x + SWAY.amp);
    expect(target(0, 500, MPB, EYES).x).toBe(QUILLITO.x);
  });

  it('el objetivo es el ancla de Quillito + el punto de los ojos', () => {
    expect(target(0, 0, MPB, EYES)).toEqual({ x: QUILLITO.x, y: QUILLITO.y - 53 });
    expect(target(0, 0, MPB, { x: 4, y: -60 })).toEqual({ x: QUILLITO.x + 4, y: QUILLITO.y - 60 });
  });

  it('el objetivo sale del punto "ojos" del manifiesto (relativo al ancla)', () => {
    const store = storeFromManifest();
    const q = store.specs.get('fachero/quillito')!;
    const [ox, oy] = q.points!.ojos;
    const e = eyesOffset(store);
    expect(e).toEqual({ x: ox - q.anchor![0], y: oy - q.anchor![1] });
    // el punto cae dentro del cuadro de Quillito
    expect(ox).toBeGreaterThanOrEqual(0);
    expect(ox).toBeLessThan(q.size[0]);
    expect(oy).toBeGreaterThanOrEqual(0);
    expect(oy).toBeLessThan(q.size[1]);
  });

  it('mover el punto "ojos" en el manifiesto mueve el objetivo de la logica (sin tocar codigo)', () => {
    const before = target(0, 0, MPB, eyesOffset(storeFromManifest()));
    const moved = storeFromManifest((q) => { q.points = { ...q.points, ojos: [q.points!.ojos[0] + 12, q.points!.ojos[1] - 9] }; });
    const after = target(0, 0, MPB, eyesOffset(moved));
    expect(after).toEqual({ x: before.x + 12, y: before.y - 9 });
    // soltar en el objetivo viejo ya no encaja; en el nuevo, si
    expect(judgeDrop(before, after, TOL[0]).fits).toBe(false);
    expect(judgeDrop(after, after, TOL[0]).fits).toBe(true);
  });

  it('el objetivo del manifiesto queda lejos de los lentes, fuera de la consigna y dentro del escenario', () => {
    const t = target(0, 0, MPB, eyesOffset(storeFromManifest()));
    expect(judgeDrop(GLASSES_START, t, TOL[0]).fits).toBe(false);
    expect(t.y).toBeGreaterThan(70); // la consigna tapa y≈10–70 en el primer beat
    expect(t.y).toBeLessThan(GLASSES_START.y - GRAB.hh);
    expect(t.x - SWAY.amp).toBeGreaterThan(0);
    expect(t.x + SWAY.amp).toBeLessThan(160);
  });

  it('area tactil de los lentes generosa (>= 24 px)', () => {
    expect(GRAB.hw).toBeGreaterThanOrEqual(24);
    expect(GRAB.hh * 2).toBeGreaterThanOrEqual(24);
    const g = GLASSES_START;
    expect(canGrab(g, g.x + 24, g.y - 12)).toBe(true);
    expect(canGrab(g, g.x, g.y - 40)).toBe(false);
  });

  it('los lentes empiezan lejos del objetivo y dentro del escenario', () => {
    expect(judgeDrop(GLASSES_START, target(0, 0, MPB, EYES), TOL[0]).fits).toBe(false);
    expect(GLASSES_START.y).toBeLessThan(240);
  });

  it('clampStage mantiene los lentes en el escenario', () => {
    expect(clampStage({ x: -5, y: 300 }, 160, 240)).toEqual({ x: 0, y: 240 });
  });
});
