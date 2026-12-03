// Provisorios de Dale sabor: el arte por codigo del greybox, exportado a PNG
// (npm run assets) hasta que la diseñadora entregue los definitivos.
// Cambio respecto del greybox: el cono mide lo mismo que su zona de juego
// (ZONE_W = 44 px); antes media 36-40 px y la sal contaba fuera del dibujo.
import { registerPlaceholder } from '../../assets/placeholders';
import type { Renderer } from '../../engine/fb';
import { C } from '../../engine/palette';
import { ZONE_W } from './logic';

const B1 = 16;
const B2 = 32;
const K = {
  steelLight: B2 + 4, steel: B2 + 5, steelShadow: B2 + 6,
  tile: B2 + 12, tileShadow: B2 + 13,
};
const FRY = { light: B1 + 12, fill: B1 + 13, shade: B1 + 14 };

// --- dale-sabor/cono: cuadro ZONE_W x 76, ancla (ZONE_W/2, 30) = centro de la boca
const CX = ZONE_W / 2;
const TOP = 30; // boca del cono dentro del cuadro
const BOTTOM = TOP + 44; // punta
const HALF = ZONE_W / 2 - 2; // el aro de la boca (con contorno) ocupa todo el ancho de la zona
const FRIES = 7;
const FRY_GAP = 5;

registerPlaceholder('dale-sabor/cono', (r, f) => (f === 1 ? drawSaltZone(r) : drawCone(r)));
registerPlaceholder('dale-sabor/salero', (r, f) => drawShaker(r, f));
registerPlaceholder('dale-sabor/sal-desbordada', (r) => r.ellipse(2, 1, 28, 10, C.WHITE, C.GRAY));
registerPlaceholder('dale-sabor/fondo', (r) => drawKitchen(r, 160, 240));

function fry(i: number): { x: number; y: number; h: number } {
  const x = CX - Math.floor((FRIES * FRY_GAP - 1) / 2) + i * FRY_GAP;
  const y = TOP - 26 + ((i * 5) % 4) * 3 + (i % 2) * 2;
  return { x, y, h: TOP - y + 4 };
}

/** Cono de papel Kiddo con papas que asoman. */
function drawCone(r: Renderer): void {
  for (let i = 0; i < FRIES; i++) {
    const { x, y, h } = fry(i);
    r.rect(x - 1, y - 1, 6, h + 1, C.INK);
    r.rect(x, y, 4, h, FRY.fill);
    r.rect(x, y, 1, h, FRY.light);
    r.rect(x + 3, y + 1, 1, h - 1, FRY.shade);
  }
  // cono (trapecio invertido que termina en punta)
  for (let y = TOP; y <= BOTTOM; y++) {
    const p = (y - TOP) / (BOTTOM - TOP);
    const hw = Math.max(1, Math.round(HALF * (1 - p * 0.85)));
    // papel azul Kiddo con sombra a la derecha y una costura en diagonal
    r.rect(CX - hw, y, hw * 2, 1, C.BLUE);
    r.rect(CX + Math.round(hw * 0.4), y, Math.ceil(hw * 0.6), 1, C.BLUE_MID);
    r.pset(CX - hw + Math.round(hw * 1.2 * p) + 2, y, C.SKY);
    r.pset(CX - hw, y, C.INK);
    r.pset(CX + hw - 1, y, C.INK);
  }
  // logo: circulo naranja
  r.ellipse(CX - 5, TOP + 8, 10, 10, C.ORANGE, C.INK);
  r.rect(CX - HALF - 1, TOP - 1, HALF * 2 + 2, 3, C.CREAM);
  r.frame(CX - HALF - 2, TOP - 2, HALF * 2 + 4, 5, C.INK);
  r.rect(CX - 3, BOTTOM, 6, 1, C.INK);
}

/** Cuadro 'zona-sal': donde el codigo espolvorea la sal (relleno visible de cada papa). */
function drawSaltZone(r: Renderer): void {
  for (let i = 0; i < FRIES; i++) {
    const { x, y } = fry(i);
    r.rect(x, y, 4, TOP - 2 - y, C.WHITE);
  }
}

/** Salero dado vuelta: cuerpo de vidrio arriba, tapa con agujeros abajo. 0 quieto, 1 agarrado, 2 agitando. */
function drawShaker(r: Renderer, f: number): void {
  const held = f >= 1, moving = f === 2;
  const x = 1, y = 1;
  // cuerpo de vidrio con sal
  r.rect(x, y, 14, 20, C.WHITE);
  r.dither(x + 1, y + 1, 12, 10, C.GRAY, 8, x, y);
  r.rect(x + 2, y + 3, 2, 14, C.SKY_LIGHT); // brillo del vidrio
  r.frame(x - 1, y - 1, 16, 22, C.INK);
  // etiqueta naranja (se ilumina con el dedo apoyado)
  r.rect(x + 1, y + 9, 12, 5, held ? C.YELLOW : C.ORANGE);
  // tapa de acero con agujeros hacia abajo
  r.rect(x + 1, y + 21, 12, 7, held ? K.steelLight : K.steel);
  r.frame(x, y + 20, 14, 9, C.INK);
  for (let i = 0; i < 3; i++) r.pset(x + 3 + i * 4, y + 27, C.INK);
  // chorrito justo debajo mientras se agita
  if (moving) for (let i = 0; i < 3; i++) r.rect(x + 3 + i * 4, y + 30 + (i % 2), 1, 2, C.WHITE);
}

function drawKitchen(r: Renderer, w: number, h: number): void {
  r.rect(0, 0, w, 100, K.tile);
  for (let y = 0; y < 100; y += 16) r.rect(0, y, w, 1, K.tileShadow);
  for (let y = 0; y < 100; y += 16) for (let x = (y / 16) % 2 ? 8 : 0; x < w; x += 16) r.rect(x, y, 1, 16, K.tileShadow);
  r.rect(0, 100, w, h - 100, C.CREAM);
  r.dither(0, 100, w, h - 100, C.GRAY, 4);
  r.rect(0, 100, w, 2, K.steelLight);
  r.rect(0, 102, w, 1, K.steelShadow);
  r.rect(0, 196, w, h - 196, K.steelShadow);
  r.rect(0, 196, w, 1, C.INK);
}
