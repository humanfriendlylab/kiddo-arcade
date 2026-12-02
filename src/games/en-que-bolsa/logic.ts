// ¿En qué bolsa? (M09) - logica pura.
// Se ven las 3 burgers en orden aleatorio; al terminar el revelado las bolsas
// las tapan (nunca se mezclan) y el ticket pide una. Primer tap a una bolsa:
// correcta gana (bonus por rapidez), incorrecta pierde. Los taps durante el
// revelado se ignoran. El timeout pierde (meta.timeoutResult).
import type { Rng } from '../../engine/rng';
import type { Speed } from '../../engine/types';

export const BURGERS = ['CHEESE', 'MELVIN', 'PARK'] as const;
export type Burger = (typeof BURGERS)[number];

/** Duracion del revelado en beats; empieza cuando termina la consigna. */
export const REVEAL_BEATS: Record<Speed, number> = { 0: 2, 1: 1.75, 2: 1.5 };
export const REVEAL_START_BEATS = 1;

export function revealEndMs(speed: Speed, msPerBeat: number): number {
  return (REVEAL_START_BEATS + REVEAL_BEATS[speed]) * msPerBeat;
}

/** Lugares de las bolsas (fijos). */
export const BAG_W = 50;
export const BAG_TOP = 124;
export const BAG_BOTTOM = 214;
export const BAG_X = [0, 1, 2].map((i) => 4 + i * (BAG_W + 3));
export const BAG_CX = BAG_X.map((x) => x + BAG_W / 2);

export function bagAt(x: number, y: number): number | null {
  if (y < BAG_TOP || y >= BAG_BOTTOM) return null;
  for (let i = 0; i < 3; i++) if (x >= BAG_X[i] && x < BAG_X[i] + BAG_W) return i;
  return null;
}

export interface Round {
  /** burger en cada bolsa (izquierda a derecha) */
  layout: Burger[];
  asked: Burger;
}

export function makeRound(rng: Rng): Round {
  const layout = [...BURGERS] as Burger[];
  for (let i = layout.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    [layout[i], layout[j]] = [layout[j], layout[i]];
  }
  return { layout, asked: rng.pick(BURGERS) };
}

export function answerIndex(r: Round): number {
  return r.layout.indexOf(r.asked);
}

export type Pick = 'ignored' | 'win' | 'lose';

/** Evalua un tap a la bolsa `bag` en el instante t. */
export function pickBag(r: Round, bag: number, t: number, revealEnd: number): Pick {
  if (t < revealEnd) return 'ignored';
  return bag === answerIndex(r) ? 'win' : 'lose';
}

/** Bonus por velocidad de respuesta: 1 al cerrarse las bolsas, 0 al final. */
export function speedBonus(t: number, revealEnd: number, totalMs: number): number {
  return Math.max(0, Math.min(1, 1 - (t - revealEnd) / (totalMs - revealEnd)));
}
