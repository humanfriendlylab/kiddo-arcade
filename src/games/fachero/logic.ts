// Fachero (M12) - logica pura.
// Arrastrar los lentes y soltarlos sobre los ojos de Quillito. Si al soltar el
// centro de los lentes queda a <= tolerancia del objetivo, encajan y gana
// (bonus por precision). Soltar afuera los deja ahi y se puede reintentar.
// Timeout pierde. En velocidad 2 Quillito se balancea (el objetivo se mueve).
//
// Donde estan los ojos NO se define aca: es el punto 'ojos' del recurso
// fachero/quillito en el manifiesto (relativo a su ancla). index.ts lo lee con
// gfx.point() y lo pasa a target(). Si la diseñadora mueve los ojos, solo cambia
// ese punto.
import type { Speed } from '../../engine/types';

export interface Pt { x: number; y: number }

/** Tolerancia de encaje (px del escenario) por velocidad. */
export const TOL: Record<Speed, number> = { 0: 12, 1: 10, 2: 8 };

/** Donde se para Quillito en reposo: ancla de fachero/quillito (pies sobre el piso). */
export const QUILLITO: Pt = { x: 80, y: 165 };

/** Balanceo en velocidad 2: amplitud en px y periodo en beats. */
export const SWAY = { amp: 6, periodBeats: 2 };

/** Donde arrancan los lentes (abajo, fuera de Quillito). */
export const GLASSES_START: Pt = { x: 80, y: 206 };
/** Area tactil de los lentes: media caja (generosa, 52x36). */
export const GRAB = { hw: 26, hh: 18 };

export function swayX(speed: Speed, t: number, msPerBeat: number): number {
  if (speed < 2) return 0;
  return SWAY.amp * Math.sin((2 * Math.PI * t) / (SWAY.periodBeats * msPerBeat));
}

/**
 * Punto de encaje de los lentes (entre los ojos).
 * `eyes`: punto 'ojos' de fachero/quillito relativo a su ancla (manifiesto).
 */
export function target(speed: Speed, t: number, msPerBeat: number, eyes: Pt): Pt {
  return { x: QUILLITO.x + eyes.x + swayX(speed, t, msPerBeat), y: QUILLITO.y + eyes.y };
}

export function canGrab(g: Pt, px: number, py: number): boolean {
  return Math.abs(px - g.x) <= GRAB.hw && Math.abs(py - g.y) <= GRAB.hh;
}

export function clampStage(p: Pt, w: number, h: number): Pt {
  return { x: Math.max(0, Math.min(w, p.x)), y: Math.max(0, Math.min(h, p.y)) };
}

export function judgeDrop(g: Pt, tgt: Pt, tol: number): { fits: boolean; dist: number; bonus01: number } {
  const dist = Math.hypot(g.x - tgt.x, g.y - tgt.y);
  const fits = dist <= tol;
  return { fits, dist, bonus01: fits ? Math.max(0, 1 - dist / tol) : 0 };
}
