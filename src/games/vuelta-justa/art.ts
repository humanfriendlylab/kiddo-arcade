// Vuelta Justa - arte de Fase 2.
// Pipeline C (procedural horneado a sprites) para la carne, la espatula y la
// plancha; pipeline A (grilla a mano) para el guante de Kiddito.
// Lectura del proceso real de una smash burger: los BORDES se doran primero
// mientras arriba sigue rosado; cuando el borde esta crocante y aparecen jugos
// arriba, es el momento de dar vuelta. Despues el borde se quema y sale humo.
import { bake, hash2, vnoise } from '../../engine/bake';
import type { Renderer, Sprite } from '../../engine/fb';

// indices dentro del banco 1 (carne-pan)
const INK = 1, CREAM = 2, WHITE = 3, RAW_L = 4, RAW = 5, RAW_D = 6, GOLD_L = 7, GOLD = 8, GOLD_D = 9, BURNT = 10, COAL = 11;
const B1 = 16;
const g = (i: number) => B1 + i;

export const PATTY_W = 96;
export const PATTY_H = 56;
const RX = 46, RY = 23, CX = 48, CY = 25, THICK = 5;

/** Forma de smash burger: elipse con borde irregular ("encaje" crocante). */
function shape(x: number, y: number, oy = 0): { inside: boolean; ring: number; dx: number; dy: number } {
  const dx = (x + 0.5 - CX) / RX, dy = (y + 0.5 - CY - oy) / RY;
  const th = Math.atan2(dy, dx);
  const m = 1 + 0.045 * Math.sin(5 * th + 1.3) + 0.03 * Math.sin(11 * th + 0.4) + 0.025 * Math.sin(23 * th + 2.1);
  const d = Math.hypot(dx, dy);
  return { inside: d <= m, ring: (m - d) * ((RX + RY) / 2), dx, dy };
}

function outline(r: Renderer, mask: (x: number, y: number) => boolean): void {
  for (let y = 0; y < PATTY_H; y++)
    for (let x = 0; x < PATTY_W; x++)
      if (mask(x, y) && (!mask(x - 1, y) || !mask(x + 1, y) || !mask(x, y - 1) || !mask(x, y + 1))) r.pset(x, y, g(INK));
}

type Face = 'top0' | 'top1' | 'top2' | 'topJuiceA' | 'topJuiceB' | 'topBurnt' | 'seared' | 'pale' | 'charred';
const FACES: Face[] = ['top0', 'top1', 'top2', 'topJuiceA', 'topJuiceB', 'topBurnt', 'seared', 'pale', 'charred'];
export const FACE = Object.fromEntries(FACES.map((f, i) => [f, i])) as Record<Face, number>;

function drawFace(r: Renderer, face: Face): void {
  const top = face.startsWith('top');
  const edge = face === 'top0' ? 0 : face === 'top1' ? 2 : face === 'top2' ? 3 : face === 'topBurnt' ? 6 : 4;
  const burntTop = face === 'topBurnt';
  const side = burntTop || face === 'charred' ? COAL : top ? (edge >= 2 ? GOLD_D : RAW_D) : face === 'seared' ? GOLD_D : face === 'pale' ? RAW_D : COAL;
  // espesor (canto): oscuro abajo, con una linea de luz
  for (let y = 0; y < PATTY_H; y++) for (let x = 0; x < PATTY_W; x++) if (shape(x, y, THICK).inside) r.pset(x, y, g(side));
  for (let y = 0; y < PATTY_H; y++)
    for (let x = 0; x < PATTY_W; x++) {
      const s = shape(x, y);
      if (!s.inside) continue;
      const blob = vnoise(x, y * 1.6, 5, 11); // manchas agrupadas, no ruido por pixel
      const fine = hash2(x, y, 7);
      const light = s.dx * 0.8 + s.dy * 1.2 < -0.55; // luz arriba-izquierda
      const shade = s.dx * 0.5 + s.dy * 1.3 > 0.5;
      let c: number;
      if (top) {
        c = blob > 0.74 ? RAW_L : RAW;
        if (light) c = blob > 0.3 ? RAW_L : RAW;
        if (shade) c = blob < 0.62 || (x + y) % 2 === 0 ? RAW_D : RAW;
        if (fine < 0.012 && s.ring > 3) c = CREAM; // pocas pintas de grasa
        if (burntTop) c = blob > 0.72 ? GOLD_D : blob < 0.28 ? COAL : BURNT;
        if (s.ring < edge) {
          // borde crocante: anillo exterior mas oscuro, interior dorado con brillo
          c = s.ring < edge * 0.4 ? (burntTop ? COAL : GOLD_D) : burntTop ? BURNT : blob > 0.55 ? GOLD_L : GOLD;
        }
        if ((face === 'topJuiceA' || face === 'topJuiceB') && s.ring > edge + 2) {
          const k = hash2(x >> 1, y >> 1, face === 'topJuiceA' ? 3 : 4);
          if (k < 0.03) c = (x + y) % 2 ? WHITE : CREAM; // jugos que burbujean arriba
        }
      } else if (face === 'seared') {
        c = blob > 0.62 ? GOLD_L : blob < 0.33 ? GOLD_D : GOLD;
        if (light && blob > 0.3) c = GOLD_L;
        if (shade && blob < 0.5) c = GOLD_D;
        if (s.ring < 3) c = s.ring < 1.4 ? BURNT : GOLD_D;
      } else if (face === 'pale') {
        c = blob > 0.65 ? GOLD_L : blob < 0.3 ? RAW : RAW_L;
        if (shade && blob < 0.5) c = RAW;
        if (s.ring < 2) c = GOLD;
      } else {
        c = blob > 0.5 ? BURNT : COAL;
        if (light && blob > 0.45) c = GOLD_D;
      }
      r.pset(x, y, g(c));
    }
  outline(r, (x, y) => x >= 0 && y >= 0 && x < PATTY_W && y < PATTY_H && (shape(x, y).inside || shape(x, y, THICK).inside));
}

export const PATTY: Sprite = bake('vj/patty', PATTY_W, PATTY_H, 1, FACES.length, (r, f) => drawFace(r, FACES[f]), CX, CY);

// Espatula de acero con mango de madera (banco 2). Vista levemente desde arriba.
export const SPATULA: Sprite = bake('vj/spatula', 72, 16, 2, 1, (r) => {
  const ST_L = 32 + 4, ST = 32 + 5, ST_D = 32 + 6, WOOD = 32 + 14, WOOD_D = 32 + 15, INKC = 32 + 1;
  // hoja ancha
  r.rect(1, 2, 40, 11, ST);
  r.rect(1, 2, 40, 3, ST_L);
  r.rect(1, 11, 40, 2, ST_D);
  for (let x = 6; x < 38; x += 8) r.rect(x, 7, 5, 1, ST_D); // ranuras
  r.frame(0, 1, 42, 13, INKC);
  // cuello
  r.rect(42, 6, 8, 4, ST_D);
  r.rect(42, 6, 8, 1, ST_L);
  r.frame(41, 5, 10, 6, INKC);
  // mango
  r.rect(51, 4, 20, 8, WOOD);
  r.rect(51, 9, 20, 3, WOOD_D);
  r.rect(53, 5, 14, 1, 32 + 2);
  r.frame(50, 3, 22, 10, INKC);
}, 20, 7);

// Guante de Kiddito (dibujo de dibujos animados "rubber hose": puno inflado, 3 dedos y punio).
export const GLOVE: Sprite = bake('vj/glove', 30, 26, 2, 1, (r) => {
  const INKC = 32 + 1, CR = 32 + 2, WH = 32 + 3;
  r.ellipse(2, 2, 24, 20, WH, INKC); // puno
  r.ellipse(14, 8, 14, 12, WH, INKC); // pulgar
  for (const x of [8, 13, 18]) r.line(x, 3, x - 1, 9, INKC); // dedos
  r.rect(4, 15, 12, 3, CR);
  r.dither(16, 12, 8, 6, CR, 8);
  r.rect(8, 19, 14, 6, CR); // punio
  r.rect(8, 19, 14, 2, WH);
  r.frame(7, 18, 16, 8, INKC);
}, 12, 12);
