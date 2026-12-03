// Provisorios de Hasta ahí: formas legibles con colores de marca, NO arte final.
// `npm run assets` los exporta a PNG marcados; la diseñadora los reemplaza
// respetando tamaño, ancla y puntos del manifiesto. El vaso son 3 capas que se
// dibujan en orden: vaso-atras, (gaseosa por codigo, recortada con vaso-mascara),
// vaso-frente. Los recursos 'soft' llevan alfa real (plastico transparente).
import { registerPlaceholder } from '../../assets/placeholders';
import type { Renderer } from '../../engine/fb';
import { C, PALETTE } from '../../engine/palette';
import { GLASS, GLASS_FRAME, innerHalf, outerHalf } from './logic';

const B1 = 16, B2 = 32;
const K = { steelL: B2 + 4, steel: B2 + 5, steelD: B2 + 6, cola: B1 + 10, colaD: B1 + 11, colaL: B1 + 9, colaB: B1 + 8, bubble: B1 + 7 };

/** Pixel con alfa real (composicion "over" sobre lo ya pintado, que puede ser transparente). */
function over(r: Renderer, x: number, y: number, c: number, a: number): void {
  if (x < 0 || y < 0 || x >= r.viewW || y >= r.viewH) return;
  const i = (Math.round(y) + r.oy) * r.fb.w + Math.round(x) + r.ox;
  const d = r.fb.pix[i], s = PALETTE.base[c];
  const sa = a / 255, da = (d >>> 24) / 255;
  const oa = sa + da * (1 - sa);
  if (oa <= 0) return;
  const ch = (sh: number) => Math.round((((s >>> sh) & 255) * sa + ((d >>> sh) & 255) * da * (1 - sa)) / oa) & 255;
  r.fb.pix[i] = ((Math.round(oa * 255) << 24) | (ch(16) << 16) | (ch(8) << 8) | ch(0)) >>> 0;
}

// Coordenadas: los pintores del vaso trabajan en px del escenario y los pasan al cuadro.
const OX = GLASS.cx - GLASS_FRAME.ax, OY = GLASS.rimY - GLASS_FRAME.ay;
const each = (fn: (X: number, Y: number, fx: number, fy: number) => void) => {
  for (let fy = 0; fy < GLASS_FRAME.h; fy++) for (let fx = 0; fx < GLASS_FRAME.w; fx++) fn(fx + OX + 0.5, fy + OY + 0.5, fx, fy);
};
const inEllipse = (X: number, Y: number, cy: number, hw: number) => {
  const hh = hw * GLASS.ellipse;
  return ((X - GLASS.cx) / hw) ** 2 + ((Y - cy) / hh) ** 2 <= 1;
};
/** Interior del vaso: elipse de la boca + tronco ahusado + elipse del fondo. */
export function insideGlass(X: number, Y: number): boolean {
  if (Y < GLASS.rimY) return inEllipse(X, Y, GLASS.rimY, innerHalf(GLASS.rimY));
  if (Y > GLASS.floorY) return inEllipse(X, Y, GLASS.floorY, innerHalf(GLASS.floorY));
  return Math.abs(X - GLASS.cx) <= innerHalf(Y);
}
/** Boca: 0 = afuera o abertura, 1 = contorno (tinta), 2 = labio (blanco), 3 = labio grueso (solo adelante). */
const inRim = (X: number, Y: number) => inEllipse(X, Y, GLASS.rimY, GLASS.rimW / 2);
const rimEdge = (X: number, Y: number) => inRim(X, Y) && (!inRim(X - 1, Y) || !inRim(X + 1, Y) || !inRim(X, Y - 1) || !inRim(X, Y + 1));
const near = (f: (X: number, Y: number) => boolean, X: number, Y: number) => f(X - 1, Y) || f(X + 1, Y) || f(X, Y - 1) || f(X, Y + 1);
const rimLip = (X: number, Y: number) => inRim(X, Y) && !rimEdge(X, Y) && near(rimEdge, X, Y);
function rimPart(X: number, Y: number): number {
  if (!inRim(X, Y)) return 0;
  if (rimEdge(X, Y)) return 1;
  if (rimLip(X, Y)) return 2;
  if (Y >= GLASS.rimY && rimLip(X, Y - 1)) return 3;
  return 0;
}

// ------------------------------------------------------------------ mascara del interior
registerPlaceholder('hasta-ahi/vaso-mascara', (r) => each((X, Y, fx, fy) => { if (insideGlass(X, Y)) r.pset(fx, fy, C.WHITE); }));

// ------------------------------------------------------------------ vaso: atras
// Pared del fondo (apenas blanca), mitad de atras de la boca y del fondo.
registerPlaceholder('hasta-ahi/vaso-atras', (r) => {
  each((X, Y, fx, fy) => {
    if (insideGlass(X, Y)) {
      over(r, fx, fy, C.WHITE, 46);
      const dx = X - GLASS.cx, hw = innerHalf(Math.max(GLASS.rimY, Math.min(GLASS.floorY, Y)));
      if (Math.abs(dx + hw * 0.45) < 1 || Math.abs(dx - hw * 0.3) < 0.6) over(r, fx, fy, C.WHITE, 60); // brillos de la pared de atras
      if (Y > GLASS.floorY - 1 && Y < GLASS.floorY && Math.abs(dx) < hw - 2) over(r, fx, fy, C.WHITE, 110);
    }
    if (Y < GLASS.rimY) {
      const p = rimPart(X, Y);
      if (p === 1) r.pset(fx, fy, C.INK);
      else if (p === 2) r.pset(fx, fy, C.WHITE);
    }
  });
});

// ------------------------------------------------------------------ vaso: frente
// Paredes, mitad de adelante de la boca, base gruesa, franja a cuadros Kiddo y reflejos.
const BAND = [168, 180]; // franja a cuadros (y en el escenario, sobre los costados)
registerPlaceholder('hasta-ahi/vaso-frente', (r) => {
  each((X, Y, fx, fy) => {
    const dx = X - GLASS.cx;
    const oh = outerHalf(Math.min(Y, GLASS.baseY));
    const insideBody = Y >= GLASS.rimY && Y <= GLASS.baseY && Math.abs(dx) <= oh;
    const arc = (hw: number) => hw * GLASS.ellipse * Math.sqrt(Math.max(0, 1 - (dx / hw) ** 2));
    // plastico: un velo blanco muy suave
    if (insideBody || insideGlass(X, Y)) over(r, fx, fy, C.WHITE, 26);
    // base gruesa (entre el fondo interior y la base)
    const baseArc = arc(GLASS.baseW / 2);
    if (Y > GLASS.floorY + 2 && Y <= GLASS.baseY + baseArc && Math.abs(dx) <= outerHalf(GLASS.baseY)) {
      over(r, fx, fy, C.WHITE, 120);
      over(r, fx, fy, C.SKY_LIGHT, 60);
      if (Y > GLASS.baseY + baseArc - 1.2) r.pset(fx, fy, C.INK);
    }
    // franja a cuadros (curvada como el frente del vaso)
    if (insideBody) {
      const a = arc(oh);
      const y0 = BAND[0] + a, y1 = BAND[1] + a;
      if (Y >= y0 && Y < y1) {
        const cell = (Math.floor((X - (GLASS.cx - oh)) / 4) + Math.floor((Y - y0) / 4)) % 2;
        r.pset(fx, fy, cell ? C.ORANGE : C.WHITE);
      }
      if (Math.abs(Y - y0) < 0.5 || Math.abs(Y - y1) < 0.5) r.pset(fx, fy, C.INK);
    }
    // reflejos verticales (izquierda fuerte, derecha suave)
    if (Y > GLASS.rimY + 6 && Y < GLASS.floorY - 4) {
      const ih = innerHalf(Y);
      const l = dx + ih;
      if (l >= 4 && l < 6) over(r, fx, fy, C.WHITE, l < 5 ? 170 : 110);
      if (l >= 9 && l < 10 && Y > GLASS.rimY + 20 && Y < GLASS.floorY - 30) over(r, fx, fy, C.WHITE, 80);
      const rr = ih - dx;
      if (rr >= 3 && rr < 4) over(r, fx, fy, C.WHITE, 90);
    }
    // paredes: contorno + espesor del plastico
    if (Y >= GLASS.rimY && Y <= GLASS.baseY + 1) {
      const e = Math.abs(dx) - oh;
      if (e > -0.5 && e <= 0.5) r.pset(fx, fy, C.INK);
      else if (e > -1.5 && e <= -0.5) over(r, fx, fy, C.SKY_LIGHT, 200);
    }
    // mitad de adelante de la boca (labio grueso)
    if (Y >= GLASS.rimY) {
      const p = rimPart(X, Y);
      if (p === 1) r.pset(fx, fy, C.INK);
      else if (p === 2) r.pset(fx, fy, C.WHITE);
      else if (p === 3) over(r, fx, fy, C.WHITE, 170);
    }
  });
  // destello en la boca
  const sx = GLASS.cx - 22 - OX, sy = GLASS.rimY + 5 - OY;
  r.rect(sx - 2, sy, 5, 1, C.WHITE);
  r.rect(sx, sy - 2, 1, 5, C.WHITE);
});

// ------------------------------------------------------------------ texturas de gaseosa y espuma
// Se repiten (tile) dentro del vaso; el codigo las desplaza para que suban las burbujas.
const hash = (x: number, y: number) => {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
registerPlaceholder('hasta-ahi/liquido', (r) => {
  for (let y = 0; y < 32; y++)
    for (let x = 0; x < 32; x++) {
      const v = hash(x, y);
      r.pset(x, y, v < 0.08 ? K.colaD : v > 0.93 ? K.colaL : K.cola);
    }
  // burbujitas
  for (const [bx, by] of [[4, 5], [19, 2], [11, 14], [27, 11], [6, 23], [22, 26], [15, 30]]) {
    r.pset(bx, by, K.bubble);
    r.pset(bx, by + 1, K.colaB);
  }
});
registerPlaceholder('hasta-ahi/espuma', (r) => {
  for (let y = 0; y < 8; y++)
    for (let x = 0; x < 32; x++) {
      const v = hash(x + 7, y + 3);
      r.pset(x, y, v < 0.18 ? C.YELLOW_LIGHT : v > 0.85 ? C.WHITE : C.CREAM);
    }
  for (const [bx, by] of [[3, 2], [12, 5], [20, 1], [27, 4], [8, 6], [17, 3]]) {
    r.pset(bx, by, C.GRAY);
    r.pset(bx + 1, by - 1, C.WHITE);
  }
});

// ------------------------------------------------------------------ maquina
// 160x80, ancla (80,0). Cuadros: quieta, sirviendo (boton encendido). Punto 'pico' = boca del pico.
registerPlaceholder('hasta-ahi/maquina', (r, f) => {
  r.rect(0, 0, 160, 46, K.steelL);
  r.rect(0, 0, 4, 46, K.steel);
  r.rect(156, 0, 4, 46, K.steel);
  r.rect(8, 0, 2, 44, C.WHITE);
  // panel naranja con el icono de gaseosa
  r.rect(24, 4, 112, 36, C.ORANGE);
  r.rect(24, 34, 112, 6, C.ORANGE_DARK);
  r.frame(23, 3, 114, 38, C.INK);
  r.frame(26, 6, 108, 32, C.CREAM);
  r.ellipse(64, 7, 32, 30, C.WHITE, C.INK);
  r.fillPoly([72, 14, 88, 14, 86, 32, 74, 32], K.cola); // vasito con gaseosa
  r.rect(72, 14, 16, 3, C.CREAM);
  r.line(84, 9, 81, 18, C.RED);
  r.line(85, 9, 82, 18, C.RED);
  for (const x of [34, 42, 118, 126]) r.ellipse(x - 2, 18, 5, 5, C.YELLOW, C.INK);
  // cornisa
  r.rect(0, 46, 160, 8, K.steel);
  r.rect(0, 46, 160, 1, C.WHITE);
  r.rect(0, 54, 160, 2, K.steelD);
  r.rect(0, 56, 160, 1, C.INK);
  // pico
  r.rect(66, 56, 28, 8, K.steelD);
  r.frame(65, 56, 30, 9, C.INK);
  r.rect(74, 64, 12, 8, K.steel);
  r.rect(75, 64, 2, 8, K.steelL);
  r.frame(73, 64, 14, 9, C.INK);
  r.rect(72, 72, 16, 4, K.steelD);
  r.frame(71, 72, 18, 5, C.INK);
  r.rect(76, 76, 8, 1, C.INK);
  // boton
  const lit = f === 1;
  r.rect(108, 57, 18, 8, lit ? C.YELLOW : C.RED);
  r.rect(110, 58, 6, 2, lit ? C.WHITE : B1 + 4);
  r.frame(107, 56, 20, 10, C.INK);
  if (lit) for (const [x0, y0, x1, y1] of [[104, 60, 101, 62], [130, 60, 133, 62], [117, 68, 117, 71]]) r.line(x0, y0, x1, y1, C.YELLOW);
});

// ------------------------------------------------------------------ fondo
// 160x240 opaco. Cuadros: normal, acierto (pared amarilla), error (pared oscura).
registerPlaceholder('hasta-ahi/fondo', (r, f) => {
  const w = 160;
  const wallA = f === 1 ? C.YELLOW : f === 2 ? C.INK : C.ORANGE;
  const wallB = f === 1 ? C.YELLOW_LIGHT : f === 2 ? C.SLATE : C.ORANGE_DARK;
  r.rect(0, 0, w, 200, wallA);
  for (let y = 0; y < 200; y += 14) {
    r.rect(0, y + 13, w, 1, wallB);
    for (let x = (y / 14) % 2 ? 7 : 0; x < w; x += 14) r.rect(x, y, 1, 13, wallB);
  }
  // mesada
  r.rect(0, 196, w, 44, K.steel);
  r.rect(0, 196, w, 2, K.steelL);
  r.dither(0, 210, w, 30, K.steelD, 5);
  // rejilla de goteo debajo del vaso
  r.rect(26, 199, 108, 9, K.steelD);
  r.frame(25, 198, 110, 11, C.INK);
  for (let x = 30; x < 130; x += 4) r.rect(x, 201, 2, 5, C.INK);
  // vaso con sorbetes (izquierda)
  for (let i = 0; i < 4; i++) {
    const x = 7 + i * 4;
    for (let y = 118 + (i % 2) * 6; y < 162; y++) r.rect(x + Math.round((y - 118) * (i - 1.5) * 0.04), y, 2, 1, (y >> 2) % 2 ? C.WHITE : C.RED);
  }
  r.rect(4, 160, 20, 38, K.steelL);
  r.rect(18, 160, 6, 38, K.steel);
  r.frame(4, 160, 20, 38, C.INK);
  // vasos apilados (derecha)
  for (let i = 0; i < 5; i++) {
    const y = 150 + i * 9;
    r.fillPoly([134, y, 156, y, 154, y + 14, 136, y + 14], C.WHITE);
    r.rect(136, y + 6, 18, 3, i % 2 ? C.ORANGE : C.CREAM);
    r.line(134, y, 156, y, C.INK);
    r.line(134, y, 136, y + 14, C.INK);
    r.line(156, y, 154, y + 14, C.INK);
  }
  r.rect(136, 196, 18, 1, C.INK);
});
