// Prueba comparativa de resolucion (?res=144|180|216|270).
// Misma composicion, dibujada NATIVAMENTE a la densidad de cada resolucion
// (no es un reescalado): asi se compara legibilidad, densidad y fidelidad.
// El texto usa la misma fuente 5x7 en todas: muestra cuanto ocupa relativo.
import type { Renderer } from '../engine/fb';
import { C } from '../engine/palette';
import { drawBorder, drawLives, drawTimer } from './hud';
import { screenRect, stageRect } from './layout';

const B1 = 16, B2 = 32;

export function renderResDemo(r: Renderer, coreW: number, t: number): void {
  const scr = screenRect(r.fb.w, r.fb.h, coreW);
  const stg = stageRect(scr, coreW);
  const k = coreW / 180;
  r.resetView();
  drawBorder(r, r.fb.w, r.fb.h, 0);
  r.rect(scr.x, scr.y, scr.w, scr.h, C.INK);
  drawLives(r, scr.x + 8, scr.y + Math.round(14 * k), 3);
  r.text(`${coreW}x${Math.round((coreW * 16) / 9)}`, scr.x + scr.w - 8, scr.y + Math.round(11 * k), C.CREAM, { align: 'right' });

  r.setView(stg.x, stg.y, stg.w, stg.h);
  const w = stg.w, h = stg.h;
  const tile = Math.round(16 * k), wall = Math.round(96 * k);
  r.rect(0, 0, w, wall, B2 + 12);
  for (let y = 0; y < wall; y += tile) r.rect(0, y, w, 1, B2 + 13);
  for (let y = 0; y < wall; y += tile) for (let x = (y / tile) % 2 ? tile / 2 : 0; x < w; x += tile) r.rect(x, y, 1, tile, B2 + 13);
  r.rect(0, wall, w, Math.round(8 * k), B2 + 4);
  r.rect(0, wall + Math.round(8 * k), w, h, B2 + 7);
  r.dither(0, wall + Math.round(10 * k), w, Math.round(40 * k), B2 + 8, 6);
  // Patty que cicla crudo -> dorado -> quemado cada 6 s, con salto de vuelta
  const cyc = (t % 6000) / 6000;
  const [fill, shade, light] = cyc < 0.45 ? [B1 + 5, B1 + 6, B1 + 4] : cyc < 0.7 ? [B1 + 8, B1 + 9, B1 + 7] : [B1 + 10, B1 + 11, B1 + 11];
  const pw = Math.round(76 * k), ph = Math.round(40 * k);
  const lift = cyc > 0.55 && cyc < 0.62 ? Math.round(Math.sin(((cyc - 0.55) / 0.07) * Math.PI) * 22 * k) : 0;
  const px = Math.round(w / 2 - pw / 2), py = Math.round(150 * k - ph / 2) - lift;
  r.ellipse(px, py + Math.max(2, Math.round(3 * k)), pw, ph, shade, C.INK);
  r.ellipse(px, py, pw, ph - Math.max(2, Math.round(3 * k)), fill, C.INK);
  r.dither(px + Math.round(10 * k), py + Math.round(4 * k), pw * 0.45, Math.round(6 * k), light, 8, px, py);
  const f = Math.floor(t / 90);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + (f % 3) * 0.2;
    const rr = pw / 2 + 6 * k + ((f + i) % 3);
    r.pset(w / 2 + Math.cos(a) * rr, 150 * k + 4 * k + Math.sin(a) * rr * 0.5, (f + i) % 2 ? B2 + 10 : B2 + 9);
  }
  r.rect(0, 28 * k, w, 21, C.YELLOW);
  r.frame(0, 28 * k, w, 21, C.INK);
  r.text('DALA VUELTA!', w / 2, 28 * k + 7, C.INK, { align: 'center' });
  r.text('ESPERÁ EL DORADO', w / 2, 204 * k, C.CREAM, { align: 'center', outline: C.INK });
  r.resetView();
  r.frame(stg.x - 1, stg.y - 1, stg.w + 2, stg.h + 2, C.CREAM);
  const total = 6857;
  drawTimer(r, { x: scr.x, y: stg.y + stg.h, w: scr.w, h: scr.y + scr.h - (stg.y + stg.h) }, t % total, total, 60000 / 140, false);
}
