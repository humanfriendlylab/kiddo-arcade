// Hasta ahi (M07) - logica pura.
// Mantener apretado llena el vaso a flujo constante (medido en % por beat para
// escalar con el tempo). Soltar corta y evalua: gana si el nivel queda dentro de
// la banda objetivo. Pasar el 100 % rebalsa y pierde al instante.
// Una sola carga por partida: el primer "soltar" decide.
import type { Speed } from '../../engine/types';

/** Flujo en % del vaso por beat. A 140 BPM, 20 %/beat = 0 -> 85 % en 4,25 beats. */
export const FLOW_PER_BEAT: Record<Speed, number> = { 0: 20, 1: 22, 2: 24 };
/** Banda objetivo [min, max] en % (inclusiva). */
export const BAND: Record<Speed, [number, number]> = { 0: [80, 90], 1: [81, 89], 2: [82, 88] };
/** Nivel ideal (bonus maximo). */
export const TARGET = 85;
/** Desde este nivel el vaso rebalsa. */
export const BRIM = 100;

export type FillOutcome = 'ok' | 'short' | 'over' | 'spill' | 'timeout';

/** % por ms para la velocidad y el tempo dados. */
export function flowPerMs(speed: Speed, msPerBeat: number): number {
  return FLOW_PER_BEAT[speed] / msPerBeat;
}

/** Evalua un nivel al soltar. */
export function judgeRelease(level: number, speed: Speed): { kind: 'ok' | 'short' | 'over'; bonus01: number } {
  const [lo, hi] = BAND[speed];
  if (level < lo) return { kind: 'short', bonus01: 0 };
  if (level > hi) return { kind: 'over', bonus01: 0 };
  const half = Math.max(TARGET - lo, hi - TARGET);
  return { kind: 'ok', bonus01: Math.max(0, Math.min(1, 1 - Math.abs(level - TARGET) / half)) };
}

/**
 * Estado del vaso. El nivel es funcion del tiempo de carga (sin acumular
 * errores por tick): level = flujo * (t - inicio de la carga).
 */
export class Glass {
  pressT: number | null = null;
  level = 0;
  outcome: FillOutcome | null = null;
  bonus01 = 0;

  constructor(readonly speed: Speed, readonly msPerBeat: number) {}

  get holding(): boolean {
    return this.pressT !== null && this.outcome === null;
  }

  get band(): [number, number] {
    return BAND[this.speed];
  }

  /** Nivel a tiempo t (sin cambiar el estado). */
  levelAt(t: number): number {
    if (this.pressT === null) return 0;
    return Math.max(0, (t - this.pressT) * flowPerMs(this.speed, this.msPerBeat));
  }

  /** Empieza a llenar. Ignorado si ya se esta llenando o termino. */
  press(t: number): void {
    if (this.outcome || this.pressT !== null) return;
    this.pressT = t;
    this.level = 0;
  }

  /** Suelta: corta el chorro y evalua. Ignorado si no se estaba llenando. */
  release(t: number): FillOutcome | null {
    if (!this.holding) return null;
    this.level = Math.min(BRIM, this.levelAt(t));
    if (this.level >= BRIM) return this.finish('spill', 0);
    const j = judgeRelease(this.level, this.speed);
    return this.finish(j.kind, j.bonus01);
  }

  /** Avance del tiempo: actualiza el nivel; rebalsa al llegar al 100 %. */
  tick(t: number): FillOutcome | null {
    if (!this.holding) return null;
    this.level = Math.min(BRIM, this.levelAt(t));
    if (this.level >= BRIM) return this.finish('spill', 0);
    return null;
  }

  timeout(): FillOutcome {
    return this.outcome ?? this.finish('timeout', 0);
  }

  private finish(kind: FillOutcome, bonus01: number): FillOutcome {
    this.outcome = kind;
    this.bonus01 = bonus01;
    return kind;
  }
}
