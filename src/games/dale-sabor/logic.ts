// Dale sabor (M11) - logica pura.
// Un salero se arrastra en horizontal sobre 3 conos de papas. Solo emite
// condimento MIENTRAS SE MUEVE: cada zona recibe cobertura proporcional a la
// distancia horizontal recorrida por el salero sobre ella.
// Gana apenas las 3 zonas llegan al minimo de la banda sin que ninguna pase el
// maximo. Una zona sobre el maximo pierde al instante; cobertura incompleta al
// timeout pierde.
import type { Speed } from '../../engine/types';

/** Banda de cobertura valida [min, max] en % por velocidad (ficha: 40-90 / 45-85 / 50-80). */
export const BANDS: Record<Speed, [number, number]> = { 0: [40, 90], 1: [45, 85], 2: [50, 80] };

/** Zonas horizontales [x0, x1) de los conos, en px del escenario (160 de ancho). */
export const ZONES: readonly [number, number][] = [[8, 52], [58, 102], [108, 152]];
export const ZONE_W = 44;

/** Recorrido posible del salero. */
export const X_MIN = 8;
export const X_MAX = 152;

/**
 * Calibracion: una pasada completa de borde a borde suma PASS_GAIN % a cada zona.
 * Con 20 % el minimo se alcanza en 2 / 2,25 / 2,5 pasadas y el maximo parejo
 * recien en 4,5 / 4,25 / 4: hay margen para errar, pero insistir sobre un solo
 * cono lo satura en 4-5 vaivenes cortos.
 */
export const PASS_GAIN = 20;
export const RATE = PASS_GAIN / ZONE_W; // % por px recorrido

const EPS = 1e-6;

export const clampX = (x: number) => Math.max(X_MIN, Math.min(X_MAX, x));

/** Zona bajo x, o -1 si cae entre conos. */
export function zoneAt(x: number): number {
  return ZONES.findIndex(([a, b]) => x >= a && x < b);
}

/** Suma cobertura por el tramo horizontal xa -> xb (en cualquier sentido). Devuelve lo sumado por zona. */
export function sprinkle(cov: number[], xa: number, xb: number): number[] {
  const lo = Math.min(xa, xb), hi = Math.max(xa, xb);
  return ZONES.map(([a, b], i) => {
    const overlap = Math.max(0, Math.min(hi, b) - Math.max(lo, a));
    const add = overlap * RATE;
    cov[i] += add;
    return add;
  });
}

export type Status = 'pending' | 'done' | 'over';

export function status(cov: readonly number[], band: readonly [number, number]): Status {
  if (cov.some((c) => c > band[1] + EPS)) return 'over';
  if (cov.every((c) => c >= band[0] - EPS)) return 'done';
  return 'pending';
}

/** Estado de una zona para colorear su barra. */
export function zoneLevel(c: number, band: readonly [number, number]): 'low' | 'ok' | 'over' {
  return c > band[1] + EPS ? 'over' : c >= band[0] - EPS ? 'ok' : 'low';
}

/** Bonus 0..1 por uniformidad: 1 = las tres zonas iguales. */
export function evenness(cov: readonly number[], band: readonly [number, number]): number {
  const spread = Math.max(...cov) - Math.min(...cov);
  return Math.max(0, Math.min(1, 1 - spread / (band[1] - band[0])));
}
