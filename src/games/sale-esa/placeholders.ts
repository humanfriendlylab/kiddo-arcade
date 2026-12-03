// Provisorios de Sale esa: el arte por codigo del greybox, exportado a PNG
// (npm run assets) hasta que la diseñadora entregue los definitivos.
// Las burgers vienen del kit compartido (../_shared/placeholders.ts).
import { registerPlaceholder } from '../../assets/placeholders';
import type { Renderer } from '../../engine/fb';
import { C } from '../../engine/palette';
import { bigText } from '../_shared/placeholders';
import { BURGERS } from './logic';

const B1 = 16; // banco carne-pan
const B2 = 32; // banco cocina
const P = { bunLight: B1 + 12, bunShadow: B1 + 14 };
const K = { steelLight: B2 + 4, steel: B2 + 5, steelShadow: B2 + 6, tile: B2 + 12, tileShadow: B2 + 13, wood: B2 + 14, woodShadow: B2 + 15 };

/** Sellos del ticket, en el orden de frameNames de sale-esa/sello. */
export const STAMPS = [
  { text: 'SALE!', c: C.GREEN },
  { text: 'SALE ESA!', c: C.GREEN },
  { text: 'ESA NO!', c: C.RED },
  { text: 'SE ENFRIÓ!', c: C.RED },
] as const;

registerPlaceholder('sale-esa/fondo', (r) => drawBackdrop(r, 160, 240));
// ticket de 100x50 + pinza arriba (4 px) + serrucho abajo (2 px); ancla en la pinza
registerPlaceholder('sale-esa/ticket', (r, f) => drawTicket(r, 0, 4, BURGERS[f]));
registerPlaceholder('sale-esa/sello', (r, f) => drawStamp(r, 29, 1, STAMPS[f].text, STAMPS[f].c));
// lugar de 50 px de ancho: el cuadro empieza 2 px adentro y 46 px debajo de su borde superior
registerPlaceholder('sale-esa/lugar', (r, f) => drawSlot(r, -2, -46, 50, BURGERS[f]));
registerPlaceholder('sale-esa/punto', (r, f) => r.ellipse(0, 0, 8, 8, [C.CREAM, C.GREEN, C.RED][f], C.INK));
registerPlaceholder('sale-esa/error', (r) => drawX(r, 15, 14));

function drawBackdrop(r: Renderer, w: number, h: number): void {
  // Pared de azulejos y pasaplatos de acero
  r.rect(0, 0, w, 124, K.tile);
  for (let y = 0; y < 124; y += 16) r.rect(0, y, w, 1, K.tileShadow);
  for (let y = 0; y < 124; y += 16) for (let x = (y / 16) % 2 ? 8 : 0; x < w; x += 16) r.rect(x, y, 1, 16, K.tileShadow);
  r.rect(0, 50, w, 4, K.steelLight);
  r.rect(0, 54, w, 2, K.steelShadow);
  // Mostrador de madera
  r.rect(0, 124, w, h - 124, K.wood);
  r.rect(0, 124, w, 2, P.bunLight);
  r.rect(0, 126, w, 2, K.woodShadow);
  r.dither(0, 220, w, h - 220, K.woodShadow, 6);
}

function drawTicket(r: Renderer, x: number, y: number, b: string): void {
  const w = 100, h = 50;
  // pinza del pasaplatos
  r.rect(x + w / 2 - 6, y - 4, 12, 6, K.steel);
  r.frame(x + w / 2 - 6, y - 4, 12, 6, C.INK);
  r.rect(x, y, w, h, C.WHITE);
  r.frame(x, y, w, h, C.INK);
  // borde inferior serrucho
  for (let i = 0; i < w; i += 4) r.rect(x + i + 1, y + h, 2, 2, C.WHITE);
  r.text('KIDDO', x + 6, y + 5, C.ORANGE);
  r.rect(x + 4, y + 14, w - 8, 1, C.GRAY);
  bigText(r, b, x + w / 2, y + 21, C.INK, 2);
}

/** Sello de 11 px de alto centrado en cx (el acento de la Ó asoma 1 px arriba). */
function drawStamp(r: Renderer, cx: number, y: number, stamp: string, stampC: number): void {
  const sw = r.measure(stamp) + 8;
  r.rect(cx - sw / 2, y, sw, 11, stampC);
  r.frame(cx - sw / 2, y, sw, 11, C.INK);
  r.text(stamp, cx, y + 2, stampC === C.GREEN ? C.INK : C.WHITE, { align: 'center' });
}

function drawSlot(r: Renderer, x: number, y: number, w: number, b: string): void {
  // Papel de envolver bajo la burger
  r.rect(x + 3, y + 46, w - 6, 12, C.CREAM);
  r.frame(x + 3, y + 46, w - 6, 12, P.bunShadow);
  // Plaquita con el nombre
  r.rect(x + 2, y + 61, w - 4, 11, C.YELLOW_LIGHT);
  r.frame(x + 2, y + 61, w - 4, 11, C.INK);
  r.text(b, x + w / 2, y + 63, C.INK, { align: 'center' });
}

function drawX(r: Renderer, cx: number, cy: number): void {
  for (let d = -1; d <= 1; d++) {
    r.line(cx - 14 + d, cy - 14, cx + 14 + d, cy + 14, C.RED);
    r.line(cx + 14 + d, cy - 14, cx - 14 + d, cy + 14, C.RED);
  }
}
