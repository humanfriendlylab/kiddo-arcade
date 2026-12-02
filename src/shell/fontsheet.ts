// ?fonts: muestra la fuente de titulares rasterizada a varios tamaños (revision).
import type { Renderer } from '../engine/fb';
import { C } from '../engine/palette';
import { display } from '../assets/fonts';

export function renderFontSheet(r: Renderer): void {
  r.resetView();
  r.clear(C.SKY);
  let y = 8;
  for (const px of [10, 12, 14, 16, 20, 24]) {
    const f = display.at(px);
    r.text(`Dala vuelta! ${px}`, 6, y, C.WHITE, { font: f, outline: C.INK });
    y += f.lineHeight + 6;
  }
  r.text('ÁÉÍÓÚ ñ ¿Llená? 3·2·1', 6, y + 4, C.YELLOW, { font: display.at(14), outline: C.INK });
  r.text('JUGAR  Cómo se juega', 6, y + 28, C.INK, { font: display.at(12) });
  r.text('PEDIDO 07  1250', 6, y + 48, C.INK);
}
