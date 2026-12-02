// PROVISORIO. Quillito dibujado por codigo (v0.2), solo para generar los PNG
// provisorios hasta que la diseñadora entregue el personaje. Construido con formas a partir de las
// proporciones del original de marca (imagenes_kiddo/kiddito.png, Group 6.png):
// cabeza-bola "esponjosa" naranja con sombra azul festoneada, gorra con visera
// naranja y copa blanca, lentes redondos azules con rayo blanco, sonrisa grande,
// guantes blancos, piernas finas naranjas y zapatillas blancas. Linea azul de marca.
import { bake } from '../engine/bake';
import type { Renderer, Sprite } from '../engine/fb';
import { C } from '../engine/palette';

export type Pose = 'idle' | 'idleBlink' | 'cheer' | 'sad' | 'run1' | 'run2';

const LINE = C.BLUE; // linea de marca
const DARK = C.INK;

function head(r: Renderer, cx: number, cy: number, R: number): void {
  // sombra azul festoneada detras (como el logo)
  scallop(r, cx - 2, cy + 1, R, C.BLUE, C.BLUE);
  scallop(r, cx, cy, R - 1, C.ORANGE, LINE);
  // rizos: arquitos naranja oscuro
  const curls: [number, number][] = [[-6, -6], [3, -8], [-9, 2], [7, -3], [-3, 7], [8, 5], [0, -2]];
  for (const [dx, dy] of curls) {
    r.pset(cx + dx, cy + dy, C.ORANGE_DARK);
    r.pset(cx + dx + 1, cy + dy - 1, C.ORANGE_DARK);
    r.pset(cx + dx + 2, cy + dy, C.ORANGE_DARK);
  }
}

/** Circulo de borde festoneado (bultitos) relleno, con contorno de 1 px. */
function scallop(r: Renderer, cx: number, cy: number, R: number, fill: number, line: number): void {
  const inside = (x: number, y: number) => {
    const dx = x + 0.5 - cx, dy = y + 0.5 - cy;
    const th = Math.atan2(dy, dx);
    return Math.hypot(dx, dy) <= R + 1.1 * Math.abs(Math.sin(5 * th));
  };
  for (let y = Math.floor(cy - R - 2); y <= cy + R + 2; y++)
    for (let x = Math.floor(cx - R - 2); x <= cx + R + 2; x++) {
      if (!inside(x, y)) continue;
      const edge = !inside(x - 1, y) || !inside(x + 1, y) || !inside(x, y - 1) || !inside(x, y + 1);
      r.pset(x, y, edge ? line : fill);
    }
}

function glasses(r: Renderer, cx: number, cy: number, blink: boolean, sad: boolean): void {
  for (const ox of [-6, 6]) {
    r.ellipse(cx + ox - 5, cy - 5, 11, 11, C.BLUE, DARK);
    if (blink) {
      r.rect(cx + ox - 2, cy, 5, 1, C.CREAM);
    } else {
      // rayo blanco en el lente
      const x = cx + ox - 1, y = cy - 3;
      r.rect(x + 1, y, 2, 2, C.CREAM);
      r.rect(x, y + 2, 2, 2, C.CREAM);
      r.rect(x + 1, y + 4, 2, 2, C.CREAM);
      if (sad) r.rect(cx + ox - 3, cy - 4, 6, 1, C.ORANGE_DARK); // ceja caida
    }
  }
  r.rect(cx - 1, cy - 1, 3, 1, DARK); // puente
}

function mouth(r: Renderer, cx: number, cy: number, mood: 'grin' | 'sad' | 'open'): void {
  if (mood === 'sad') {
    r.line(cx - 4, cy + 2, cx, cy, DARK);
    r.line(cx, cy, cx + 4, cy + 2, DARK);
    return;
  }
  // media luna: sonrisa ancha tipo rubber hose
  const h = mood === 'open' ? 7 : 5;
  for (let j = 0; j <= h; j++) {
    const half = Math.round(8 * Math.sqrt(1 - (j / (h + 0.5)) ** 2));
    r.rect(cx - half, cy + j, half * 2 + 1, 1, j === h ? DARK : C.WHITE);
    r.pset(cx - half - 1, cy + j, DARK);
    r.pset(cx + half + 1, cy + j, DARK);
  }
  r.rect(cx - 8, cy, 17, 1, DARK);
  if (mood === 'open') r.rect(cx - 3, cy + h - 2, 7, 2, C.RED);
}

function glove(r: Renderer, x: number, y: number): void {
  r.ellipse(x - 3, y - 3, 7, 6, C.WHITE, LINE);
  r.pset(x - 1, y - 1, C.CREAM);
}

function cap(r: Renderer, cx: number, cy: number): void {
  // copa blanca atras-izquierda
  r.ellipse(cx - 17, cy - 15, 20, 15, C.WHITE, LINE);
  r.rect(cx - 13, cy - 8, 10, 2, C.CREAM);
  // visera naranja ancha, inclinada hacia arriba-derecha
  for (let i = 0; i < 20; i++) {
    const x = cx - 6 + i, y = cy - 16 - Math.floor(i / 3);
    r.rect(x, y, 1, 6 - Math.floor(i / 7), C.ORANGE);
    r.pset(x, y - 1, LINE);
    r.pset(x, y + 6 - Math.floor(i / 7), LINE);
  }
  r.rect(cx + 14, cy - 23, 1, 4, LINE);
}

function leg(r: Renderer, x0: number, y0: number, x1: number, y1: number): void {
  r.line(x0, y0, x1, y1, LINE);
  r.line(x0 + 1, y0, x1 + 1, y1, C.ORANGE);
  r.line(x0 + 2, y0, x1 + 2, y1, LINE);
}

function shoe(r: Renderer, x: number, y: number, flip = false): void {
  r.ellipse(flip ? x - 9 : x - 2, y - 3, 11, 6, C.WHITE, LINE);
  r.rect(x - 1, y - 6, 4, 3, C.WHITE);
  r.frame(x - 2, y - 7, 6, 4, LINE);
}

/** Kiddito de 44x62 (ancla: pies al centro). */
export function drawKiddito(r: Renderer, pose: Pose): void {
  const cx = 21, cy = 25;
  const run = pose === 'run1' || pose === 'run2';
  // piernas y zapatillas (atras de la cabeza)
  if (run) {
    const a = pose === 'run1';
    leg(r, cx - 4, cy + 12, a ? cx - 11 : cx - 5, 54);
    leg(r, cx + 3, cy + 12, a ? cx + 9 : cx + 2, 54);
    shoe(r, a ? cx - 11 : cx - 5, 60, true);
    shoe(r, a ? cx + 10 : cx + 3, 60);
  } else {
    leg(r, cx - 5, cy + 12, cx - 6, 54);
    leg(r, cx + 3, cy + 12, cx + 4, 54);
    shoe(r, cx - 6, 60, true);
    shoe(r, cx + 5, 60);
  }
  // brazos atras de la cabeza en "cheer"/"run"
  if (pose === 'cheer' || run) {
    leg(r, cx + 13, cy + 2, cx + 18, cy - 12);
    glove(r, cx + 19, cy - 14);
  }
  cap(r, cx, cy);
  head(r, cx, cy, 15);
  glasses(r, cx + 1, cy - 2, pose === 'idleBlink', pose === 'sad');
  mouth(r, cx + 1, cy + 6, pose === 'sad' ? 'sad' : pose === 'cheer' ? 'open' : 'grin');
  // brazos cruzados al frente (idle / sad)
  if (pose === 'idle' || pose === 'idleBlink' || pose === 'sad') {
    r.rect(cx - 12, cy + 15, 26, 4, C.ORANGE);
    r.frame(cx - 13, cy + 14, 28, 6, LINE);
    glove(r, cx - 9, cy + 16);
    glove(r, cx + 11, cy + 16);
  } else {
    glove(r, cx - 16, cy + 9);
  }
}

const POSES: Pose[] = ['idle', 'idleBlink', 'cheer', 'sad', 'run1', 'run2'];
export const LEGACY_FRAME = Object.fromEntries(POSES.map((p, i) => [p, i])) as Record<Pose, number>;
export const LEGACY_QUILLITO: Sprite = bake('shell/quillito-legacy', 44, 64, 0, POSES.length, (r, f) => drawKiddito(r, POSES[f]), 22, 63);
