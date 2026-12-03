// Provisorios de Envuelta y lista (npm run assets los exporta a PNG marcados).
// No son arte final: fijan tamaño, encuadre y lectura para la diseñadora.
//   envuelta/papel  144x144 x2: el pliego apoyado en diagonal; frente (cara de
//                   adentro, donde se apoya la burger) y dorso (cara de afuera,
//                   la que se ve al plegar), alineados pixel a pixel.
//   envuelta/burger 64x64: burger vista desde arriba.
//   envuelta/sello  28x28: sello Kiddo que cierra el paquete.
//   envuelta/fondo  160x240 x3: mesada (normal / acierto / error).
import { registerPlaceholder } from '../../assets/placeholders';
import { hash2 } from '../../engine/bake';
import type { Renderer } from '../../engine/fb';
import { C } from '../../engine/palette';

const B1 = 16, B2 = 32;
const BUN = { light: B1 + 12, base: B1 + 13, shade: B1 + 14, cheese: B1 + 15, patty: B1 + 9, pattyD: B1 + 10 };
const K = { steelL: B2 + 4, steel: B2 + 5, steelD: B2 + 6, tile: B2 + 12 };

/** Media diagonal del pliego (de centro a esquina) = la del recurso: 144 px de punta a punta. */
const R = 72;
/** Medio lado del cuadrado de pliegue (donde va la burger). Igual a H en index.ts. */
const FOLD = 36;

registerPlaceholder('envuelta/papel', (r, f) => paper(r, f === 1));
registerPlaceholder('envuelta/burger', (r) => burger(r));
registerPlaceholder('envuelta/sello', (r) => seal(r));
registerPlaceholder('envuelta/fondo', (r, f) => counter(r, f === 1 ? 'win' : f === 2 ? 'lose' : null));

const inside = (x: number, y: number) => {
  const dx = x + 0.5 - R, dy = y + 0.5 - R;
  return Math.abs(dx) + Math.abs(dy) <= R;
};

/**
 * Papel Kiddo: guarda a cuadros de dos filas en los cuatro bordes (como el papel
 * real del local). Frente: crema encerado, con la guarda naranja y los pliegues
 * marcados. Dorso: naranja con la guarda crema. Los cuadros siguen los bordes
 * del papel, asi que en pantalla son rombos de 8 px.
 */
function paper(r: Renderer, back: boolean): void {
  for (let y = 0; y < 2 * R; y++)
    for (let x = 0; x < 2 * R; x++) {
      if (!inside(x, y)) continue;
      const dx = x + 0.5 - R, dy = y + 0.5 - R;
      const p = dx + dy, q = dy - dx;
      const e = R - Math.max(Math.abs(p), Math.abs(q)); // distancia al borde, en unidades de la guarda
      const band = e < 17 && e >= 1;
      const cell = ((Math.floor((p + 400) / 8) + Math.floor((q + 400) / 8)) & 1) === 0;
      let c: number;
      if (!back) {
        c = C.CREAM;
        if (band) c = cell ? C.ORANGE : C.CREAM;
        else if (hash2(x >> 1, y >> 1, 5) < 0.06) c = C.WHITE; // brillo del encerado
        // pliegues marcados: el cuadrado donde va la burger
        const onCrease = (Math.abs(Math.abs(dx) - FOLD) < 0.6 && Math.abs(dy) <= FOLD) || (Math.abs(Math.abs(dy) - FOLD) < 0.6 && Math.abs(dx) <= FOLD);
        if (onCrease && !band && ((x + y) >> 1) % 2 === 0) c = C.GRAY;
      } else {
        c = C.ORANGE;
        if (band) c = cell ? C.CREAM : C.ORANGE;
        else if (hash2(x >> 1, y >> 1, 9) < 0.05) c = C.ORANGE_DARK; // fibra del papel
      }
      if (!inside(x - 1, y) || !inside(x + 1, y) || !inside(x, y - 1) || !inside(x, y + 1)) c = C.INK;
      r.pset(x, y, c);
    }
}

/** Burger vista desde arriba: pan con sesamo, queso que asoma en las esquinas, canto de la carne abajo. */
function burger(r: Renderer): void {
  // carne: asoma abajo a la derecha (da espesor)
  r.ellipse(5, 8, 56, 54, BUN.pattyD, C.INK);
  r.ellipse(7, 9, 52, 50, BUN.patty);
  // queso: cuadrado girado cuyas puntas salen por debajo del pan
  const q = [32, 2, 62, 32, 32, 62, 2, 32];
  const qo = [32, 1, 63, 32, 32, 63, 1, 32];
  r.fillPoly(qo, C.INK);
  r.fillPoly(q, BUN.cheese);
  // pan
  r.ellipse(6, 5, 52, 51, BUN.base, C.INK);
  r.dither(9, 8, 46, 45, BUN.shade, 5, 0, 0);
  r.ellipse(9, 7, 42, 40, BUN.base);
  r.ellipse(12, 9, 26, 22, BUN.light);
  r.dither(10, 8, 34, 30, BUN.light, 6, 0, 0);
  r.ellipse(36, 34, 18, 16, BUN.base);
  r.dither(34, 32, 22, 20, BUN.shade, 4, 0, 0);
  // sesamo
  const seeds: [number, number][] = [[20, 16], [30, 13], [40, 18], [17, 27], [27, 24], [37, 28], [46, 28], [22, 37], [33, 36], [42, 40], [28, 46], [16, 42]];
  for (const [sx, sy] of seeds) {
    r.rect(sx, sy, 3, 2, C.CREAM);
    r.pset(sx + 2, sy + 1, BUN.shade);
  }
  r.rect(15, 11, 4, 1, C.WHITE);
  r.rect(13, 13, 2, 2, C.WHITE);
}

/** Sello redondo Kiddo (azul con borde crema y la K). */
function seal(r: Renderer): void {
  r.ellipse(0, 0, 28, 28, C.BLUE, C.INK);
  r.ellipse(3, 3, 22, 22, C.ORANGE, C.CREAM);
  r.text('K', 14, 10, C.WHITE, { align: 'center', outline: C.INK });
  r.rect(7, 6, 3, 1, C.YELLOW_LIGHT);
  r.rect(6, 7, 1, 3, C.YELLOW_LIGHT);
}

/** Mesada de acero vista desde arriba, con pared de azulejos arriba (cambia de color con el resultado). */
function counter(r: Renderer, res: 'win' | 'lose' | null): void {
  const w = 160, h = 240;
  const wallA = res === 'win' ? C.YELLOW : res === 'lose' ? C.INK : B2 + 2;
  const wallB = res === 'win' ? C.YELLOW_LIGHT : res === 'lose' ? C.SLATE : K.tile;
  r.rect(0, 0, w, 50, wallA);
  for (let y = 0; y < 42; y += 8) {
    r.rect(0, y + 7, w, 1, wallB);
    for (let x = (y / 8) % 2 ? 8 : 0; x < w; x += 16) r.rect(x, y, 1, 7, wallB);
  }
  // guarda a cuadros (el mismo papel)
  for (let x = 0; x < w; x += 4) {
    r.rect(x, 42, 4, 4, (x / 4) % 2 ? C.CREAM : C.ORANGE);
    r.rect(x, 46, 4, 4, (x / 4) % 2 ? C.ORANGE : C.CREAM);
  }
  // canto de la mesada
  r.rect(0, 50, w, 4, K.steelL);
  r.rect(0, 54, w, 1, K.steelD);
  // tapa de acero cepillado
  r.rect(0, 55, w, h - 55, K.steel);
  for (let i = 0; i < 70; i++) {
    const y = 58 + ((i * 53) % (h - 60)), x = (i * 97) % w, len = 6 + ((i * 7) % 18);
    r.rect(x, y, len, 1, i % 3 ? K.steelL : K.steelD);
  }
  r.dither(0, 55, w, 10, K.steelD, 5);
  // pila de papeles Kiddo (abajo a la izquierda) y servilletero (abajo a la derecha)
  for (let k = 0; k < 3; k++) {
    const y = 218 - k * 2;
    r.rect(4, y, 30, 18, k === 2 ? C.CREAM : C.WHITE);
    r.frame(4, y, 30, 18, C.INK);
  }
  for (let x = 6; x < 32; x += 4) r.rect(x, 216, 2, 2, C.ORANGE);
  for (let x = 8; x < 32; x += 4) r.rect(x, 218, 2, 2, C.ORANGE);
  r.rect(130, 216, 24, 20, C.BLUE);
  r.rect(130, 216, 24, 3, C.BLUE_MID);
  r.frame(130, 216, 24, 20, C.INK);
  r.rect(134, 210, 16, 7, C.WHITE);
  r.frame(134, 210, 16, 7, C.INK);
}
