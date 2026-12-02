// Envuelta y lista (M04) - logica pura.
// Secuencia guiada de 3 solapas: izquierda (swipe a la derecha), derecha
// (swipe a la izquierda), inferior (swipe hacia arriba). Un swipe en otra
// direccion no avanza ni pierde. Cerrar las 3 gana; timeout con solapas
// abiertas pierde. Bonus: tiempo sobrante.
import type { Dir } from '../../engine/input';

export type Flap = 'left' | 'right' | 'bottom';
export const FLAPS: readonly Flap[] = ['left', 'right', 'bottom'];
/** Direccion de swipe que cierra cada solapa, en orden. */
export const SEQUENCE: readonly Dir[] = ['right', 'left', 'up'];

export type SwipeResult = 'advance' | 'done' | 'wrong' | 'ignored';

export class Wrap {
  step = 0; // solapas cerradas
  wrongs = 0;
  closedAt: number[] = [];
  lastWrongAt: number | null = null;

  get done(): boolean {
    return this.step >= FLAPS.length;
  }

  /** Solapa activa (la proxima a cerrar) o null si ya esta envuelta. */
  get active(): Flap | null {
    return this.done ? null : FLAPS[this.step];
  }

  get expected(): Dir | null {
    return this.done ? null : SEQUENCE[this.step];
  }

  swipe(dir: Dir, t: number): SwipeResult {
    if (this.done) return 'ignored';
    if (dir !== SEQUENCE[this.step]) {
      this.wrongs++;
      this.lastWrongAt = t;
      return 'wrong';
    }
    this.step++;
    this.closedAt.push(t);
    return this.done ? 'done' : 'advance';
  }
}

/** Bonus por tiempo sobrante: 1 al instante, 0 al final. */
export function timeBonus(t: number, totalMs: number): number {
  return Math.max(0, Math.min(1, 1 - t / totalMs));
}
