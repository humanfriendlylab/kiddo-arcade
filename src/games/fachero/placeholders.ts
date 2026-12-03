// Provisorios de Fachero: el arte por codigo del greybox, exportado a PNG
// (npm run assets) hasta que la diseñadora entregue los definitivos.
// Unico cambio respecto del greybox: la gorra de Quillito respeta la mascota
// (copa blanca atras y visera naranja inclinada hacia arriba-derecha; antes era
// una gorra azul con una "K").
import { gfx } from '../../assets/gfx';
import { registerPlaceholder } from '../../assets/placeholders';
import type { Renderer } from '../../engine/fb';
import { C } from '../../engine/palette';
import { QUILLITO } from './logic';

// --- fachero/quillito: cuadro 112x104, ancla (56,99) en el piso
const Q_ID = 'fachero/quillito';
const BODY = { x: 56, y: 58 }; // centro del cuerpo dentro del cuadro
const EYES_DEFAULT: [number, number] = [56, 46];
const LENS_DX_DEFAULT = 13;

type Face = 'bare' | 'happy' | 'lost';
const FACES: Face[] = ['bare', 'happy', 'lost']; // = frameNames sin-lentes, feliz, perdido

registerPlaceholder(Q_ID, (r, f) => drawQuillito(r, FACES[f] ?? 'bare'));
registerPlaceholder('fachero/lentes', (r, f) => drawGlasses(r, 28, 11, f === 1));
registerPlaceholder('fachero/estuche', (r) => drawCase(r));
registerPlaceholder('fachero/fondo', (r) => drawRoom(r, 160, 240));

/**
 * Ojos en coordenadas del cuadro: se leen del manifiesto (points.ojos) para que
 * el provisorio siempre dibuje los ojos donde la logica pone el objetivo.
 */
function eyesInFrame(): [number, number] {
  return gfx.specs.get(Q_ID)?.points?.ojos ?? EYES_DEFAULT;
}

/** Separacion de cada ojo respecto del centro: la de los lentes (points lente-der). */
function lensDX(): number {
  const dx = gfx.point('fachero/lentes', 'lente-der')[0];
  return dx > 0 ? dx : LENS_DX_DEFAULT;
}

/** Quillito: bola naranja con contorno azul, gorra (copa blanca + visera naranja), guantes y zapatillas blancas. */
function drawQuillito(r: Renderer, face: Face): void {
  const kx = BODY.x, ky = BODY.y;
  // zapatillas
  r.ellipse(kx - 28, ky + 30, 24, 12, C.WHITE, C.BLUE);
  r.ellipse(kx + 4, ky + 30, 24, 12, C.WHITE, C.BLUE);
  r.rect(kx - 24, ky + 38, 18, 1, C.GRAY);
  r.rect(kx + 8, ky + 38, 18, 1, C.GRAY);
  // cuerpo (contorno azul de 2 px)
  r.ellipse(kx - 39, ky - 37, 78, 74, C.BLUE);
  r.ellipse(kx - 37, ky - 35, 74, 70, C.ORANGE_DARK);
  r.ellipse(kx - 37, ky - 37, 70, 66, C.ORANGE);
  // gorra de Quillito: copa blanca calzada en la cabeza, un poco ladeada...
  const band = [kx - 44, ky - 20, kx + 30, ky - 40]; // borde de la copa (izq -> der)
  r.pushMask({ poly: [kx - 50, 0, kx + 50, 0, band[2] + 6, band[3] - 2, band[0] - 6, band[1] + 2] });
  r.ellipse(kx - 38, ky - 54, 66, 52, C.WHITE, C.BLUE);
  r.popMask();
  r.line(band[0] + 6, band[1] - 1, band[2], band[3], C.BLUE);
  r.rect(kx - 26, ky - 44, 3, 6, C.CREAM); // pliegue de la copa
  r.rect(kx - 18, ky - 50, 3, 3, C.CREAM);
  r.ellipse(kx - 8, ky - 57, 8, 5, C.WHITE, C.BLUE); // boton
  // ...y visera naranja que sale hacia arriba-derecha
  tiltedEllipse(r, kx + 22, ky - 42, 24, 8, -0.42, C.ORANGE, C.BLUE);
  r.line(kx + 6, ky - 36, kx + 40, ky - 50, C.ORANGE_DARK);
  // guantes
  r.ellipse(kx - 52, ky - 2 + (face === 'happy' ? -10 : 0), 18, 16, C.WHITE, C.BLUE);
  r.ellipse(kx + 34, ky - 2 + (face === 'happy' ? -10 : 0), 18, 16, C.WHITE, C.BLUE);
  // ojos (sin lentes: entrecerrados, no ve nada). En 'feliz' los tapan los lentes.
  const [ox, oy] = eyesInFrame();
  if (face === 'bare' || face === 'lost') {
    const dx = lensDX();
    for (const s of [-1, 1]) r.rect(ox + s * dx - 3, oy, 6, 2, C.INK);
    // gotita de "no veo nada"
    if (face === 'lost') { r.rect(ox + 22, oy - 6, 2, 4, C.SKY); r.rect(ox + 21, oy - 3, 4, 3, C.SKY); }
  }
  // boca
  if (face === 'lost') {
    for (let i = -5; i <= 5; i++) r.pset(kx + i, ky + 10 + Math.round(Math.abs(i) < 3 ? 0 : 1), C.INK);
  } else {
    const k = face === 'happy' ? 6 : 14;
    for (let i = -7; i <= 7; i++) r.pset(kx + i, ky + 6 + Math.round((49 - i * i) / k), C.INK);
    if (face === 'happy') r.rect(kx - 4, ky + 8, 9, 2, C.RED);
  }
}

/** Lentes redondos azules centrados en (gx, gy). lifted: con sombra (se estan arrastrando). */
function drawGlasses(r: Renderer, gx: number, gy: number, lifted: boolean): void {
  const D = 20, R = D / 2, DX = 13;
  if (lifted) for (const s of [-1, 1]) r.ellipse(gx + s * DX - R + 3, gy - R + 5, D, D, C.SLATE);
  r.rect(gx - 4, gy - 3, 8, 2, C.BLUE); // puente
  for (const s of [-1, 1]) {
    const lx = gx + s * DX;
    r.ellipse(lx - R, gy - R, D, D, C.BLUE);
    r.ellipse(lx - R + 2, gy - R + 2, D - 4, D - 4, C.SKY_LIGHT);
    r.dither(lx - R + 2, gy - R + 2, D - 4, D - 4, C.SKY, 5);
    r.rect(lx - 5, gy - 5, 3, 2, C.WHITE); // brillo
    r.rect(lx + s * (R + 1) - (s > 0 ? 1 : 0), gy - 3, 3, 2, C.BLUE); // patillas
  }
}

/** Elipse rotada (semiejes a, b; angulo en radianes) con contorno de 1 px. */
function tiltedEllipse(r: Renderer, cx: number, cy: number, a: number, b: number, ang: number, fill: number, line: number): void {
  const co = Math.cos(ang), si = Math.sin(ang);
  const inside = (x: number, y: number) => {
    const dx = x + 0.5 - cx, dy = y + 0.5 - cy;
    const u = dx * co + dy * si, v = -dx * si + dy * co;
    return (u * u) / (a * a) + (v * v) / (b * b) <= 1;
  };
  const R = Math.ceil(Math.max(a, b)) + 1;
  for (let y = Math.floor(cy - R); y <= cy + R; y++)
    for (let x = Math.floor(cx - R); x <= cx + R; x++) {
      if (!inside(x, y)) continue;
      const edge = !inside(x - 1, y) || !inside(x + 1, y) || !inside(x, y - 1) || !inside(x, y + 1);
      r.pset(x, y, edge ? line : fill);
    }
}

function drawCase(r: Renderer): void {
  r.rect(0, 0, 60, 20, C.BLUE_MID);
  r.frame(0, 0, 60, 20, C.INK);
  r.rect(2, 2, 56, 3, C.BLUE);
}

function drawRoom(r: Renderer, w: number, h: number): void {
  r.rect(0, 0, w, 172, C.SKY_LIGHT);
  for (let x = 0; x < w; x += 20) r.rect(x, 0, 8, 172, C.SKY);
  r.dither(0, 0, w, 172, C.SKY_LIGHT, 6);
  r.rect(0, 172, w, h - 172, C.CREAM);
  r.rect(0, 172, w, 2, C.BLUE_MID);
  r.dither(0, 174, w, h - 174, C.GRAY, 4);
  // sombra de Quillito
  r.ellipse(QUILLITO.x - 34, 164, 68, 10, C.GRAY);
}
