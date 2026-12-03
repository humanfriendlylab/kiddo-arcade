// Hasta ahi (M07) - logica pura.
// Mantener apretado llena el vaso a flujo constante (medido en % por beat para
// escalar con el tempo). Soltar corta y evalua: gana si el nivel queda dentro de
// la banda objetivo. Pasar el 100 % rebalsa y pierde al instante.
// Una sola carga por partida: el primer "soltar" decide.
import type { Speed } from '../../engine/types';

/** Flujo en % del vaso por beat. A 140 BPM, 20 %/beat = 0 -> 85 % en 4,25 beats. */
export const FLOW_PER_BEAT: Record<Speed, number> = { 0: 16, 1: 16, 2: 16 };
/** Banda objetivo [min, max] en % (inclusiva). */
export const BAND: Record<Speed, [number, number]> = { 0: [78, 92], 1: [80, 90], 2: [81, 89] };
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

/**
 * Geometria del vaso en px del escenario (160x240). No cambia la mecanica (que es
 * en %): define donde se dibuja cada nivel. La usan el render y los provisorios, y
 * el manifiesto la repite en `points` (un test verifica que coincidan).
 * Vaso plastico ahusado visto apenas desde arriba: boca en elipse.
 */
export const GLASS = {
  cx: 80,
  /** centro de la boca (= nivel 100 %, ahi rebalsa) */
  rimY: 104,
  /** ancho exterior en la boca y en la base */
  rimW: 72,
  baseY: 198,
  baseW: 52,
  /** espesor de la pared */
  wall: 2,
  /** centro del fondo interior (= nivel 0 %) */
  floorY: 194,
  /** alto / ancho de las elipses (boca, superficie del liquido, fondo) */
  ellipse: 0.15,
} as const;

/** Origen del cuadro de los recursos del vaso (80x108) en el escenario; ancla = boca. */
export const GLASS_FRAME = { w: 80, h: 108, ax: 40, ay: 8 } as const;

/** y (float) del centro de la superficie para un nivel 0..100 %. */
export function levelY(level: number): number {
  const l = Math.max(0, Math.min(BRIM, level));
  return GLASS.floorY - ((GLASS.floorY - GLASS.rimY) * l) / BRIM;
}

/** Medio ancho EXTERIOR del vaso a la altura y (interpolado entre boca y base). */
export function outerHalf(y: number): number {
  const k = (y - GLASS.rimY) / (GLASS.baseY - GLASS.rimY);
  return GLASS.rimW / 2 + (GLASS.baseW / 2 - GLASS.rimW / 2) * k;
}

/** Medio ancho INTERIOR (donde puede estar el liquido) a la altura y. */
export function innerHalf(y: number): number {
  return outerHalf(y) - GLASS.wall;
}
