// Cortá las papas - logica pura (sin render, testeable).
// Cada toque es un corte. Una papa se corta con CUTS_PER_POTATO cortes y queda
// en STICKS_PER_POTATO bastones; enseguida entra la siguiente. NO hay tope de
// cortes: ningun toque se descarta y el flujo sigue mientras dure el microjuego.
// Al terminar el tiempo gana si completo al menos GOAL papas; el bonus premia
// seguir cortando despues de la meta.
import type { Speed } from '../../engine/types';

/** Cortes por papa: 4 cortes = 5 bastones. */
export const CUTS_PER_POTATO = 4;
export const STICKS_PER_POTATO = CUTS_PER_POTATO + 1;
/** Papas completas necesarias al final del tiempo (velocidad 0 / 1 / 2). */
export const GOAL: Record<Speed, number> = { 0: 2, 1: 2, 2: 3 };
/** Papas de mas (sobre la meta) que dan el bonus maximo. */
export const BONUS_EXTRA_POTATOES = 2;

/**
 * Geometria de la papa sobre la tabla, en px del escenario relativos a su
 * borde izquierdo (el ancla del recurso corta-papas/papa). Es la referencia del
 * dibujo: el manifiesto la repite en `points` y un test verifica que coincidan.
 */
export const POTATO_W = 100;
/** x de cada corte, en el orden en que se hacen (de la punta derecha hacia la mano). */
export const CUT_X = [80, 60, 40, 20] as const;
/** Separacion entre bastones ya cortados (px). */
export const STICK_GAP = 3;

export interface Verdict {
  result: 'win' | 'lose';
  bonus01: number;
}

export class Cutter {
  /** Cortes totales (nunca se topea). */
  cuts = 0;
  /** Momento de cada corte (ms). */
  readonly cutT: number[] = [];
  /** Momento en que se completo cada papa (ms). */
  readonly doneT: number[] = [];

  constructor(readonly speed: Speed) {}

  get goal(): number {
    return GOAL[this.speed];
  }

  /** Papas completas. */
  get completed(): number {
    return Math.floor(this.cuts / CUTS_PER_POTATO);
  }

  /** Cortes hechos sobre la papa actual (0..CUTS_PER_POTATO-1). */
  get onPotato(): number {
    return this.cuts % CUTS_PER_POTATO;
  }

  get goalMet(): boolean {
    return this.completed >= this.goal;
  }

  /** Aplica un corte. Siempre cuenta. Devuelve true si con este corte se completo una papa. */
  chop(t: number): boolean {
    this.cuts++;
    this.cutT.push(t);
    const done = this.cuts % CUTS_PER_POTATO === 0;
    if (done) this.doneT.push(t);
    return done;
  }

  /** Juicio al terminar el tiempo. */
  judge(): Verdict {
    if (!this.goalMet) return { result: 'lose', bonus01: 0 };
    const extra = this.cuts - this.goal * CUTS_PER_POTATO;
    return { result: 'win', bonus01: Math.max(0, Math.min(1, extra / (BONUS_EXTRA_POTATOES * CUTS_PER_POTATO))) };
  }
}

/** Tramo [x0, x1) de la papa que ocupa el baston i (0 = la punta derecha, el primero que se corta). */
export function stickSpan(i: number): [number, number] {
  const x1 = i === 0 ? POTATO_W : CUT_X[i - 1];
  const x0 = i < CUT_X.length ? CUT_X[i] : 0;
  return [x0, x1];
}

/**
 * Corrimiento a la derecha del baston i cuando la papa lleva `cuts` cortes.
 * Los bastones sueltos quedan separados por STICK_GAP entre si y de la papa.
 * Con la papa completa (cuts = CUTS_PER_POTATO) el ultimo pedazo tambien es baston.
 */
export function stickOffset(i: number, cuts: number): number {
  if (cuts >= CUTS_PER_POTATO) return STICK_GAP * (CUTS_PER_POTATO - i);
  return i < cuts ? STICK_GAP * (cuts - i) : 0;
}

/** x del proximo corte sobre la papa actual (relativo a su borde izquierdo). */
export function nextCutX(onPotato: number): number {
  return CUT_X[onPotato % CUTS_PER_POTATO];
}
