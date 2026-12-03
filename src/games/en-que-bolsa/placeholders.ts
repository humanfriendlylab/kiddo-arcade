// Provisorios de ¿En qué bolsa?: el arte por codigo del greybox, exportado a
// PNG (npm run assets) hasta que la diseñadora entregue los definitivos.
// Las burgers vienen del kit compartido (../_shared/placeholders.ts).
import { registerPlaceholder } from '../../assets/placeholders';
import type { Renderer } from '../../engine/fb';
import { C } from '../../engine/palette';
import { bigText } from '../_shared/placeholders';
import { BURGERS } from './logic';

const B1 = 16; // banco carne-pan
const B2 = 32; // banco cocina
const P = { bun: B1 + 13, bunShadow: B1 + 14 };
const K = { steelLight: B2 + 4, steel: B2 + 5, steelShadow: B2 + 6, tile: B2 + 12, tileShadow: B2 + 13, woodShadow: B2 + 15 };
// Papel madera de las bolsas (derivado de madera/pan, banco 2 y 1)
const BAG = { paper: P.bunShadow, light: P.bun, shadow: K.woodShadow };

/** Sellos del ticket, en el orden de frameNames de en-que-bolsa/sello. */
const STAMPS = [
  { text: 'AHÍ ESTÁ!', c: C.GREEN },
  { text: 'ESA NO ERA!', c: C.RED },
  { text: 'SE ENFRIÓ!', c: C.RED },
] as const;

registerPlaceholder('en-que-bolsa/fondo', (r) => drawBackdrop(r, 160, 240));
// ticket de 108x48 + pinza arriba (4 px) + serrucho abajo (2 px); ancla en la pinza.
// Cuadro 0: revelado (MIRÁ BIEN...); 1-3: pregunta por CHEESE, MELVIN, PARK.
registerPlaceholder('en-que-bolsa/ticket', (r, f) =>
  f === 0 ? drawTicket(r, 0, 4, 'MIRÁ BIEN...', null) : drawTicket(r, 0, 4, 'DÓNDE ESTÁ', BURGERS[f - 1]));
registerPlaceholder('en-que-bolsa/sello', (r, f) => drawStamp(r, 32, 1, STAMPS[f].text, STAMPS[f].c));
registerPlaceholder('en-que-bolsa/papel', (r) => {
  r.rect(0, 0, 44, 12, C.CREAM);
  r.frame(0, 0, 44, 12, P.bunShadow);
});
registerPlaceholder('en-que-bolsa/bolsa', (r) => drawBag(r, 22, 62));
registerPlaceholder('en-que-bolsa/bolsa-abierta', (r) => drawOpenBag(r, 22, 28));
registerPlaceholder('en-que-bolsa/error', (r) => drawX(r, 13, 12));

function drawBackdrop(r: Renderer, w: number, h: number): void {
  r.rect(0, 0, w, 116, K.tile);
  for (let y = 0; y < 116; y += 16) r.rect(0, y, w, 1, K.tileShadow);
  for (let y = 0; y < 116; y += 16) for (let x = (y / 16) % 2 ? 8 : 0; x < w; x += 16) r.rect(x, y, 1, 16, K.tileShadow);
  r.rect(0, 50, w, 4, K.steelLight);
  r.rect(0, 54, w, 2, K.steelShadow);
  // Mostrador de despacho (acero) para que las bolsas de papel contrasten
  r.rect(0, 116, w, h - 116, K.steel);
  r.rect(0, 116, w, 2, K.steelLight);
  r.rect(0, 118, w, 1, K.steelShadow);
  r.dither(0, 210, w, h - 210, K.steelShadow, 6);
}

function drawTicket(r: Renderer, x: number, y: number, line1: string, name: string | null): void {
  const w = 108, h = 48;
  r.rect(x + w / 2 - 6, y - 4, 12, 6, K.steel);
  r.frame(x + w / 2 - 6, y - 4, 12, 6, C.INK);
  r.rect(x, y, w, h, C.WHITE);
  r.frame(x, y, w, h, C.INK);
  for (let i = 0; i < w; i += 4) r.rect(x + i + 1, y + h, 2, 2, C.WHITE);
  r.text(line1, x + w / 2, y + 7, C.SLATE, { align: 'center' });
  if (name) bigText(r, `${name}?`, x + w / 2, y + 18, C.INK, 2);
}

/** Sello de 11 px de alto centrado en cx (los acentos asoman 1 px arriba). */
function drawStamp(r: Renderer, cx: number, y: number, stamp: string, stampC: number): void {
  const sw = r.measure(stamp) + 8;
  r.rect(cx - sw / 2, y, sw, 11, stampC);
  r.frame(cx - sw / 2, y, sw, 11, C.INK);
  r.text(stamp, cx, y + 2, stampC === C.GREEN ? C.INK : C.WHITE, { align: 'center' });
}

/** Bolsa de papel Kiddo cerrada, apoyada en bottom. */
function drawBag(r: Renderer, cx: number, bottom: number): void {
  const bw = 44, bh = 60;
  const x = cx - bw / 2, y = bottom - bh;
  r.rect(x, y, bw, bh, BAG.paper);
  r.rect(x + bw - 6, y, 6, bh, BAG.shadow); // fuelle lateral
  r.rect(x, y, bw, 8, BAG.light); // doblez de arriba
  for (let i = 0; i < bw; i += 4) r.rect(x + i, y - 2, 2, 2, BAG.light); // borde serrucho
  r.rect(x, y + 8, bw, 1, BAG.shadow);
  r.frame(x, y, bw, bh, C.INK);
  // sello Kiddo: Kiddito naranja con contorno azul
  const lx = cx - 3, ly = y + 30;
  r.ellipse(lx - 11, ly - 11, 22, 22, C.CREAM, C.BLUE);
  r.ellipse(lx - 8, ly - 8, 16, 16, C.ORANGE, C.BLUE);
  r.rect(lx - 4, ly - 2, 3, 3, C.BLUE);
  r.rect(lx + 2, ly - 2, 3, 3, C.BLUE);
  r.text('KIDDO', cx - 3, y + bh - 10, C.BLUE, { align: 'center' });
}

/** Bolsa abierta: solo el frente bajo (la burger asoma por arriba), apoyada en bottom. */
function drawOpenBag(r: Renderer, cx: number, bottom: number): void {
  const bw = 44, bh = 26;
  const x = cx - bw / 2, y = bottom - bh;
  r.rect(x, y, bw, bh, BAG.paper);
  r.rect(x + bw - 6, y, 6, bh, BAG.shadow);
  for (let i = 0; i < bw; i += 4) r.rect(x + i, y - 2, 2, 2, BAG.paper);
  r.frame(x, y, bw, bh, C.INK);
  r.text('KIDDO', cx - 3, y + bh - 10, C.BLUE, { align: 'center' });
}

function drawX(r: Renderer, cx: number, cy: number): void {
  for (let d = -1; d <= 1; d++) {
    r.line(cx - 12 + d, cy - 12, cx + 12 + d, cy + 12, C.RED);
    r.line(cx + 12 + d, cy - 12, cx - 12 + d, cy + 12, C.RED);
  }
}
