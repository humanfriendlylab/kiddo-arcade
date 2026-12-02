// Provisorios del shell (arte por codigo de v0.2). Solo se usan para generar
// los PNG provisorios y como respaldo si falta un archivo.
import { registerPlaceholder } from '../assets/placeholders';
import { C } from '../engine/palette';
import { parseSpr, sprite } from '../engine/spr';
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

const HEART = sprite('ui/corazon', 0, ['.11.11.', '1cc1cc1', '1c3ccc1', '1ccccc1', '.1ccc1.', '..1c1..', '...1...'], 3, 3);
const HEART_EMPTY = sprite('ui/corazon-vacio', 0, ['.11.11.', '1ee1ee1', '1eeeee1', '1eeeee1', '.1eee1.', '..1e1..', '...1...'], 3, 3);
registerPlaceholder('ui/corazon', (r, f) => r.spr(f ? HEART_EMPTY : HEART, 3, 3));

registerPlaceholder('ui/campana', (r, f) => {
  const s = f ? 1 : 0;
  r.ellipse(3 + s, 3, 14, 10, C.YELLOW, C.INK);
  r.rect(4 + s, 5, 3, 2, C.YELLOW_LIGHT);
  r.rect(1, 12, 18, 3, C.GRAY);
  r.frame(1, 12, 18, 3, C.INK);
  r.rect(9 + s, 0, 2, 3, C.INK);
  if (f) { r.rect(0, 2, 1, 4, C.WHITE); r.rect(19, 2, 1, 4, C.WHITE); }
});
