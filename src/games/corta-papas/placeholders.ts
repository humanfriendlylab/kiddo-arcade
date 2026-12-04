// Provisorios de Cortá las papas: formas legibles con colores de marca, NO arte
// final. `npm run assets` los exporta a PNG marcados; la diseñadora los reemplaza
// respetando tamaño de cuadro, ancla y puntos del manifiesto.
import { registerPlaceholder } from '../../assets/placeholders';
import type { Renderer } from '../../engine/fb';
import { C } from '../../engine/palette';
import { CUT_X, POTATO_W } from './logic';

const B1 = 16, B2 = 32;
const K = {
  steelL: B2 + 4, steel: B2 + 5, steelD: B2 + 6, tile: B2 + 12, tileD: B2 + 13, wood: B2 + 14, woodD: B2 + 15,
  skinL: B1 + 12, skin: B1 + 13, skinD: B1 + 14, eye: B1 + 9,
};

/** Recorrido por pixeles de una forma (inside) con contorno de 1 px en tinta. */
function shape(r: Renderer, x0: number, y0: number, w: number, h: number, inside: (i: number, j: number) => boolean, color: (i: number, j: number) => number): void {
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      if (!inside(i, j)) continue;
      const edge = !inside(i - 1, j) || !inside(i + 1, j) || !inside(i, j - 1) || !inside(i, j + 1);
      r.pset(x0 + i, y0 + j, edge ? C.INK : color(i, j));
    }
}

// ------------------------------------------------------------------ papa
// Cuadro 104x44, ancla (2,22) = borde izquierdo de la papa sobre su linea media.
// Cuadros: entera, corte-1, corte-2, corte-3 (queda la parte izquierda con la cara del corte).
const PH = 40;
function potatoInside(i: number, j: number, limit: number): boolean {
  if (i < 0 || j < 0 || i >= limit || j >= PH) return false;
  const u = Math.abs((i + 0.5 - POTATO_W / 2) / (POTATO_W / 2));
  const b = 1 + 0.05 * Math.sin(i * 0.33) - (i < 14 ? 0.04 : 0);
  const v = Math.abs((j + 0.5 - PH / 2) / ((PH / 2) * b));
  return Math.pow(u, 2.6) + Math.pow(v, 2.2) <= 1;
}
registerPlaceholder('corta-papas/papa', (r, f) => {
  const limit = f === 0 ? POTATO_W : CUT_X[f - 1];
  const inside = (i: number, j: number) => potatoInside(i, j, limit);
  shape(r, 2, 2, POTATO_W, PH, inside, (i, j) => {
    if (f > 0 && i >= limit - 3) return j < PH / 2 - 4 ? C.CREAM : C.YELLOW_LIGHT; // cara del corte (pulpa)
    if (j > PH - 11) return (i + j) % 3 === 0 && j < PH - 7 ? K.skin : K.skinD;
    if (j < 13 && i > 10 && i < 70 && ((i + j) & 1) === 0) return K.skinL;
    return K.skin;
  });
  // ojitos de la papa
  for (const [ex, ey] of [[18, 14], [36, 24], [58, 12], [74, 26], [88, 16], [50, 30]]) {
    if (ex + 2 < limit - 3 && inside(ex, ey) && inside(ex + 2, ey + 1)) {
      r.rect(2 + ex, 2 + ey, 2, 1, K.eye);
      r.pset(2 + ex, 3 + ey, K.skinL);
    }
  }
});

// ------------------------------------------------------------------ baston
// Cuadro 14x42, ancla al centro (7,21). Baston de papa recien cortado: cara de
// arriba clara, costado en sombra. 3 variantes para que la pila no sea uniforme.
registerPlaceholder('corta-papas/baston', (r, f) => {
  const top = f === 2 ? 4 : 2, h = 40 - top;
  const inside = (i: number, j: number) => {
    if (i < 0 || j < 0 || i >= 10 || j >= h) return false;
    const corner = (i === 0 || i === 9) && (j === 0 || j === h - 1);
    return !corner;
  };
  shape(r, 2, top, 10, h, inside, (i, j) => {
    if (f === 1 && j < 3 && i > 2 && i < 7) return K.skin; // un resto de cascara
    if (j >= h - 4) return C.YELLOW_LIGHT; // punta (cara del corte)
    if (i <= 3) return j % 9 === 4 && i === 2 ? C.WHITE : C.YELLOW_LIGHT;
    if (i >= 7) return K.skinL;
    return C.YELLOW;
  });
});

// ------------------------------------------------------------------ cuchillo + guante
// Cuadro 48x150, ancla (12,50) = filo del cuchillo sobre la linea media de la papa.
// Cuadros: arriba (levantado, listo) y abajo (golpe: el filo apoya en la linea de corte).
function knife(r: Renderer, dy: number): void {
  const bx = (y: number) => 12 + (y - 50) * 0.07; // la hoja apenas inclinada hacia la mano
  // brazo naranja de Quillito saliendo por abajo a la derecha
  for (let y = 118 + dy; y < 150; y++) {
    const cx = 22 + (y - 118) * 0.35;
    r.rect(cx - 9, y, 18, 1, C.ORANGE);
    r.rect(cx + 5, y, 4, 1, C.ORANGE_DARK);
    r.pset(cx - 10, y, C.INK);
    r.pset(cx + 9, y, C.INK);
  }
  // hoja: filo a la izquierda (sobre la linea de corte), lomo a la derecha
  for (let y = 18 + dy; y < 90 + dy; y++) {
    const k = y - dy;
    const w = k < 30 ? 2 + Math.floor((k - 18) * 0.6) : 9;
    const x = Math.round(bx(k) - 1);
    r.rect(x - 1, y, w + 2, 1, C.INK);
    r.rect(x, y, w, 1, K.steelL);
    r.pset(x, y, C.WHITE); // filo
    if (w >= 6) r.rect(x + w - 3, y, 3, 1, K.steel);
    if (w >= 8 && k % 14 === 6) r.pset(x + 3, y, C.WHITE);
  }
  r.rect(Math.round(bx(18)) - 2, 17 + dy, 3, 1, C.INK);
  // virola y mango naranja
  r.rect(Math.round(bx(90)) - 2, 90 + dy, 10, 4, K.steelD);
  r.frame(Math.round(bx(90)) - 3, 89 + dy, 12, 6, C.INK);
  r.rect(Math.round(bx(95)) - 2, 95 + dy, 7, 12, C.ORANGE_DARK);
  // guante blanco agarrando el mango (rubber hose: puño inflado)
  const gx = 4, gy = 98 + dy;
  r.ellipse(gx, gy, 30, 24, C.WHITE, C.INK);
  r.ellipse(gx + 2, gy + 14, 26, 10, C.CREAM);
  for (let i = 0; i < 3; i++) r.rect(gx + 6, gy + 6 + i * 5, 12, 1, C.INK); // dedos
  r.rect(gx + 4, gy + 3, 4, 2, C.WHITE);
  r.ellipse(gx + 20, gy + 2, 10, 9, C.WHITE, C.INK); // pulgar arriba del mango
  // puño del guante
  r.ellipse(gx + 10, gy + 20, 22, 10, C.WHITE, C.INK);
  r.rect(gx + 13, gy + 23, 16, 2, C.CREAM);
}
registerPlaceholder('corta-papas/cuchillo', (r, f) => knife(r, f === 0 ? -9 : 0));

// ------------------------------------------------------------------ guante que sostiene
// Cuadro 60x44, ancla (36,22) = borde izquierdo de la papa sobre su linea media.
// La manga ocupa los 16+ px de la izquierda: arranca fuera del escenario.
// Cuadros: agarra (dedos sobre la punta izquierda) y suelta (mano abierta, levantada).
registerPlaceholder('corta-papas/guante', (r, f) => {
  const up = f === 1 ? -6 : 0, X = 16;
  // brazo naranja que entra desde la izquierda
  r.rect(0, 22 + up, X + 8, 16, C.ORANGE);
  r.rect(0, 33 + up, X + 8, 5, C.ORANGE_DARK);
  r.rect(0, 21 + up, X + 8, 1, C.INK);
  r.rect(0, 38 + up, X + 8, 1, C.INK);
  r.ellipse(X + 4, 18 + up, 12, 24, C.WHITE, C.INK); // puño
  r.ellipse(X + 8, 8 + up, 22, 28, C.WHITE, C.INK); // palma (del lado de atras de la papa)
  if (f === 0) {
    // tres dedos apoyados arriba de la papa, apuntando a la derecha
    for (let i = 0; i < 3; i++) {
      const y = 9 + i * 7;
      r.ellipse(X + 18, y, 20 - i * 2, 8, C.WHITE, C.INK);
      r.rect(X + 20, y + 5, 12 - i * 2, 1, C.CREAM);
    }
    r.ellipse(X + 14, 30, 12, 9, C.WHITE, C.INK); // pulgar abajo
  } else {
    for (let i = 0; i < 3; i++) r.ellipse(X + 14 + i * 7, 0 + i, 8, 14, C.WHITE, C.INK); // dedos abiertos
  }
  r.rect(X + 12, 14 + up, 2, 10, C.CREAM);
});

// ------------------------------------------------------------------ tabla
// Cuadro 152x84, ancla (0,0). Tabla de madera; la papa va sobre la linea y=38 del cuadro.
registerPlaceholder('corta-papas/tabla', (r) => {
  r.rect(1, 1, 150, 76, K.woodD);
  r.rect(1, 1, 150, 2, K.wood);
  r.rect(1, 77, 150, 6, B1 + 9);
  r.frame(0, 0, 152, 84, C.INK);
  r.rect(1, 77, 150, 1, C.INK);
  for (const [gx, gy, gw] of [[8, 10, 44], [70, 6, 64], [20, 62, 52], [96, 66, 46], [40, 16, 18], [112, 28, 30], [6, 44, 20], [124, 52, 22]] as const) {
    r.rect(gx, gy, gw, 1, B1 + 9);
    r.rect(gx + 4, gy + 1, gw - 10, 1, K.wood);
  }
  r.ellipse(132, 6, 12, 8, B1 + 9, C.INK); // agujero para colgar
});

// ------------------------------------------------------------------ bandeja
// Cuadro 64x40, ancla (32,39). Cuadros: vacia, 1..5 papas, llena (6 o mas). La pila
// crece por encima del borde (hasta 14 px) para que se vea desde lejos.
registerPlaceholder('corta-papas/bandeja', (r, f) => {
  const O = 10; // margen de arriba para la pila
  r.rect(2, 6 + O, 60, 3, K.steelL); // borde de atras
  r.rect(4, 9 + O, 56, 8, K.steelD); // interior
  r.frame(1, 5 + O, 62, 13, C.INK);
  if (f > 0) {
    const top = 17 + O - Math.min(6, f) * 4 - 1;
    for (let x = 4; x < 60; x += 3) {
      const y = top + ((x * 7) % 5) + (x < 10 || x > 52 ? 3 : 0);
      r.rect(x, y, 3, 17 + O - y, (x / 3) % 2 ? C.YELLOW : K.skinL);
      r.rect(x, y, 1, 17 + O - y, C.YELLOW_LIGHT);
      r.rect(x + 2, y, 1, 17 + O - y, B1 + 13);
      r.rect(x, y - 1, 3, 1, C.INK);
    }
    // bastones cruzados arriba de la pila
    for (let k = 0; k < Math.min(f + 1, 6); k++) {
      const x = 6 + ((k * 19) % 48), y0 = top - 5 + (k % 2) * 2, d = k % 2 ? 1 : -1;
      for (let i = 0; i < 9; i++) {
        const xx = x + Math.round(i * 0.5 * d);
        r.rect(xx - 1, y0 + i, 5, 1, C.INK);
        r.rect(xx, y0 + i, 3, 1, i < 2 ? C.YELLOW_LIGHT : C.YELLOW);
      }
    }
  }
  // frente de la bandeja (tapa la base de la pila)
  r.rect(2, 17 + O, 60, 11, K.steel);
  r.rect(2, 17 + O, 60, 1, K.steelL);
  r.rect(4, 20 + O, 2, 6, K.steelL);
  r.frame(1, 16 + O, 62, 13, C.INK);
  r.rect(2, 28 + O, 60, 1, K.steelD);
});

// ------------------------------------------------------------------ fondo
// 160x240 opaco. Cuadros: normal, acierto (pared amarilla), error (pared oscura).
// La tabla va en (4,118), la bandeja apoyada en (128,108) y el pedido en la pared arriba a la izquierda.
registerPlaceholder('corta-papas/fondo', (r, f) => {
  const w = 160;
  const wallA = f === 1 ? C.YELLOW : f === 2 ? C.INK : K.tile;
  const wallB = f === 1 ? C.YELLOW_LIGHT : f === 2 ? C.SLATE : K.tileD;
  r.rect(0, 0, w, 84, wallA);
  for (let y = 0; y < 84; y += 12) {
    r.rect(0, y + 11, w, 1, wallB);
    for (let x = (y / 12) % 2 ? 6 : 0; x < w; x += 12) r.rect(x, y, 1, 11, wallB);
  }
  // guarda a cuadros Kiddo
  for (let x = 0; x < w; x += 4) {
    r.rect(x, 84, 4, 4, (x / 4) % 2 ? C.CREAM : C.ORANGE);
    r.rect(x, 88, 4, 4, (x / 4) % 2 ? C.ORANGE : C.CREAM);
  }
  // mesada de acero
  r.rect(0, 92, w, 4, K.steelL);
  r.rect(0, 96, w, 1, K.steelD);
  r.rect(0, 97, w, 143, K.steel);
  r.dither(0, 97, w, 12, K.steelD, 4);
  r.rect(0, 206, w, 1, K.steelL);
  r.rect(0, 207, w, 33, K.steelD);
  r.dither(0, 207, w, 33, K.steel, 3);
  // pomos de salsa (ketchup y mostaza) sobre la mesada
  if (f === 0) {
    sauce(r, 64, 74, C.RED, B1 + 6);
    sauce(r, 76, 76, C.YELLOW, K.skinD);
  }
});

function sauce(r: Renderer, x: number, y: number, c: number, shade: number): void {
  r.rect(x + 3, y - 5, 2, 5, c);
  r.rect(x + 1, y, 6, 3, C.CREAM);
  r.frame(x + 1, y, 6, 3, C.INK);
  r.rect(x, y + 3, 8, 20, c);
  r.rect(x + 5, y + 4, 2, 18, shade);
  r.rect(x + 1, y + 5, 1, 7, C.WHITE);
  r.frame(x, y + 3, 8, 20, C.INK);
}
