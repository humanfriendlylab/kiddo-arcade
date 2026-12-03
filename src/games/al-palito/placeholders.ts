// Provisorios de Al palito (npm run assets los exporta a PNG marcados) hasta que
// la diseñadora entregue los definitivos. Formas y colores de marca, legibles a
// 1x; la geometria que importa (pico, hombro, agujero del aro) respeta logic.ts.
import { gfx } from '../../assets/gfx';
import { registerPlaceholder } from '../../assets/placeholders';
import type { Renderer } from '../../engine/fb';
import { C } from '../../engine/palette';
import { BOTTLE, CAM, COUNTER_BACK_Z, project } from './logic';

const B1 = 16, B2 = 32;
const P = { luz: B1 + 12, pan: B1 + 13, sombra: B1 + 14, dorLuz: B1 + 7, dor: B1 + 8, dorSombra: B1 + 9 };
const K = { steelL: B2 + 4, steel: B2 + 5, steelD: B2 + 6, tile: B2 + 12, tileD: B2 + 13 };

/**
 * Pinta una forma por pixel: color(x,y) devuelve un indice o 0 (vacio). Los pixeles
 * de la forma que tocan el vacio (vecindad 4) quedan en tinta: contorno de 1 px.
 */
function shape(r: Renderer, w: number, h: number, color: (x: number, y: number) => number, outline = true): void {
  const m = new Int16Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) m[y * w + x] = color(x, y);
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : m[y * w + x]);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const c = at(x, y);
      if (!c) continue;
      const edge = outline && (!at(x - 1, y) || !at(x + 1, y) || !at(x, y - 1) || !at(x, y + 1));
      r.pset(x, y, edge ? C.INK : c);
    }
}

/** Dentro de la elipse de centro (cx,cy) y radios (rx,ry), muestreando el centro del pixel. */
const inE = (x: number, y: number, cx: number, cy: number, rx: number, ry: number) =>
  ((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2 <= 1;
const hash = (x: number, y: number) => ((x * 73856093) ^ (y * 19349663)) >>> 0;

// ------------------------------------------------------------------ aro (48x28, 3 cuadros)
registerPlaceholder('al-palito/aro', (r, f) => {
  const W = 48, H = 28;
  shape(r, W, H, (x, y) => {
    if (f === 1 && y >= 14) return 0; // mitad de atras
    if (f === 2 && y < 14) return 0; // mitad de adelante
    // borde de rebozado irregular
    const a = Math.atan2(y + 0.5 - 14, x + 0.5 - 24);
    const bump = 1 + 0.035 * Math.sin(a * 11) + 0.02 * Math.sin(a * 7 + 1);
    if (!inE(x, y, 24, 14, 24 * bump, 14 * bump)) return 0;
    const hole = inE(x, y, 24, 12.5, 13, 6.5);
    const see = hole && inE(x, y, 24, 15, 13, 6.5); // por aca se ve lo de atras
    if (see) return 0;
    if (hole) return P.dor; // pared interna del fondo del aro
    const top = inE(x, y, 24, 12.5, 23.5, 12.5); // cara de arriba; lo demas es el canto de adelante
    const h = hash(x, y);
    if (!top) return h % 5 === 0 ? P.dor : P.sombra;
    if (h % 9 === 0) return P.dorLuz; // grumos del rebozado
    if (h % 13 === 0) return P.sombra;
    const nx = (x + 0.5 - 24) / 24, ny = (y + 0.5 - 12.5) / 12.5;
    if (ny < -0.45 && nx < 0.4) return P.luz;
    if (nx + ny > 0.9) return P.sombra;
    return P.pan;
  });
});

// ------------------------------------------------------------------ botella (32x66, ancla 16,65)
registerPlaceholder('al-palito/botella', (r) => {
  const base = 65, pico = base - BOTTLE.picoPx; // 7
  const half = (y: number): number => {
    if (y < pico) return 0;
    if (y < pico + 9) return 1 + (y - pico) * 0.42; // pico conico
    if (y < 27) return 5; // cuello de la tapa (mas angosto que el agujero del aro)
    if (y < 32) return 5 + ((y - 27) / 5) * 8.5; // tapa ancha: el hombro donde apoya el aro
    if (y < 36) return 13.5;
    if (y < 63) return 14.5;
    return 14.5 - (y - 62) * 1.3; // base redondeada
  };
  shape(r, 32, 66, (x, y) => {
    const hw = half(y);
    if (!hw || Math.abs(x + 0.5 - 16) > hw) return 0;
    const u = (x + 0.5 - 16) / hw; // -1..1 a lo ancho
    if (y < pico + 2) return C.RED; // puntita
    if (y < pico + 9) return u > 0.3 ? C.GRAY : C.WHITE;
    if (y < 27) return (y - pico) % 3 === 0 ? C.GRAY : u > 0.35 ? C.GRAY : C.WHITE; // cuello con estrias
    if (y < 36) return y === 35 ? C.GRAY : u > 0.5 ? C.GRAY : C.WHITE; // tapa blanca (contrasta con el aro)
    // cuerpo naranja Kiddo con etiqueta
    if (y >= 41 && y <= 58) {
      if (y === 41 || y === 58) return C.ORANGE_DARK;
      const lx = x - 16, ly = y - 49;
      if (Math.abs(lx) <= 6 && Math.abs(ly) <= 5) {
        // "K" crema sobre azul
        const k = (lx === -2 && Math.abs(ly) <= 3) || (lx > -2 && lx <= 2 && Math.abs(ly) === lx + 1);
        return k ? C.CREAM : C.BLUE;
      }
      return u > 0.7 ? C.GRAY : C.CREAM;
    }
    if (u > 0.55) return C.ORANGE_DARK;
    if (u < -0.55 && u > -0.8 && y > 33 && y < 62) return C.YELLOW_LIGHT;
    return C.ORANGE;
  });
});

/** Capsula (segmento con radio): dedos. */
const inCap = (x: number, y: number, ax: number, ay: number, bx: number, by: number, rad: number) => {
  const px = x + 0.5 - ax, py = y + 0.5 - ay, vx = bx - ax, vy = by - ay;
  const k = Math.max(0, Math.min(1, (px * vx + py * vy) / (vx * vx + vy * vy)));
  return (px - vx * k) ** 2 + (py - vy * k) ** 2 <= rad * rad;
};

// ------------------------------------------------------------------ guante (60x60, ancla 24,16 = centro del aro)
registerPlaceholder('al-palito/guante', (r, f) => {
  const open = f === 1;
  shape(r, 60, 60, (x, y) => {
    // manga naranja y puño blanco enrollado, entrando desde abajo a la derecha
    const d = x + y;
    if (d >= 96 && x > 30 && y > 34) return d >= 103 ? ((x - y + 60) % 7 < 2 ? C.ORANGE_DARK : C.ORANGE) : d === 99 ? C.GRAY : C.CREAM;
    const shade = (c: number) => (x + y > 80 ? C.GRAY : c);
    if (open) {
      // mano abierta recien soltada: dedos abiertos hacia la botella
      for (const [bx, by] of [[14, 17], [22, 11], [31, 10], [39, 14]]) if (inCap(x, y, (bx + 29) / 2 + 2, 29, bx, by, 3.3)) return C.WHITE;
      if (inCap(x, y, 22, 36, 10, 33, 3.6)) return C.WHITE; // pulgar
      if (inE(x, y, 31, 36, 12, 10)) return shade(C.WHITE);
      if (inE(x, y, 39, 45, 10, 9)) return shade(C.WHITE);
      return 0;
    }
    // sostiene: el pulgar apoyado arriba del borde de adelante del aro, la mano abajo
    if (inCap(x, y, 16, 27, 27, 23, 3.4)) return y < 25 ? C.WHITE : C.GRAY; // pulgar sobre el aro
    for (const kx of [24, 31, 38]) if (inE(x, y, kx, 31, 4, 3.4)) return C.WHITE; // nudillos
    if (inE(x, y, 31, 38, 13, 9)) return shade(C.WHITE);
    if (inE(x, y, 39, 45, 10, 9)) return shade(C.WHITE);
    return 0;
  });
});

// ------------------------------------------------------------------ fondo (160x240, 3 cuadros)
registerPlaceholder('al-palito/fondo', (r, f) => drawCounter(r, f === 1 ? 'win' : f === 2 ? 'lose' : null));

const BACK_Y = Math.round(project({ x: 0, y: 0, z: COUNTER_BACK_Z }).y); // 130

function drawCounter(r: Renderer, res: 'win' | 'lose' | null): void {
  const W = 160, H = 240;
  // Pared (el resultado se lee en el color, como en WarioWare)
  const wallA = res === 'win' ? C.YELLOW : res === 'lose' ? C.INK : K.tile;
  const wallB = res === 'win' ? C.YELLOW_LIGHT : res === 'lose' ? C.SLATE : K.tileD;
  r.rect(0, 0, W, BACK_Y - 8, wallA);
  for (let y = 0; y < BACK_Y - 8; y += 12) {
    r.rect(0, y + 11, W, 1, wallB);
    for (let x = (y / 12) % 2 ? 8 : 0; x < W; x += 16) r.rect(x, y, 1, 11, wallB);
  }
  if (!res) {
    // cartel redondo Kiddo arriba a la izquierda (la consigna lo tapa al empezar)
    r.ellipse(8, 8, 30, 30, C.ORANGE, C.INK);
    r.ellipse(13, 13, 20, 20, C.BLUE, C.INK);
    r.ellipse(16, 17, 14, 7, C.ORANGE, C.INK);
    r.rect(16, 24, 14, 2, C.CREAM);
    r.rect(16, 26, 14, 3, C.ORANGE);
    r.frame(16, 26, 14, 3, C.INK);
  }
  // Zocalo de acero contra la pared
  r.rect(0, BACK_Y - 8, W, 8, K.steel);
  r.rect(0, BACK_Y - 8, W, 1, K.steelL);
  r.rect(0, BACK_Y - 1, W, 1, K.steelD);
  // Mostrador de acero: mas oscuro al fondo, juntas que convergen al punto de fuga
  r.rect(0, BACK_Y, W, H - BACK_Y, K.steelL);
  r.dither(0, BACK_Y, W, 18, K.steel, 10);
  r.dither(0, BACK_Y + 18, W, 22, K.steel, 4);
  r.rect(0, BACK_Y, W, 1, C.INK);
  for (const z of [20, 50, 90, 140, 200]) r.rect(0, Math.round(CAM.horizon + (CAM.eye * CAM.f) / (CAM.f + z)), W, 1, K.steel);
  for (const X of [-210, -90, 90, 210])
    for (let y = BACK_Y + 1; y < H; y++) r.pset(Math.round(CAM.cx + (X * (y - CAM.horizon)) / CAM.eye), y, K.steelD);
  // Canasta de papel Kiddo (abajo a la izquierda): sigue el labio de adelante de los
  // puntos del manifiesto ('labio-izq' a 'labio-der'); ahi el juego mete el aro de repuesto
  const [ax, ay] = gfx.point('al-palito/fondo', 'labio-izq');
  const [bx, by] = gfx.point('al-palito/fondo', 'labio-der');
  const x0 = Math.round(Math.min(ax, bx)), x1 = Math.round(Math.max(ax, bx));
  const lipY = (x: number) => ay + ((by - ay) * (x - ax)) / (bx - ax || 1);
  const DEPTH = 20, BACK = 10;
  for (let x = x0; x < x1; x++) {
    const top = Math.round(lipY(x));
    for (let y = top + DEPTH; y < top + DEPTH + 4; y++) r.pset(x, y, K.steel); // sombra
    for (let y = top - BACK; y < top; y++) r.pset(x, y, y === top - BACK ? C.INK : B1 + 10); // interior
    for (let y = top; y < top + DEPTH; y++) {
      const k = (y - top) / DEPTH;
      const inL = x - x0 >= Math.round(4 * k), inR = x1 - 1 - x >= Math.round(4 * k);
      if (!inL || !inR) continue;
      const edge = y === top || y === top + DEPTH - 1 || x - x0 === Math.round(4 * k) || x1 - 1 - x === Math.round(4 * k);
      const cell = (Math.floor((x - x0) / 7) + Math.floor((y - top) / 5)) % 2;
      r.pset(x, y, edge ? C.INK : cell ? C.RED : C.CREAM);
    }
  }
}
