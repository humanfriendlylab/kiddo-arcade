// Hoja de contactos de arte (?sheet): dibuja los sprites a 1x sobre fondos de
// la paleta para revisar silueta y lectura a tamano real.
import type { Renderer } from '../engine/fb';
import { C } from '../engine/palette';
import { KIDDITO } from './kiddito';
import { PATTY, SPATULA, GLOVE } from '../games/vuelta-justa/art';

export function renderSheet(r: Renderer): void {
  r.resetView();
  r.clear(C.INK);
  r.rect(0, 0, r.fb.w, 64, C.CREAM);
  for (let f = 0; f < KIDDITO.frames; f++) r.spr(KIDDITO, 24 + f * 46, 63, { frame: f });
  r.rect(0, 66, r.fb.w, 64, C.SKY);
  for (let f = 0; f < KIDDITO.frames; f++) r.spr(KIDDITO, 24 + f * 46, 129, { frame: f });
  for (let f = 0; f < PATTY.frames; f++) r.spr(PATTY, 50 + (f % 3) * 100, 160 + Math.floor(f / 3) * 56, { frame: f });
  r.spr(SPATULA, 40, 340);
  r.spr(GLOVE, 120, 340);
}
