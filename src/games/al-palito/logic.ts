// Al palito (M13) - logica pura (sin render, sin tamaños de imagen).
//
// Escena pseudo-3D vista desde los ojos del jugador: el guante de Quillito sostiene
// un aro de cebolla en primer plano y al fondo del mostrador hay una botella de
// Kiddo Sauce. La direccion del tiro oscila de izquierda a derecha (sinusoide); el
// toque lanza el aro en arco hacia el fondo. Si al soltarlo la puntería queda a
// <= tolerancia del pico, el aro se emboca y baja hasta el hombro de la botella.
// Si no, rebota en la tapa o pasa de largo y cae al mostrador. 3 aros: cada aro que
// entra se apila sobre el anterior y suma puntos; gana con al menos uno adentro.
//
// Mundo: x lateral (0 = centro), y altura sobre el mostrador, z profundidad desde
// el plano de la mano. Unidades: px de pantalla en el plano z = 0. Proyeccion:
// s = f / (f + z); pantalla = (cx + x*s, horizonte + (ojo - y)*s).
import type { Rng } from '../../engine/rng';
import type { Speed } from '../../engine/types';

// ---------------------------------------------------------------- camara y escena
/** Camara: centro x, linea de horizonte (altura de los ojos), altura del ojo sobre el mostrador, focal. */
export const CAM = { cx: 80, horizon: 70, eye: 180, f: 120 } as const;

export interface Vec3 { x: number; y: number; z: number }
export interface ScreenPt { x: number; y: number; s: number }

/** Escala aparente a la profundidad z. */
export const scaleAt = (z: number): number => CAM.f / (CAM.f + z);

export function project(p: Vec3): ScreenPt {
  const s = scaleAt(p.z);
  return { x: CAM.cx + p.x * s, y: CAM.horizon + (CAM.eye - p.y) * s, s };
}

/** Donde esta el aro en la mano (centro del aro), en el mundo. */
export const HAND = { y: 54, z: 0, sway: 10 } as const;

/**
 * Botella de Kiddo Sauce: profundidad fija y alturas del pico y del hombro en px
 * del sprite sobre su base (la botella se dibuja a tamaño natural a esa profundidad).
 * Tienen que coincidir con los "points" del manifiesto (lo verifica un test).
 */
export const BOTTLE = { z: 120, picoPx: 58, hombroPx: 37 } as const;
export const S_BOTTLE = scaleAt(BOTTLE.z);
/** Altura del pico y del hombro en el mundo. */
export const PICO_Y = BOTTLE.picoPx / S_BOTTLE;
export const HOMBRO_Y = BOTTLE.hombroPx / S_BOTTLE;
/** Altura del centro del aro cuando llega al plano de la botella (apenas arriba del pico). */
export const LAND_Y = PICO_Y + 6;
/** Borde trasero del mostrador (los aros que pasan de largo caen antes). */
export const COUNTER_BACK_Z = 240;
/** Altura extra del arco (parabola) sobre la recta mano -> pico. */
export const ARC_H = 90;

// ---------------------------------------------------------------- dificultad
/** Amplitud de la punteria (px de mundo a cada lado del centro, medidos en el plano de la botella). */
export const AIM_AMP = 64;
/** Tolerancia centro del aro <-> eje del pico, en el plano de la botella (px de mundo). */
export const TOL: Record<Speed, number> = { 0: 24, 1: 21, 2: 19 };
/** Periodo de la oscilacion completa (ida y vuelta) en beats. */
export const PERIOD_BEATS: Record<Speed, number> = { 0: 3.5, 1: 3.25, 2: 3.25 };
/** La botella queda corrida del centro entre estos px de mundo, a un lado al azar. */
export const BOTTLE_OFFSET: [number, number] = [8, 36];
/** Pasado la tolerancia, en esta franja el aro pega en la tapa y rebota. Mas lejos pasa de largo. */
export const CAP_BAND = 14;
export const MAX_RINGS = 3;
/** Puntos extra por cada aro embocado despues del primero. */
export const EXTRA_RING_POINTS = 50;
/** Cada aro embocado queda apoyado sobre el anterior: px del sprite de la botella. */
export const STACK_PX = 5;

// ---------------------------------------------------------------- tiempos (beats)
/** Vuelo de la mano al plano de la botella. */
export const FLIGHT_BEATS = 1;
/** Acierto: el aro baja del pico al hombro. */
export const SETTLE_BEATS = 0.45;
/** Rebote en la tapa hasta quedar en el mostrador. */
export const BOUNCE_BEATS = 0.6;
/** Pasa de largo: se desliza despues de caer. */
export const SLIDE_BEATS = 0.3;
/** Despues de un fallo, el guante vuelve a subir con otro aro. */
export const RELOAD_BEATS = 0.5;

/** Rebote en la tapa: hacia donde termina el aro (respecto del pico). */
export const BOUNCE = { dx: 40, dz: -22, hop: 26 } as const;
/** Pasa de largo: cuanto se desliza al caer. */
export const SLIDE = { dx: 8, dz: 12 } as const;

export interface Setup {
  amp: number;
  periodMs: number;
  phase: number; // rad
  bottleX: number;
  tol: number;
  flightMs: number;
  settleMs: number;
  bounceMs: number;
  slideMs: number;
  reloadMs: number;
}

export function makeSetup(rng: Rng, speed: Speed, msPerBeat: number): Setup {
  const phase = rng.range(0, Math.PI * 2);
  const side = rng.next() < 0.5 ? -1 : 1;
  const bottleX = Math.round(side * rng.range(BOTTLE_OFFSET[0], BOTTLE_OFFSET[1]));
  return {
    amp: AIM_AMP,
    periodMs: PERIOD_BEATS[speed] * msPerBeat,
    phase,
    bottleX,
    tol: TOL[speed],
    flightMs: FLIGHT_BEATS * msPerBeat,
    settleMs: SETTLE_BEATS * msPerBeat,
    bounceMs: BOUNCE_BEATS * msPerBeat,
    slideMs: SLIDE_BEATS * msPerBeat,
    reloadMs: RELOAD_BEATS * msPerBeat,
  };
}

/** Punteria a tiempo t: x del mundo donde el aro cruza el plano de la botella. */
export function aimAt(t: number, s: Setup): number {
  return s.amp * Math.sin((2 * Math.PI * t) / s.periodMs + s.phase);
}

/** x de la mano (y del aro que sostiene): acompaña un poco la punteria. */
export function handXAt(t: number, s: Setup): number {
  return (HAND.sway * aimAt(t, s)) / s.amp;
}

/** Ventana (ms) de la pasada mas rapida de la punteria por la tolerancia. */
export function worstWindowMs(s: Pick<Setup, 'amp' | 'periodMs' | 'tol'>): number {
  const vMax = (s.amp * 2 * Math.PI) / s.periodMs; // px/ms en el centro del vaiven
  return (2 * s.tol) / vMax;
}

export type Kind = 'in' | 'cap' | 'out';

export function judge(aim: number, s: Pick<Setup, 'bottleX' | 'tol'>): { kind: Kind; dx: number; bonus01: number } {
  const dx = aim - s.bottleX;
  const a = Math.abs(dx);
  if (a <= s.tol) return { kind: 'in', dx, bonus01: Math.max(0, Math.min(1, 1 - a / s.tol)) };
  return { kind: a <= s.tol + CAP_BAND ? 'cap' : 'out', dx, bonus01: 0 };
}

// ---------------------------------------------------------------- trayectoria
/** Altura del arco en el avance p (0 = mano, 1 = plano de la botella; > 1 sigue de largo). */
export function arcY(p: number): number {
  return HAND.y + (LAND_Y - HAND.y) * p + 4 * ARC_H * p * (1 - p);
}

/** Avance p en el que un aro que pasa de largo toca el mostrador (arcY = 0). */
export function landP(): number {
  const b = LAND_Y - HAND.y + 4 * ARC_H;
  return (b + Math.sqrt(b * b + 16 * ARC_H * HAND.y)) / (8 * ARC_H);
}

export interface Throw {
  t0: number;
  /** x de la mano al soltar */
  hx: number;
  /** punteria al soltar (x en el plano de la botella) */
  aim: number;
  kind: Kind;
  dx: number;
  bonus01: number;
  /** cuando toca algo (pico, tapa o mostrador): ahi se decide */
  contactAt: number;
  /** cuando queda quieto */
  restAt: number;
  /** aros que ya estaban embocados al lanzarlo (el nuevo se apoya encima) */
  stack: number;
}

export type Phase = 'air' | 'threaded' | 'tumble' | 'rest';

export interface Pose {
  pos: Vec3;
  phase: Phase;
  /** 0..1 avance dentro de la fase */
  k: number;
}

const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const clamp01 = (k: number) => Math.max(0, Math.min(1, k));
const smooth = (k: number) => k * k * (3 - 2 * k);

/** Posicion del aro en el mundo a tiempo t (para dibujarlo). Determinista. */
export function poseAt(th: Throw, t: number, s: Setup): Pose {
  const dt = Math.max(0, t - th.t0);
  const fly = (p: number): Vec3 => {
    let x = lerp(th.hx, th.aim, p);
    // asistencia visual del acierto: el aro termina centrado en el pico
    if (th.kind === 'in') x += (s.bottleX - th.aim) * smooth(clamp01((p - 0.45) / 0.55));
    return { x, y: Math.max(0, arcY(p)), z: lerp(HAND.z, BOTTLE.z, p) };
  };
  if (th.kind === 'out') {
    const pl = landP();
    const p = dt / s.flightMs;
    if (p < pl) return { pos: fly(p), phase: 'air', k: p };
    const end = fly(pl);
    const q = clamp01((dt - pl * s.flightMs) / s.slideMs);
    const e = 1 - (1 - q) * (1 - q);
    const side = Math.sign(th.dx) || 1;
    return { pos: { x: end.x + side * SLIDE.dx * e, y: 0, z: Math.min(COUNTER_BACK_Z - 8, end.z + SLIDE.dz * e) }, phase: q < 1 ? 'tumble' : 'rest', k: q };
  }
  const p = dt / s.flightMs;
  if (p < 1) return { pos: fly(p), phase: 'air', k: p };
  if (th.kind === 'in') {
    const q = clamp01((dt - s.flightMs) / s.settleMs);
    // cae con gravedad (q^2) y asienta con un rebotecito
    const restY = HOMBRO_Y + (th.stack * STACK_PX) / S_BOTTLE;
    const y = lerp(LAND_Y, restY, q * q) + (q > 0.8 ? Math.sin(((q - 0.8) / 0.2) * Math.PI) * 3 : 0);
    return { pos: { x: s.bottleX, y, z: BOTTLE.z }, phase: q < 1 ? 'threaded' : 'rest', k: q };
  }
  // 'cap': pega en la tapa y sale despedido hacia el costado del fallo
  const q = clamp01((dt - s.flightMs) / s.bounceMs);
  const side = Math.sign(th.dx) || 1;
  const start = fly(1);
  return {
    pos: {
      x: start.x + side * BOUNCE.dx * (1 - (1 - q) * (1 - q)),
      y: Math.max(0, lerp(LAND_Y, 0, q) + 4 * BOUNCE.hop * q * (1 - q)),
      z: BOTTLE.z + BOUNCE.dz * q,
    },
    phase: q < 1 ? 'tumble' : 'rest',
    k: q,
  };
}

// ---------------------------------------------------------------- estado del juego
export type TossEvent = 'hit' | 'miss';

export class RingToss {
  /** Todos los aros lanzados (el ultimo puede estar en el aire). */
  throws: Throw[] = [];
  misses = 0;
  /** Aros embocados (se apilan en la botella). */
  hits = 0;
  /** Se decide cuando no quedan aros (o con el reloj): 'hit' si embocó al menos uno. */
  outcome: 'hit' | 'lose' | null = null;
  /** Promedio de alineacion de los aros embocados. */
  bonus01 = 0;
  private bonusSum = 0;
  /** Desde cuando hay un aro listo en la mano. */
  readyAt = 0;

  constructor(readonly setup: Setup) {}

  /** Aro lanzado que todavia no toco nada. */
  get flying(): Throw | null {
    const last = this.throws[this.throws.length - 1];
    return last && this.pending.has(last) ? last : null;
  }

  private pending = new Set<Throw>();

  /** Hay un aro en la mano (listo o subiendo con el guante). */
  hasRing(): boolean {
    return !this.outcome && !this.flying && this.throws.length < MAX_RINGS;
  }

  ready(t: number): boolean {
    return this.hasRing() && t >= this.readyAt;
  }

  /** Aros que quedan en la canasta (sin contar el de la mano). */
  spare(): number {
    return Math.max(0, MAX_RINGS - this.throws.length - (this.hasRing() ? 1 : 0));
  }

  /** Puntos extra por los aros embocados despues del primero. */
  extraPoints(): number {
    return Math.max(0, this.hits - 1) * EXTRA_RING_POINTS;
  }

  /** Lanza el aro. Devuelve null si no hay aro listo. */
  throw(t: number): Throw | null {
    if (!this.ready(t)) return null;
    const s = this.setup;
    const aim = aimAt(t, s);
    const j = judge(aim, s);
    const contactAt = t + (j.kind === 'out' ? landP() : 1) * s.flightMs;
    const restAt = contactAt + (j.kind === 'in' ? s.settleMs : j.kind === 'cap' ? s.bounceMs : s.slideMs);
    const th: Throw = { t0: t, hx: handXAt(t, s), aim, ...j, contactAt, restAt, stack: this.hits };
    this.throws.push(th);
    this.pending.add(th);
    return th;
  }

  /** Resuelve contactos (pico, tapa, mostrador). Si era el ultimo aro, decide el resultado. */
  update(t: number): TossEvent | null {
    const f = this.flying;
    if (this.outcome || !f || t < f.contactAt) return null;
    return this.contact(f, t);
  }

  /** Timeout: un acierto que viene en el aire cuenta; gana si embocó al menos uno. */
  timeout(t: number): 'hit' | 'lose' {
    if (this.outcome) return this.outcome;
    const f = this.flying;
    if (f?.kind === 'in') this.contact(f, t);
    this.outcome = this.hits > 0 ? 'hit' : 'lose';
    return this.outcome;
  }

  private contact(f: Throw, t: number): TossEvent {
    this.pending.delete(f);
    if (f.kind === 'in') {
      this.hits++;
      this.bonusSum += f.bonus01;
      this.bonus01 = this.bonusSum / this.hits;
    } else this.misses++;
    if (this.throws.length >= MAX_RINGS) this.outcome = this.hits > 0 ? 'hit' : 'lose';
    else this.readyAt = Math.max(t, f.contactAt) + this.setup.reloadMs;
    return f.kind === 'in' ? 'hit' : 'miss';
  }
}
