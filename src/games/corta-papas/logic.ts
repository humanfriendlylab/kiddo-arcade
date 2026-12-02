// Corta las papas (concepto M02 con papa) - logica pura.
// Cada tap hace un corte: la papa se divide en (cortes + 1) bastones y cada
// corte separa el baston de la izquierda. Completar los cortes antes del
// timeout gana; bonus por tiempo sobrante.
import type { Speed } from '../../engine/types';

/** Cortes necesarios por velocidad (ficha: 6 / 7 / 8). */
export const CUTS: Record<Speed, number> = { 0: 6, 1: 7, 2: 8 };

export interface CutState {
  need: number;
  done: number;
}

export function newCuts(speed: Speed): CutState {
  return { need: CUTS[speed], done: 0 };
}

/** Aplica un corte. Devuelve true si con este corte se completo la papa. */
export function cut(s: CutState): boolean {
  if (s.done >= s.need) return false;
  s.done++;
  return s.done === s.need;
}

export const isDone = (s: CutState) => s.done >= s.need;

/** Bonus 0..1 por tiempo sobrante al completar. */
export function timeBonus(t: number, totalMs: number): number {
  return Math.max(0, Math.min(1, 1 - t / totalMs));
}

export interface Piece {
  /** x izquierda relativa al centro de la papa entera. */
  x: number;
  w: number;
  /** borde izquierdo del recorte dentro de la papa original (0..width). */
  srcX: number;
  separated: boolean;
}

/**
 * Distribucion de los pedazos: (need+1) rebanadas iguales; las primeras `done`
 * ya estan separadas por `gap` px. El conjunto queda centrado en 0.
 */
export function pieces(s: CutState, width: number, gap: number): Piece[] {
  const n = s.need + 1;
  const out: Piece[] = [];
  const spread = s.done * gap;
  for (let k = 0; k < n; k++) {
    const x0 = Math.round((k * width) / n);
    const x1 = Math.round(((k + 1) * width) / n);
    out.push({ x: x0 + Math.min(k, s.done) * gap - width / 2 - spread / 2, w: x1 - x0, srcX: x0, separated: k < s.done || isDone(s) });
  }
  return out;
}

/** x (relativa al centro) de la proxima linea de corte, o null si ya no quedan. */
export function nextCutX(s: CutState, width: number, gap: number): number | null {
  if (isDone(s)) return null;
  const p = pieces(s, width, gap)[s.done + 1];
  return p.x;
}
