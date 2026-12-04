// En su punto (M08) - logica pura.
// La canasta empieza arriba con papas crudas. Swipe hacia abajo la baja al
// aceite; la coccion avanza SOLO mientras esta sumergida. Swipe hacia arriba la
// saca y se juzga el estado real de coccion en ese instante.
// No hay medidor ni cartel que diga cuando: la señal es la papa (5 estados de
// color) y el aceite (burbujeo fuerte al principio, que se calma cuando estan
// listas; humo si se pasan). El punto dorado cae al azar dentro de un rango para
// que haya que mirar, no contar.
import type { Dir } from '../../engine/input';
import type { Rng } from '../../engine/rng';
import type { Speed } from '../../engine/types';

export type FryState = 'cruda' | 'inicial' | 'intermedia' | 'dorada' | 'pasada';
export const FRY_STATES: readonly FryState[] = ['cruda', 'inicial', 'intermedia', 'dorada', 'pasada'];
export type Outcome = 'raw' | 'golden' | 'burnt' | 'late';

/** Tiempo sumergidas hasta que se doran, en beats (al azar por ronda): 1179–1393 ms a 140 BPM, 859–1016 ms a 192. */
export const GOLD_BEATS: [number, number] = [2.75, 3.25];
/** Punto dorado en beats: 1071 / 750 / 547 ms a 140 / 160 / 192 BPM. */
export const WINDOW_BEATS: Record<Speed, number> = { 0: 2.5, 1: 2, 2: 1.75 };
/** Piso de la ventana dorada en cualquier velocidad (decision de diseño). */
export const MIN_WINDOW_MS = 400;
/** Despues del punto, beats hasta que se carbonizan (se pierde solo, antes del timeout si se bajaron a tiempo). */
export const CHAR_BEATS = 1;
/** La canasta tarda esto en tocar el aceite: recien ahi empieza a cocinar. */
export const DROP_MS = 110;

/** Etapas de color (fraccion del tiempo hasta el dorado). Entre etapas crudas hay un fundido corto; el dorado y el exceso entran de golpe. */
export const LOOK = {
  inicial: [0.15, 0.35] as const, // cruda -> inicial
  intermedia: [0.5, 0.7] as const, // inicial -> intermedia
};

export interface FryPlan {
  /** ms sumergidas en que se doran */
  goldAt: number;
  /** ms sumergidas en que se pasan */
  goldEnd: number;
  /** ms sumergidas en que se carbonizan (pierde solo) */
  charAt: number;
}

export function makePlan(rng: Rng, speed: Speed, msPerBeat: number): FryPlan {
  const goldAt = rng.range(GOLD_BEATS[0], GOLD_BEATS[1]) * msPerBeat;
  const win = Math.max(MIN_WINDOW_MS, WINDOW_BEATS[speed] * msPerBeat);
  return { goldAt, goldEnd: goldAt + win, charAt: goldAt + win + CHAR_BEATS * msPerBeat };
}

/** Estado de las papas tras `cook` ms sumergidas. */
export function fryState(cook: number, p: FryPlan): FryState {
  if (cook > p.goldEnd) return 'pasada';
  if (cook >= p.goldAt) return 'dorada';
  const f = cook / p.goldAt;
  if (f >= (LOOK.intermedia[0] + LOOK.intermedia[1]) / 2) return 'intermedia';
  if (f >= (LOOK.inicial[0] + LOOK.inicial[1]) / 2) return 'inicial';
  return 'cruda';
}

/**
 * Como se ven: cuadro de la tira (0 cruda .. 4 pasada), el siguiente y cuanto
 * del siguiente se mezcla (0..1). El cuadro dorado puro aparece SOLO dentro de
 * la ventana: es la señal.
 */
export function look(cook: number, p: FryPlan): { frame: number; next: number; mix: number } {
  if (cook > p.goldEnd) return { frame: 4, next: 4, mix: 0 };
  if (cook >= p.goldAt) return { frame: 3, next: 3, mix: 0 };
  const f = cook / p.goldAt;
  const ramp = (a: number, b: number) => Math.max(0, Math.min(1, (f - a) / (b - a)));
  if (f < LOOK.inicial[1]) return { frame: 0, next: 1, mix: ramp(LOOK.inicial[0], LOOK.inicial[1]) };
  if (f < LOOK.intermedia[1]) return { frame: 1, next: 2, mix: ramp(LOOK.intermedia[0], LOOK.intermedia[1]) };
  return { frame: 2, next: 2, mix: 0 };
}

/** Intensidad del burbujeo 0..1: fuerte al entrar (el agua de la papa), se calma al dorarse. */
export function bubbles(cook: number, p: FryPlan): number {
  if (cook <= 0) return 0;
  if (cook < p.goldAt) return 1 - 0.68 * Math.pow(cook / p.goldAt, 0.85);
  if (cook <= p.goldEnd) return 0.16;
  return 0.1;
}

/** Humo 0..1: aparece al pasarse y crece hasta carbonizarse. */
export function smoke(cook: number, p: FryPlan): number {
  if (cook <= p.goldEnd) return 0;
  return Math.min(1, (cook - p.goldEnd) / (p.charAt - p.goldEnd));
}

/** Juicio al sacar la canasta: crudas antes del punto, en su punto dentro (bonus al centro), quemadas despues. */
export function judge(cook: number, p: FryPlan): { kind: Outcome; bonus01: number } {
  if (cook < p.goldAt) return { kind: 'raw', bonus01: 0 };
  if (cook > p.goldEnd) return { kind: 'burnt', bonus01: 0 };
  const half = (p.goldEnd - p.goldAt) / 2;
  return { kind: 'golden', bonus01: Math.max(0, 1 - Math.abs(cook - (p.goldAt + half)) / half) };
}

export type Basket = 'up' | 'down' | 'out';
export type SwipeResult = 'lower' | 'lift' | 'wrong' | 'ignored';

/** Canasta: arriba (cruda) -> abajo (fritando) -> afuera (juzgada). Cualquier otro gesto es un aviso, no pierde. */
export class Fryer {
  basket: Basket = 'up';
  lowerAt: number | null = null;
  liftAt: number | null = null;
  wrongs = 0;
  lastWrong: { dir: Dir; t: number } | null = null;

  constructor(readonly plan: FryPlan) {}

  /** ms de coccion (sumergida) en el instante t; se congela al sacarla. */
  cookMs(t: number): number {
    if (this.lowerAt === null) return 0;
    return Math.max(0, (this.liftAt ?? t) - this.lowerAt - DROP_MS);
  }

  swipe(dir: Dir, t: number): SwipeResult {
    if (this.basket === 'out') return 'ignored';
    if (dir === 'down' && this.basket === 'up') {
      this.basket = 'down';
      this.lowerAt = t;
      return 'lower';
    }
    if (dir === 'up' && this.basket === 'down') {
      this.basket = 'out';
      this.liftAt = t;
      return 'lift';
    }
    this.wrongs++;
    this.lastWrong = { dir, t };
    return 'wrong';
  }
}

/** Resultado si se termina el tiempo sin sacarlas: nunca bajaron o seguian crudas = crudas; doradas = tarde; pasadas = quemadas. */
export function timeoutOutcome(f: Fryer, t: number): Outcome {
  if (f.lowerAt === null) return 'raw';
  const k = judge(f.cookMs(t), f.plan).kind;
  return k === 'golden' ? 'late' : k;
}

/** Microcopy del resultado (tono Kiddo, sin signo de apertura). */
export function resultLabel(o: Outcome, state?: FryState): string {
  if (o === 'golden') return 'En su punto!';
  if (o === 'burnt') return 'Quemadas';
  if (o === 'late') return 'Tarde!';
  return state === 'intermedia' ? 'Pálidas' : 'Crudas';
}
