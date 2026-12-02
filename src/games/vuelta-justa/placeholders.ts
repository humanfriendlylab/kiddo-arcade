// Provisorios de Vuelta Justa: el arte por codigo de v0.2, exportado a PNG
// (npm run assets) hasta que la diseñadora entregue los definitivos.
import { registerPlaceholder } from '../../assets/placeholders';
import type { Renderer } from '../../engine/fb';
import { C } from '../../engine/palette';
import { GLOVE, PATTY, SPATULA } from './art';

const B1 = 16, B2 = 32;
const K = { steelL: B2 + 4, steel: B2 + 5, steelD: B2 + 6, plate: B2 + 7, plateD: B2 + 8, tile: B2 + 12 };

registerPlaceholder('vuelta-justa/carne', (r, f) => r.spr(PATTY, 48, 25, { frame: f }));
registerPlaceholder('vuelta-justa/espatula', (r) => r.spr(SPATULA, 20, 7));
registerPlaceholder('vuelta-justa/guante', (r) => r.spr(GLOVE, 12, 12));
registerPlaceholder('vuelta-justa/fondo', (r, f) => drawKitchen(r, 160, f === 1 ? 'win' : f === 2 ? 'lose' : null));

/** Cocina Kiddo: azulejos crema con junta celeste, guarda a cuadros, cartel redondo, salsas y plancha. */
function drawKitchen(r: Renderer, w: number, res: 'win' | 'lose' | null): void {
  // Feedback de resultado sin texto (como WarioWare): la pared cambia de color al instante.
  const wallA = res === 'win' ? C.YELLOW : res === 'lose' ? C.INK : B2 + 2;
  const wallB = res === 'win' ? C.YELLOW_LIGHT : res === 'lose' ? C.SLATE : K.tile;
  r.rect(0, 0, w, 70, wallA);
  for (let y = 0; y < 56; y += 8) {
    r.rect(0, y + 7, w, 1, wallB);
    for (let x = (y / 8) % 2 ? 8 : 0; x < w; x += 16) r.rect(x, y, 1, 7, wallB);
  }
  // guarda a cuadros naranja/crema (papel Kiddo)
  for (let x = 0; x < w; x += 4) {
    r.rect(x, 56, 4, 4, (x / 4) % 2 ? C.CREAM : C.ORANGE);
    r.rect(x, 60, 4, 4, (x / 4) % 2 ? C.ORANGE : C.CREAM);
  }
  r.rect(0, 64, w, 6, C.BLUE);
  r.rect(0, 64, w, 1, C.BLUE_MID);
  if (!res) {
    // cartel redondo Kiddo (burger en circulo)
    r.ellipse(10, 8, 34, 34, C.ORANGE, C.BLUE);
    r.ellipse(16, 14, 22, 22, C.BLUE, C.INK);
    r.ellipse(20, 18, 14, 8, C.ORANGE, C.INK);
    r.rect(20, 26, 14, 2, C.CREAM);
    r.rect(20, 29, 14, 3, C.ORANGE);
    r.frame(20, 29, 14, 3, C.INK);
    // estante con salsas: Kiddo Sauce (naranja), ketchup, mostaza
    r.rect(104, 46, 52, 3, K.steelL);
    r.rect(104, 49, 52, 1, K.steelD);
    bottle(r, 110, 22, C.ORANGE, C.ORANGE_DARK);
    bottle(r, 126, 24, C.RED, B1 + 6);
    bottle(r, 142, 24, C.YELLOW, B1 + 13);
  }
  // salpicadero y plancha
  r.rect(0, 70, w, 8, K.steelL);
  r.rect(0, 76, w, 2, K.steelD);
  r.rect(0, 78, w, 122, K.plate);
  r.dither(0, 78, w, 26, K.plateD, 8);
  r.dither(0, 104, w, 16, K.plateD, 3);
  for (let i = 0; i < 18; i++) r.rect((i * 37) % w, 112 + ((i * 53) % 80), 2, 1, K.plateD); // curado de la plancha
  // borde frontal y canaleta
  r.rect(0, 196, w, 2, K.steelL);
  r.rect(0, 198, w, 3, K.steelD);
  r.rect(0, 201, w, 39, K.steel);
  r.rect(0, 201, w, 1, K.steelL);
  // perillas
  for (const x of [14, 146]) {
    r.ellipse(x - 5, 226, 11, 11, C.ORANGE, C.INK);
    r.rect(x - 1, 227, 2, 4, C.CREAM);
  }
}

function bottle(r: Renderer, x: number, y: number, c: number, shade: number): void {
  r.rect(x + 3, y - 4, 2, 4, C.CREAM);
  r.rect(x + 1, y, 6, 3, C.CREAM);
  r.frame(x + 1, y, 6, 3, C.INK);
  r.rect(x, y + 3, 8, 19, c);
  r.rect(x + 5, y + 4, 2, 17, shade);
  r.rect(x + 1, y + 5, 1, 6, C.WHITE);
  r.frame(x, y + 3, 8, 19, C.INK);
}

