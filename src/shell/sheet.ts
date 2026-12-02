// Hoja de contactos (?sheet): todos los graficos del manifiesto a 1x, sobre crema
// y sobre celeste, para revisar silueta y lectura a tamano real.
import type { Renderer } from '../engine/fb';
import { C } from '../engine/palette';
import { gfx } from '../assets/gfx';

export function renderSheet(r: Renderer, t: number): void {
  r.resetView();
  r.clear(C.INK);
  let x = 4, y = 4, rowH = 0;
  for (const id of gfx.specs.keys()) {
    const g = gfx.get(id);
    if (x + g.frameW + 4 > r.fb.w) { x = 4; y += rowH + 6; rowH = 0; }
    r.rect(x - 1, y - 1, g.frameW + 2, g.frameH + 2, Math.floor(y / 40) % 2 ? C.SKY : C.CREAM);
    r.img(g, x + g.ax, y + g.ay, { frame: Math.floor(t / 250) % g.frames });
    x += g.frameW + 6;
    rowH = Math.max(rowH, g.frameH);
  }
}
