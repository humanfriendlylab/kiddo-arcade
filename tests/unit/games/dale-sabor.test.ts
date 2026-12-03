import { describe, expect, it } from 'vitest';
import type { GfxManifest } from '../../../src/assets/gfx';
import { BANDS, PASS_GAIN, X_MAX, X_MIN, ZONES, ZONE_W, clampX, evenness, sprinkle, status, zoneAt, zoneLevel } from '../../../src/games/dale-sabor/logic';
import mod, { coneX } from '../../../src/games/dale-sabor';
import manifestJson from '../../../assets/graphics/games/dale-sabor/manifest.json';

const manifest = manifestJson as unknown as GfxManifest;
const spec = (id: string) => manifest.assets.find((a) => a.id === id)!;

/** Simula pasadas completas de borde a borde (ida o vuelta = 1 pasada). */
function passes(n: number): number[] {
  const cov = [0, 0, 0];
  let x = X_MIN;
  for (let i = 0; i < n; i++) {
    const nx = x === X_MIN ? X_MAX : X_MIN;
    sprinkle(cov, x, nx);
    x = nx;
  }
  return cov;
}

describe('dale-sabor', () => {
  it('meta cumple el contrato', () => {
    expect(mod.meta).toMatchObject({ id: 'dale-sabor', verb: 'SAZONÁ!', gesture: 'drag-x', beats: 8, timeoutResult: 'lose' });
  });

  it('bandas por velocidad: 40-90 / 45-85 / 50-80', () => {
    expect(BANDS).toEqual({ 0: [40, 90], 1: [45, 85], 2: [50, 80] });
  });

  it('la sal es proporcional a la distancia recorrida sobre cada zona', () => {
    const cov = [0, 0, 0];
    const add = sprinkle(cov, 20, 40); // 20 px dentro de la zona 0
    expect(add[0]).toBeCloseTo((20 * PASS_GAIN) / 44, 6);
    expect(add[1]).toBe(0);
    sprinkle(cov, 40, 20); // la vuelta suma igual
    expect(cov[0]).toBeCloseTo((40 * PASS_GAIN) / 44, 6);
    const gap = [0, 0, 0];
    sprinkle(gap, 53, 57); // entre conos no suma
    expect(gap).toEqual([0, 0, 0]);
    sprinkle(gap, 30, 30); // quieto no suma
    expect(gap).toEqual([0, 0, 0]);
  });

  it('una pasada completa suma PASS_GAIN a cada zona', () => {
    for (const c of passes(1)) expect(c).toBeCloseTo(PASS_GAIN, 6);
  });

  it.each([0, 1, 2] as const)('vel %i: el minimo llega entre 2 y 3 pasadas, sin pasar el maximo', (speed) => {
    const band = BANDS[speed];
    expect(status(passes(1), band)).toBe('pending');
    expect(status(passes(3), band)).toBe('done');
    const needed = band[0] / PASS_GAIN;
    expect(needed).toBeGreaterThanOrEqual(2);
    expect(needed).toBeLessThanOrEqual(3);
    // pasadas parejas: recien se pasa del maximo despues de 4 pasadas
    expect(status(passes(4), band)).not.toBe('over');
    expect(status(passes(5), band)).toBe('over');
  });

  it('una zona sobre el maximo pierde aunque las otras esten bajas', () => {
    expect(status([91, 0, 0], BANDS[0])).toBe('over');
    expect(status([81, 50, 50], BANDS[2])).toBe('over');
    expect(status([50, 50, 49], BANDS[2])).toBe('pending');
    expect(status([50, 80, 60], BANDS[2])).toBe('done');
    expect(zoneLevel(10, BANDS[0])).toBe('low');
    expect(zoneLevel(60, BANDS[0])).toBe('ok');
    expect(zoneLevel(95, BANDS[0])).toBe('over');
  });

  it('zonas, recorrido y bonus por uniformidad', () => {
    expect(ZONES.map(([a, b]) => b - a)).toEqual([44, 44, 44]);
    expect(zoneAt(30)).toBe(0);
    expect(zoneAt(80)).toBe(1);
    expect(zoneAt(55)).toBe(-1);
    expect(clampX(-10)).toBe(X_MIN);
    expect(clampX(500)).toBe(X_MAX);
    expect(evenness([50, 50, 50], BANDS[0])).toBe(1);
    expect(evenness([40, 65, 90], BANDS[0])).toBe(0);
  });

  it('el cono se ve exactamente sobre su zona de juego: mismo ancho y misma posicion', () => {
    const cono = spec('dale-sabor/cono');
    expect(cono.size[0]).toBe(ZONE_W);
    expect(cono.anchor![0]).toBe(ZONE_W / 2);
    ZONES.forEach(([a, b], i) => {
      expect(b - a).toBe(ZONE_W);
      // el cuadro se dibuja con su ancla en coneX(i): ocupa [a, b) del escenario
      const left = coneX(i) - cono.anchor![0];
      expect([left, left + cono.size[0]]).toEqual([a, b]);
    });
    expect(cono.frameNames).toEqual(['cono', 'zona-sal']);
  });

  it('recursos del manifiesto: fondo opaco 160x240, salero con sus estados', () => {
    expect(spec('dale-sabor/fondo')).toMatchObject({ size: [160, 240], alpha: 'opaque' });
    expect(spec('dale-sabor/salero').frameNames).toEqual(['quieto', 'agarrado', 'agitando']);
    expect(spec('dale-sabor/sal-desbordada')).toBeTruthy();
  });
});
