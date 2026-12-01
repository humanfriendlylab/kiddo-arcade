// HUD y elementos constantes del shell (greybox de Fase 1, paleta Kiddo real).
import type { Renderer } from '../engine/fb';
import { C } from '../engine/palette';
import { sprite } from '../engine/spr';
import type { Rect } from './layout';

// Corazon 7x7, banco 0: 1 tinta, c rojo, 3 blanco (brillo), e pizarra (vida perdida)
const HEART = sprite('hud/heart', 0, ['.11.11.', '1cc1cc1', '1c3ccc1', '1ccccc1', '.1ccc1.', '..1c1..', '...1...'], 3, 3);
const HEART_EMPTY = sprite('hud/heart-empty', 0, ['.11.11.', '1ee1ee1', '1eeeee1', '1eeeee1', '.1eee1.', '..1e1..', '...1...'], 3, 3);

/** Borde de marca: damero naranja/crema de 8 px como el papel de envolver Kiddo. */
export function drawBorder(r: Renderer, w: number, h: number, scroll = 0): void {
  const s = Math.floor(scroll) & 15;
  for (let y = -16; y < h; y += 8)
    for (let x = -16; x < w; x += 8) {
      const c = (((x + 16) / 8 + (y + 16) / 8) & 1) === 0 ? C.ORANGE : C.CREAM;
      r.rect(x + s, y + s, 8, 8, c);
    }
}

export function drawLives(r: Renderer, x: number, y: number, lives: number, max = 3): void {
  for (let i = 0; i < max; i++) r.spr(i < lives ? HEART : HEART_EMPTY, x + i * 9, y);
}

/**
 * Temporizador "Kiddito corre a la campana" (greybox): pista inferior, el
 * corredor avanza hacia la campana de mostrador; en los ultimos 3 beats
 * aparece el conteo y al final suena la campana.
 */
export function drawTimer(r: Renderer, area: Rect, t: number, total: number, msPerBeat: number, rang: boolean): void {
  const x0 = area.x + 12, x1 = area.x + area.w - 30, y = area.y + Math.floor(area.h / 2) + 4;
  // pista
  r.rect(x0, y + 4, x1 - x0, 2, C.SLATE);
  for (let x = x0; x < x1; x += 6) r.pset(x, y + 6, C.GRAY);
  // campana de mostrador
  const bx = x1 + 12;
  const shake = rang ? ((Math.floor(t / 50) & 1) ? 1 : -1) : 0;
  r.ellipse(bx - 7 + shake, y - 4, 14, 10, C.YELLOW, C.INK);
  r.rect(bx - 9, y + 4, 18, 3, C.GRAY);
  r.frame(bx - 9, y + 4, 18, 3, C.INK);
  r.rect(bx - 1 + shake, y - 6, 2, 2, C.INK);
  // corredor (placeholder de Kiddito: bola naranja con lentes)
  const p = Math.max(0, Math.min(1, t / total));
  const rx = x0 + Math.round((x1 - x0 - 8) * p);
  const beatsLeft = (total - t) / msPerBeat;
  const hop = Math.floor(t / (msPerBeat / 2)) & 1 ? 1 : 0;
  r.ellipse(rx, y - 6 - hop, 10, 10, C.ORANGE, C.BLUE);
  r.rect(rx + 3, y - 3 - hop, 2, 2, C.BLUE);
  r.rect(rx + 6, y - 3 - hop, 2, 2, C.BLUE);
  if (!rang && beatsLeft <= 3 && beatsLeft > 0) {
    r.text(String(Math.ceil(beatsLeft)), bx, y - 18, C.WHITE, { align: 'center', outline: C.INK });
  }
  if (rang) r.text('DING!', bx - 4, y - 18, C.YELLOW, { align: 'center', outline: C.INK });
}

/** Oscurece un area con dither (sin blending: solo indices de paleta). */
export function dim(r: Renderer, rect: Rect, level = 10): void {
  r.dither(rect.x, rect.y, rect.w, rect.h, C.INK, level);
}
