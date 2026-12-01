// Modulo de coccion compartido (Vuelta Justa M03, En su punto M08) - logica pura.
// La carne pasa por tres estados que el jugador lee en el color:
//   cruda (antes de la ventana) -> dorada (ventana) -> quemada (despues).
// Ritmo WarioWare (decision 1/12): el juego dura 8 beats; la ventana se mide en
// beats para escalar con el tempo. Ficha PDF original: 1,4 / 1,0 / 0,8 s sobre 7 s.
// Tap temprano = cruda (pierde); en ventana = gana (+bonus por cercania al centro);
// tarde o sin tap = quemada (pierde).
import type { Rng } from '../../engine/rng';
import type { Speed } from '../../engine/types';

/** Ancho de la ventana dorada en beats: 1071 / 750 / 547 ms a 140 / 160 / 192 BPM. */
export const WINDOW_BEATS: Record<Speed, number> = { 0: 2.5, 1: 2, 2: 1.75 };
/** El centro de la ventana cae al azar entre estos beats (de 8). Empieza despues de la consigna. */
export const CENTER_BEATS: [number, number] = [4.25, 5.75];

export interface CookWindow {
  start: number;
  end: number;
  center: number;
}

export type Doneness = 'raw' | 'golden' | 'burnt';

export function makeWindow(rng: Rng, speed: Speed, msPerBeat: number): CookWindow {
  const center = rng.range(CENTER_BEATS[0], CENTER_BEATS[1]) * msPerBeat;
  const half = (WINDOW_BEATS[speed] * msPerBeat) / 2;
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
