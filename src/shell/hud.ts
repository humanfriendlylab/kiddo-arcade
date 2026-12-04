// HUD y elementos constantes del shell (greybox de Fase 1, paleta Kiddo real).
import type { Renderer } from '../engine/fb';
import { C } from '../engine/palette';
import { gfx } from '../assets/gfx';
import { display } from '../assets/fonts';
import type { Rect } from './layout';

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
  const h = gfx.get('ui/vida');
  for (let i = 0; i < max; i++) r.img(h, x + i * 17 + 8, y + 14, { frame: i < lives ? 0 : 3 });
}

/**
 * Temporizador "Quillito corre a la campana": pista inferior, el
 * corredor avanza hacia la campana de mostrador; en los ultimos 3 beats
 * aparece el conteo y al final suena la campana.
 */
export function drawTimer(r: Renderer, area: Rect, t: number, total: number, msPerBeat: number, rang: boolean): void {
  const x0 = area.x + 12, x1 = area.x + area.w - 30, y = area.y + area.h - 10;
  // riel (mosaico)
  const rail = gfx.get('ui/riel');
  r.imgRect(rail, 0, 0, 0, rail.frameW, rail.frameH, x0, y + 2, x1 - x0 + 6, rail.frameH);
  // campana de mostrador
  const bx = x1 + 12;
  const shake = rang ? ((Math.floor(t / 50) & 1) ? 1 : -1) : 0;
  r.img(gfx.get('ui/campana'), bx + shake, y + 6, { frame: rang ? 1 : 0 });
  // Quillito corre hacia la campana: un ciclo de carrera por beat, sprint al final
  const p = Math.max(0, Math.min(1, t / total));
  const rx = x0 + Math.round((x1 - x0 - 8) * p);
  const beatsLeft = (total - t) / msPerBeat;
  const q = gfx.get('characters/quillito-mini');
  const cyc = Math.floor((t / msPerBeat) * 4) % 4;
  const frame = rang ? 6 : beatsLeft <= 3 ? 4 + (Math.floor((t / msPerBeat) * 4) % 2) : cyc;
  r.img(q, rang ? bx - 14 : rx + 4, y + 6, { frame });
  if (!rang && beatsLeft <= 3 && beatsLeft > 0) {
    const n = Math.ceil(beatsLeft), age = ((3 - beatsLeft) % 1) * msPerBeat;
    const f = display.at(age < 80 ? 24 : 20);
    r.text(String(n), bx - 24, y + 4 - f.bodyHeight - (age < 80 ? 1 : 0), n === 1 ? C.YELLOW : C.WHITE, { align: 'center', font: f, outline: C.INK });
  }
}

/** Oscurece un area con tinta translucida pareja (alpha 0..255). */
export function dim(r: Renderer, rect: Rect, alpha = 150): void {
  r.rectRGBA(rect.x, rect.y, rect.w, rect.h, ((r.color(C.INK) & 0xffffff) | (alpha << 24)) >>> 0);
}
