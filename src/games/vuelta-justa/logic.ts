// Vuelta Justa (M03) - logica pura, sin render ni DOM.
// La carne pasa por tres estados que el jugador lee en el color:
//   cruda (antes de la ventana) -> dorada (ventana) -> quemada (despues).
// Ficha PDF: ventana 1,4 s / 1,0 s / 0,8 s segun velocidad.
// Tap temprano = cruda (pierde); en ventana = gana (+bonus por cercania al centro);
// tarde o sin tap = quemada (pierde).
import type { Rng } from '../../engine/rng';
import type { Speed } from '../../engine/types';

export const WINDOW_MS: Record<Speed, number> = { 0: 1400, 1: 1000, 2: 800 };
/** El centro de la ventana cae al azar entre estos beats (de 16). */
export const CENTER_BEATS: [number, number] = [8, 11];

export interface CookWindow {
  start: number;
  end: number;
  center: number;
}

export type Doneness = 'raw' | 'golden' | 'burnt';

export function makeWindow(rng: Rng, speed: Speed, msPerBeat: number): CookWindow {
  const center = rng.range(CENTER_BEATS[0], CENTER_BEATS[1]) * msPerBeat;
  const half = WINDOW_MS[speed] / 2;
  return { start: center - half, end: center + half, center };
}

export function doneness(t: number, w: CookWindow): Doneness {
  if (t < w.start) return 'raw';
  if (t <= w.end) return 'golden';
  return 'burnt';
}

/** Progreso de coccion 0..1 dentro de la fase cruda (para el degradado de color). */
export function rawProgress(t: number, w: CookWindow): number {
  return Math.max(0, Math.min(1, t / w.start));
}

export function judge(tapMs: number, w: CookWindow): { kind: Doneness; bonus01: number } {
  const kind = doneness(tapMs, w);
  const half = (w.end - w.start) / 2;
  const bonus01 = kind === 'golden' ? Math.max(0, 1 - Math.abs(tapMs - w.center) / half) : 0;
  return { kind, bonus01 };
}
