// Provisorios del shell (arte por codigo de v0.2). Solo se usan para generar
// los PNG provisorios y como respaldo si falta un archivo.
import { registerPlaceholder } from '../assets/placeholders';
import { C, packABGR } from '../engine/palette';
import { parseSpr } from '../engine/spr';
import kiddtendoSrc from '../data/kiddtendo.spr.txt?raw';
import { LEGACY_FRAME, LEGACY_QUILLITO } from './quillito-legacy';

const KIDDTENDO = parseSpr(kiddtendoSrc, 'brand/kiddtendo-logo');
registerPlaceholder('brand/kiddtendo-logo', (r) => r.spr(KIDDTENDO, 70, 15));

// Quillito grande: el dibujo viejo (64 px) centrado en el cuadro nuevo de 80x112.
const BIG = ['idle', 'idle', 'idleBlink', 'cheer', 'cheer', 'sad', 'sad', 'cheer'] as const;
registerPlaceholder('characters/quillito', (r, f) => r.spr(LEGACY_QUILLITO, 40, 111 - (f === 1 ? 1 : 0), { frame: LEGACY_FRAME[BIG[f]] }));

// Quillito mini del temporizador: bola naranja con lentes y piernas que alternan.
registerPlaceholder('characters/quillito-mini', (r, f) => {
  const hop = f % 2;
  r.ellipse(6, 9 - hop, 13, 13, C.ORANGE, C.BLUE);
  r.ellipse(2, 3 - hop, 10, 7, C.WHITE, C.BLUE); // gorra
  r.rect(9, 13 - hop, 3, 3, C.BLUE);
  r.rect(14, 13 - hop, 3, 3, C.BLUE);
  const a = f === 6 ? 0 : (f % 4) - 1.5;
  r.line(10, 22 - hop, 10 + a * 2, 28, C.BLUE);
  r.line(14, 22 - hop, 14 - a * 2, 28, C.BLUE);
  r.rect(7 + a * 2, 29, 5, 2, C.WHITE);
  r.rect(13 - a * 2, 29, 5, 2, C.WHITE);
  if (f >= 4) for (let i = 0; i < 3; i++) r.rect(0, 11 + i * 3, 3, 1, C.WHITE); // lineas de velocidad
  if (f === 6) r.ellipse(18, 4, 6, 5, C.WHITE, C.BLUE); // guante arriba
});

// Vida = hamburguesa: llena, dos mordidas y plato vacio.
registerPlaceholder('ui/vida', (r, f) => {
  r.ellipse(0, 11, 16, 4, C.WHITE, C.INK); // plato
  if (f === 3) { r.pset(5, 12, C.ORANGE); r.pset(10, 13, C.ORANGE_DARK); return; }
  r.ellipse(2, 8, 12, 5, C.ORANGE, C.INK); // pan de abajo
  r.rect(2, 7, 12, 2, C.ORANGE_DARK); // carne
  r.rect(2, 6, 12, 1, C.GREEN);
  r.ellipse(2, 1, 12, 7, C.ORANGE, C.INK); // pan de arriba
  r.pset(5, 3, C.CREAM); r.pset(8, 2, C.CREAM); r.pset(10, 4, C.CREAM);
  if (f >= 1) r.ellipse(10, 0, 7, 6, 0); // mordida (transparente)
  if (f >= 2) r.ellipse(9, 5, 8, 6, 0);
});
registerPlaceholder('ui/pausa', (r) => {
  r.ellipse(0, 0, 16, 16, C.BLUE, C.INK);
  r.rect(5, 4, 2, 8, C.WHITE);
  r.rect(9, 4, 2, 8, C.WHITE);
});
registerPlaceholder('ui/trofeo', (r) => {
  r.rect(7, 16, 6, 3, C.ORANGE_DARK); r.frame(6, 16, 8, 4, C.INK);
  r.rect(9, 12, 2, 4, C.YELLOW);
  r.ellipse(4, 1, 12, 12, C.YELLOW, C.INK);
  r.ellipse(0, 3, 5, 6, 0, C.INK); r.ellipse(15, 3, 5, 6, 0, C.INK);
  r.pset(10, 6, C.WHITE);
});

registerPlaceholder('ui/campana', (r, f) => {
  const s = f ? 1 : 0;
  r.ellipse(3 + s, 3, 14, 10, C.YELLOW, C.INK);
  r.rect(4 + s, 5, 3, 2, C.YELLOW_LIGHT);
  r.rect(1, 12, 18, 3, C.GRAY);
  r.frame(1, 12, 18, 3, C.INK);
  r.rect(9 + s, 0, 2, 3, C.INK);
  if (f) { r.rect(0, 2, 1, 4, C.WHITE); r.rect(19, 2, 1, 4, C.WHITE); }
});

// ---------------------------------------------------------------- interfaz
// Damero de las referencias IA (3/12): dos naranjas medidos en las referencias, cuadros de 10 px.
const DAMERO_OSCURO = packABGR(0xf7, 0x5f, 0x00), DAMERO_CLARO = packABGR(0xf9, 0x82, 0x00);
registerPlaceholder('backgrounds/damero', (r) => {
  for (let y = 0; y < 20; y += 10) for (let x = 0; x < 20; x += 10) r.rectRGBA(x, y, 10, 10, ((x + y) / 10) % 2 ? DAMERO_CLARO : DAMERO_OSCURO);
});

/** Rectangulo redondeado relleno (radio en px). */
function round(r: Parameters<Parameters<typeof registerPlaceholder>[1]>[0], x: number, y: number, w: number, h: number, rad: number, c: number): void {
  for (let j = 0; j < h; j++) {
    const dy = j < rad ? rad - j - 0.5 : j >= h - rad ? j - (h - rad) + 0.5 : 0;
    const cut = dy > 0 ? Math.round(rad - Math.sqrt(Math.max(0, rad * rad - dy * dy))) : 0;
    r.rect(x + cut, y + j, w - cut * 2, 1, c);
  }
}

registerPlaceholder('ui/marco-escenario', (r) => {
  round(r, 0, 0, 16, 16, 5, C.INK);
  round(r, 1, 1, 14, 14, 4, C.WHITE);
  round(r, 4, 4, 8, 8, 2, C.INK);
  // centro transparente: se "borra" pintando con la mascara (el provisorio deja 1 px de tinta adentro)
});

function button(base: number, light: number, shade: number) {
  return (r: Parameters<Parameters<typeof registerPlaceholder>[1]>[0], f: number) => {
    const press = f === 1 ? 2 : 0;
    const body = f === 2 ? C.GRAY : base, top = f === 2 ? C.WHITE : light;
    round(r, 0, press, 36, 20 - press, 6, C.INK);
    round(r, 1, 1 + press, 34, 18 - press, 5, shade);
    round(r, 1, 1 + press, 34, 13 - press, 5, body);
    r.rect(6, 2 + press, 24, 1, top);
  };
}
registerPlaceholder('ui/boton', button(C.CREAM, C.WHITE, C.GRAY));
registerPlaceholder('ui/boton-principal', button(C.ORANGE, C.YELLOW, C.ORANGE_DARK));

registerPlaceholder('ui/cartel', (r) => {
  round(r, 0, 0, 36, 20, 6, C.INK);
  round(r, 1, 1, 34, 18, 5, C.ORANGE_DARK);
  round(r, 1, 1, 34, 13, 5, C.YELLOW);
  r.rect(6, 2, 24, 1, C.YELLOW_LIGHT);
});

registerPlaceholder('ui/riel', (r) => {
  r.rect(0, 3, 8, 2, C.SLATE);
  r.rect(0, 3, 8, 1, C.GRAY);
  r.rect(2, 5, 2, 2, C.SLATE);
});

registerPlaceholder('ui/carga-burger', (r, f) => {
  r.ellipse(2, 40, 52, 8, C.WHITE, C.INK); // plato
  if (f >= 1) { r.ellipse(8, 33, 40, 9, 16 + 13, C.INK); }
  if (f >= 2) { r.ellipse(6, 27, 44, 9, 16 + 8, C.INK); }
  if (f >= 3) { r.fillPoly([6, 28, 50, 28, 44, 34, 28, 31, 12, 34], 16 + 15); }
  if (f >= 4) { for (let x = 6; x < 50; x += 6) r.ellipse(x, 23, 8, 5, C.GREEN, C.INK); }
  if (f >= 5) { r.ellipse(6, 6, 44, 22, 16 + 13, C.INK); r.rect(10, 22, 36, 3, 16 + 13); r.pset(18, 12, C.WHITE); r.pset(28, 10, C.WHITE); r.pset(36, 13, C.WHITE); }
});

// Titulo animado (brand/titulo): estrella rosa y tres franjas por palabra. Solo respaldo;
// el borrador IA real sale de production/graphics/ia/_recetas/titulo.cjs.
registerPlaceholder('brand/titulo', (r, f) => {
  if (f === 0 || f === 1 || f >= 6) r.ellipse(10, 6, 160, 112, C.RED, C.INK);
  const words: [number, number, number, number, number][] = [[44, 14, 92, 24, C.WHITE], [8, 42, 164, 34, C.YELLOW], [28, 78, 124, 32, C.ORANGE]];
  words.forEach(([x, y, w, h, c], i) => {
    if (f === 1 || (f >= 2 && f <= 4 && f - 2 !== i)) return;
    r.rect(x, y, w, h, f === 5 ? C.WHITE : c);
    r.frame(x, y, w, h, C.INK);
  });
  if (f >= 6) r.rect(20 + (f - 6) * 20, 42, 4, 68, C.WHITE);
});
