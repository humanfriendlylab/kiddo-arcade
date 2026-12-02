// Pantallas del shell: encendido, apertura Kiddtendo, carga, titulo, menu y
// "como se juega". Todo dibujado en el framebuffer con la paleta de marca.
import type { Renderer } from '../engine/fb';
import { BIG_FONT } from '../engine/font-big';
import { C } from '../engine/palette';
import { gfx } from '../assets/gfx';
import type { Rect } from './layout';

/** Cuadros de Quillito grande por nombre (characters/quillito). */
export const Q = { quieto1: 0, quieto2: 1, parpadeo: 2, festeja1: 3, festeja2: 4, triste1: 5, triste2: 6, senala: 7 } as const;

/** Tiempos de la apertura (ms). */
export const BOOT = { on: 350, slideEnd: 1250, chime: 1250, hold: 2300, fade: 2750 };
export const LOADING_MIN_MS = 1200;

const ease = (k: number) => 1 - (1 - k) ** 3;

export function renderPower(r: Renderer, scr: Rect, t: number, on: boolean): void {
  const cx = scr.x + scr.w / 2, cy = scr.y + scr.h / 2;
  r.rect(scr.x, scr.y, scr.w, scr.h, C.INK);
  // Interruptor ON/OFF (guino al poster KIDDOFF)
  r.rect(cx - 20, cy - 44, 40, 58, C.CREAM);
  r.frame(cx - 20, cy - 44, 40, 58, C.BLUE);
  r.rect(cx - 18, cy - 42, 36, 2, C.WHITE);
  r.text('ON', cx, cy - 37, C.BLUE, { align: 'center' });
  r.text('OFF', cx, cy + 5, C.BLUE, { align: 'center' });
  r.rect(cx - 9, cy - 26, 18, 26, C.SKY);
  r.frame(cx - 9, cy - 26, 18, 26, C.INK);
  const ty = on ? cy - 25 : cy - 13;
  r.rect(cx - 8, ty, 16, 12, C.BLUE_MID);
  r.rect(cx - 8, ty, 16, 2, C.SKY_LIGHT);
  r.frame(cx - 8, ty, 16, 12, C.INK);
  if (!on && Math.floor(t / 500) % 2 === 0) r.text('TOCÁ PARA ENCENDER', cx, cy + 44, C.YELLOW, { align: 'center', outline: C.INK });
}

export function renderBoot(r: Renderer, scr: Rect, t: number): void {
  const cx = scr.x + scr.w / 2, cy = scr.y + Math.floor(scr.h / 2) - 10;
  r.rect(scr.x, scr.y, scr.w, scr.h, C.INK);
  if (t < BOOT.on) {
    // encendido tipo pantalla: una linea que se abre
    const k = t / BOOT.on;
    const h = Math.max(1, Math.round(scr.h * ease(k) * 0.5)) * 2;
    r.rect(scr.x, cy - h / 2, scr.w, h, C.BLUE);
    r.rect(scr.x, cy, scr.w, 1, C.WHITE);
    return;
  }
  r.rect(scr.x, scr.y, scr.w, scr.h, C.BLUE);
  // el logo cae desde arriba con un rebote corto
  const k = Math.min(1, (t - BOOT.on) / (BOOT.slideEnd - BOOT.on));
  const bounce = k >= 1 ? Math.max(0, Math.round(Math.sin(((t - BOOT.slideEnd) / 140) * Math.PI) * 3 * Math.max(0, 1 - (t - BOOT.slideEnd) / 280))) : 0;
  const y = Math.round(scr.y - 40 + (cy - scr.y + 40) * ease(k)) - bounce;
  r.img(gfx.get('brand/kiddtendo-logo'), cx, y);
  // destello en la esquina del logo
  if (t >= BOOT.chime && t < BOOT.chime + 420) {
    const f = Math.floor((t - BOOT.chime) / 70);
    const sx = cx + 62, sy = y - 17, s = [1, 3, 5, 3, 1, 0][f] ?? 0;
    r.rect(sx - s, sy, s * 2 + 1, 1, C.WHITE);
    r.rect(sx, sy - s, 1, s * 2 + 1, C.WHITE);
    if (s > 2) { r.pset(sx - 1, sy - 1, C.YELLOW_LIGHT); r.pset(sx + 1, sy + 1, C.YELLOW_LIGHT); r.pset(sx + 1, sy - 1, C.YELLOW_LIGHT); r.pset(sx - 1, sy + 1, C.YELLOW_LIGHT); }
  }
  if (t > BOOT.chime) r.text('KIDDO GAMES', cx, cy + 26, C.SKY_LIGHT, { align: 'center' });
}

export function renderLoading(r: Renderer, scr: Rect, t: number): void {
  const cy = scr.y + Math.floor(scr.h / 2);
  r.rect(scr.x, scr.y, scr.w, scr.h, C.CREAM);
  const p = Math.min(1, t / LOADING_MIN_MS);
  const x0 = scr.x + 24, w = scr.w - 48, y = cy + 20;
  r.rect(x0, y, w, 6, C.GRAY);
  r.rect(x0, y, Math.round(w * p), 6, C.ORANGE);
  r.frame(x0 - 1, y - 1, w + 2, 8, C.BLUE);
  const kx = x0 + Math.round((w - 4) * p);
  r.img(gfx.get('characters/quillito-mini'), kx, y - 1, { frame: Math.floor(t / 107) % 4 });
  r.text('CARGANDO' + '.'.repeat(Math.floor(t / 250) % 4), x0, y + 14, C.BLUE);
}

/** Rayos de sol detras (como las piezas de Kiddo: Combo BigKid, KIDDOFF). */
function sunburst(r: Renderer, scr: Rect, cx: number, cy: number, t: number, a: number, b: number): void {
  r.rect(scr.x, scr.y, scr.w, scr.h, a);
  const rot = t / 6000;
  for (let y = scr.y; y < scr.y + scr.h; y++)
    for (let x = scr.x; x < scr.x + scr.w; x++) {
      const ang = Math.atan2(y + 0.5 - cy, x + 0.5 - cx) / (Math.PI * 2) + rot;
      if ((((ang * 16) % 1) + 1) % 1 < 0.5) r.pset(x, y, b);
    }
}

/** Letras "apiladas" con extrusion (estilo grafico de Kiddo). */
function stacked(r: Renderer, s: string, x: number, y: number, face: number, depth: number): void {
  for (let d = depth; d > 0; d--) r.text(s, x, y + d, C.ORANGE_DARK, { align: 'center', outline: C.BLUE, font: BIG_FONT });
  r.text(s, x, y, face, { align: 'center', outline: C.BLUE, font: BIG_FONT });
}

export function renderTitle(r: Renderer, scr: Rect, t: number, beatMs: number, showTap: boolean): void {
  const cx = scr.x + scr.w / 2;
  sunburst(r, scr, cx, scr.y + 150, t, C.SKY, C.SKY_LIGHT);
  const bob = Math.floor(t / (beatMs / 2)) % 2;
  stacked(r, 'KIDDO', cx, scr.y + 48 + bob, C.CREAM, 3);
  r.rect(scr.x + 26, scr.y + 70, scr.w - 52, 18, C.ORANGE);
  r.frame(scr.x + 26, scr.y + 70, scr.w - 52, 18, C.BLUE);
  r.text('ARCADE', cx, scr.y + 74, C.WHITE, { align: 'center', outline: C.BLUE, font: BIG_FONT });
  // piso a cuadros
  const fy = scr.y + 228;
  for (let x = scr.x; x < scr.x + scr.w; x += 8)
    for (let y = fy; y < scr.y + scr.h; y += 8) r.rect(x, y, 8, 8, ((x - scr.x) / 8 + (y - fy) / 8) % 2 ? C.CREAM : C.ORANGE);
  r.rect(scr.x, fy, scr.w, 2, C.BLUE);
  // Kiddito: pestanea cada ~3 s y marca el pulso
  const blink = t % 3000 > 2850;
  r.ellipse(cx - 18, fy - 4, 36, 7, C.BLUE_MID);
  r.img(gfx.get('characters/quillito'), cx, fy, { frame: blink ? Q.parpadeo : bob ? Q.quieto2 : Q.quieto1 });
  if (showTap && Math.floor(t / 450) % 2 === 0) r.text('TOCÁ PARA JUGAR', cx, scr.y + 250, C.WHITE, { align: 'center', outline: C.BLUE });
  r.text('SOLO EN KIDDO.', cx, scr.y + scr.h - 14, C.BLUE, { align: 'center' });
}

export interface MenuItem { id: 'play' | 'howto' | 'sound'; label: string }

export function menuRects(scr: Rect): Rect[] {
  return [0, 1, 2].map((i) => ({ x: scr.x + 30, y: scr.y + 128 + i * 30, w: scr.w - 60, h: 24 }));
}

export function renderMenu(r: Renderer, scr: Rect, t: number, items: MenuItem[], pressed: number): void {
  const cx = scr.x + scr.w / 2;
  sunburst(r, scr, cx, scr.y + 150, t, C.SKY, C.SKY_LIGHT);
  stacked(r, 'KIDDO', cx, scr.y + 48, C.CREAM, 3);
  r.rect(scr.x + 26, scr.y + 70, scr.w - 52, 18, C.ORANGE);
  r.frame(scr.x + 26, scr.y + 70, scr.w - 52, 18, C.BLUE);
  r.text('ARCADE', cx, scr.y + 74, C.WHITE, { align: 'center', outline: C.BLUE, font: BIG_FONT });
  menuRects(scr).forEach((b, i) => {
    const down = pressed === i ? 2 : 0;
    r.rect(b.x + 2, b.y + 2, b.w, b.h, C.BLUE); // sombra dura
    r.rect(b.x + down, b.y + down, b.w, b.h, i === 0 ? C.ORANGE : C.CREAM);
    r.frame(b.x + down, b.y + down, b.w, b.h, C.BLUE);
    r.rect(b.x + 1 + down, b.y + 1 + down, b.w - 2, 1, i === 0 ? C.YELLOW : C.WHITE);
    r.text(items[i].label, cx + down, b.y + 9 + down, i === 0 ? C.WHITE : C.BLUE, { align: 'center', outline: i === 0 ? C.BLUE : undefined });
  });
  const fy = scr.y + 240;
  for (let x = scr.x; x < scr.x + scr.w; x += 8)
    for (let y = fy; y < scr.y + scr.h; y += 8) r.rect(x, y, 8, 8, ((x - scr.x) / 8 + (y - fy) / 8) % 2 ? C.CREAM : C.ORANGE);
  r.rect(scr.x, fy, scr.w, 2, C.BLUE);
  r.img(gfx.get('characters/quillito'), scr.x + scr.w - 26, fy, { frame: Math.floor(t / 428) % 2 ? Q.festeja2 : Q.festeja1 });
}

export function renderHowto(r: Renderer, scr: Rect): void {
  const cx = scr.x + scr.w / 2;
  r.rect(scr.x, scr.y, scr.w, scr.h, C.CREAM);
  r.text('CÓMO SE JUEGA', cx, scr.y + 28, C.ORANGE, { align: 'center', outline: C.BLUE, font: BIG_FONT });
  const lines = [
    'HACÉ LO QUE DICE', 'LA PANTALLA', 'ANTES DE QUE QUILLITO', 'TOQUE LA CAMPANA.', '',
    'TOCÁ. MANTENÉ.', 'DESLIZÁ. ARRASTRÁ.', '',
    '3 VIDAS.', 'CADA 3 PEDIDOS:', 'HORA PICO.',
  ];
  lines.forEach((l, i) => r.text(l, cx, scr.y + 64 + i * 12, C.BLUE, { align: 'center' }));
  r.text('TOCÁ PARA VOLVER', cx, scr.y + scr.h - 30, C.INK, { align: 'center' });
}
