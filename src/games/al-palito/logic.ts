// Al palito (M13) - logica pura.
// Un aro de cebolla oscila de lado a lado (sinusoide) arriba del escenario.
// Tap (press) = el aro cae vertical desde donde esta. Si al soltarlo su centro
// queda a <= tolerancia del palillo, se ensarta y gana al aterrizar. Si no,
// cuenta un fallo al aterrizar y aparece otro aro oscilando. 2 fallos = pierde.
import type { Rng } from '../../engine/rng';
import type { Speed } from '../../engine/types';

/** Tolerancia horizontal centro del aro <-> palillo (px). */
export const TOL_PX: Record<Speed, number> = { 0: 14, 1: 12, 2: 10 };
/** Periodo de la oscilacion completa (ida y vuelta) en beats. */
export const PERIOD_BEATS: Record<Speed, number> = { 0: 3, 1: 2.75, 2: 2.5 };
/** Duracion de la caida en beats. */
export const FALL_BEATS = 0.4;
export const MAX_MISSES = 2;
/**
 * Amplitud de la oscilacion (px a cada lado del centro). Calibracion: con 32 px
 * el aro barre x 48..112 y pasa por el palillo a <= 0,29 px/ms a vel. 0
 * (ventana >= ~100 ms por pasada) y <= 0,43 px/ms a vel. 2 (>= ~38 ms).
 */
export const AMPLITUDE = 26;
/** El palillo queda corrido del centro entre estos px, a un lado al azar. */
export const STICK_OFFSET: [number, number] = [6, 18];

export interface Swing {
  cx: number;
  amp: number;
  periodMs: number;
  phase: number; // rad
  stickX: number;
  tol: number;
}

export function makeSwing(rng: Rng, speed: Speed, msPerBeat: number, stageW: number): Swing {
  const cx = stageW / 2;
  const phase = rng.range(0, Math.PI * 2);
  const side = rng.next() < 0.5 ? -1 : 1;
  const stickX = Math.round(cx + side * rng.range(STICK_OFFSET[0], STICK_OFFSET[1]));
  return { cx, amp: AMPLITUDE, periodMs: PERIOD_BEATS[speed] * msPerBeat, phase, stickX, tol: TOL_PX[speed] };
}

/** Posicion x (centro del aro) a tiempo t. */
export function ringX(t: number, s: Swing): number {
  return s.cx + s.amp * Math.sin((2 * Math.PI * t) / s.periodMs + s.phase);
}

export function judgeDrop(x: number, s: Swing): { hit: boolean; dx: number; bonus01: number } {
  const dx = x - s.stickX;
  const hit = Math.abs(dx) <= s.tol;
  return { hit, dx, bonus01: hit ? Math.max(0, Math.min(1, 1 - Math.abs(dx) / s.tol)) : 0 };
}

export interface Drop {
  t0: number;
  x: number;
  hit: boolean;
  dx: number;
  bonus01: number;
}

export type TossEvent = 'hit' | 'miss' | 'lose';

export class RingToss {
  misses = 0;
  /** Aro cayendo (null = hay un aro oscilando arriba). */
  fall: Drop | null = null;
  /** Ultimos aros que cayeron afuera (para dibujarlos en la mesada). */
  missed: Drop[] = [];
  outcome: 'hit' | 'lose' | null = null;
  bonus01 = 0;

  constructor(readonly swing: Swing, readonly fallMs: number) {}

  /** Suelta el aro. Devuelve false si no hay aro oscilando (cayendo o terminado). */
  drop(t: number): boolean {
    if (this.outcome || this.fall) return false;
    const x = ringX(t, this.swing);
    this.fall = { t0: t, x, ...judgeDrop(x, this.swing) };
    return true;
  }

  /** Resuelve aterrizajes. */
  update(t: number): TossEvent | null {
    if (this.outcome || !this.fall || t - this.fall.t0 < this.fallMs) return null;
    return this.land();
  }

  /** Timeout: si el aro en el aire va a entrar, cuenta como acierto; si no, pierde. */
  timeout(): 'hit' | 'lose' {
    if (this.outcome) return this.outcome;
    if (this.fall?.hit) {
      this.land();
      return 'hit';
    }
    this.outcome = 'lose';
    return 'lose';
  }

  private land(): TossEvent {
    const f = this.fall!;
    if (f.hit) {
      this.outcome = 'hit';
      this.bonus01 = f.bonus01;
      return 'hit';
    }
    this.misses++;
    this.missed.push(f);
    this.fall = null;
    if (this.misses >= MAX_MISSES) {
      this.outcome = 'lose';
      return 'lose';
    }
    return 'miss';
  }
}
