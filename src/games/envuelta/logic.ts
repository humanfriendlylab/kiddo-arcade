// Envuelta y lista (M04) - logica pura.
// Papel cuadrado con la burger al centro, apoyado en diagonal (se envuelve "en
// sobre", como en el local): cada esquina del papel es una solapa. Un swipe
// hacia adentro pliega la solapa del lado opuesto: arriba -> la de abajo,
// abajo -> la de arriba, izquierda -> la de la derecha, derecha -> la de la
// izquierda. En cualquier orden; se apilan en el orden plegado.
// Un swipe hacia una solapa ya plegada no avanza ni pierde (aviso).
// Plegar las 4 gana; el timeout con solapas abiertas pierde. Bonus: tiempo sobrante.
import type { Dir } from '../../engine/input';

export type Flap = 'top' | 'right' | 'bottom' | 'left';
export const FLAPS: readonly Flap[] = ['top', 'right', 'bottom', 'left'];

/** Direccion del swipe que pliega cada solapa (siempre hacia adentro). */
export const FOLD_DIR: Readonly<Record<Flap, Dir>> = { top: 'down', right: 'left', bottom: 'up', left: 'right' };

/** Solapa que pliega un swipe en esa direccion. */
export function flapFor(dir: Dir): Flap {
  return dir === 'up' ? 'bottom' : dir === 'down' ? 'top' : dir === 'left' ? 'right' : 'left';
}

/** Duracion del pliegue (la solapa responde en el mismo cuadro del gesto). */
export const FOLD_MS = 220;
/** Duracion del "ya esta" cuando se repite el gesto de una solapa plegada. */
export const WIGGLE_MS = 260;

export type SwipeResult = 'fold' | 'done' | 'wrong' | 'ignored';

export class Wrap {
  /** Solapas plegadas, en orden (la ultima queda arriba). */
  readonly order: Flap[] = [];
  readonly foldedAt: Partial<Record<Flap, number>> = {};
  wrongs = 0;
  lastWrong: { flap: Flap; t: number } | null = null;

  get done(): boolean {
    return this.order.length >= FLAPS.length;
  }

  isFolded(f: Flap): boolean {
    return this.foldedAt[f] !== undefined;
  }

  swipe(dir: Dir, t: number): SwipeResult {
    if (this.done) return 'ignored';
    const f = flapFor(dir);
    if (this.isFolded(f)) {
      this.wrongs++;
      this.lastWrong = { flap: f, t };
      return 'wrong';
    }
    this.foldedAt[f] = t;
    this.order.push(f);
    return this.done ? 'done' : 'fold';
  }
}

/** Angulo de la solapa (0 = abierta, PI = plegada) dt ms despues del gesto: arranca rapido y asienta. */
export function foldAngle(dt: number): number {
  if (dt <= 0) return 0;
  const p = Math.min(1, dt / FOLD_MS);
  return Math.PI * (1 - (1 - p) ** 3);
}

/** Solapa ya plegada que se levanta un poco y vuelve a caer (gesto repetido). */
export function wiggleAngle(dt: number): number {
  if (dt < 0 || dt >= WIGGLE_MS) return Math.PI;
  return Math.PI - 0.6 * Math.sin((Math.PI * dt) / WIGGLE_MS);
}

/** Bonus por tiempo sobrante: 1 al instante, 0 al final. */
export function timeBonus(t: number, totalMs: number): number {
  return Math.max(0, Math.min(1, 1 - t / totalMs));
}
