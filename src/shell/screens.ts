// Pantallas del shell: encendido, apertura Kiddtendo, carga, titulo, menu y
// "como se juega". Graficos desde el manifiesto (reemplazables) + fuente de
// titulares; animaciones y efectos por codigo.
import type { Renderer } from '../engine/fb';
import { C, packABGR } from '../engine/palette';
import { gfx } from '../assets/gfx';
import { display } from '../assets/fonts';
import type { Rect } from './layout';
import { button, checkerBg, drawLives, sunburst, type ButtonState } from './ui';

/** Cuadros de Quillito grande por nombre (characters/quillito). */
export const Q = { quieto1: 0, quieto2: 1, parpadeo: 2, festeja1: 3, festeja2: 4, triste1: 5, triste2: 6, senala: 7 } as const;

/**
 * Apertura (ms): encendido de pantalla, el logo cae con un degradado arcoiris
 * que se desplaza, un barrido blanco lo deja limpio de izquierda a derecha,
 * destello + campana, y fundido a crema.
 */
export const BOOT = { on: 320, slideEnd: 1000, sweepStart: 1050, sweepEnd: 2150, chime: 2150, hold: 2900, fade: 3300 };

const ease = (k: number) => 1 - (1 - k) ** 3;
const easeInOut = (k: number) => (k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2);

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
  if (!on && Math.floor(t / 500) % 2 === 0) r.text('Tocá para encender', cx, cy + 42, C.YELLOW, { align: 'center', font: display.at(16), outline: C.INK });
}

/** Color de arcoiris cuantizado en 12 tonos (bandas visibles, como en consola). */
function rainbow(h: number): number {
  const q = (Math.floor((((h % 1) + 1) % 1) * 12) / 12) * 6;
  const i = Math.floor(q), f = q - i;
  const v = 255, p = 40, up = Math.round(p + (v - p) * f), dn = Math.round(v - (v - p) * f);
  const [rr, gg, bb] = [[v, up, p], [dn, v, p], [p, v, up], [p, dn, v], [up, p, v], [v, p, dn]][i % 6];
  return packABGR(rr, gg, bb);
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
  const g = gfx.get('brand/kiddtendo-logo');
  const k = Math.min(1, (t - BOOT.on) / (BOOT.slideEnd - BOOT.on));
  const bounce = t > BOOT.slideEnd ? Math.max(0, Math.round(Math.sin(((t - BOOT.slideEnd) / 130) * Math.PI) * 3 * Math.max(0, 1 - (t - BOOT.slideEnd) / 260))) : 0;
  const y = Math.round(scr.y - 40 + (cy - scr.y + 40) * ease(k)) - bounce;
  // barrido: borde del blanco que avanza de izquierda a derecha
  const sk = Math.max(0, Math.min(1, (t - BOOT.sweepStart) / (BOOT.sweepEnd - BOOT.sweepStart)));
  const W = g.frameW, band = 26;
  const front = -band + (W + band * 2) * easeInOut(sk);
  const x0 = Math.round(cx) - g.ax, y0 = y - g.ay;
  for (let j = 0; j < g.frameH; j++)
    for (let i = 0; i < W; i++) {
      const v = g.img.px[j * g.img.w + i];
      if (v >>> 24 < 128) continue;
      let col: number;
      if (sk >= 1 || i < front - band) col = r.color(C.WHITE);
      else if (i < front - band + 2) col = packABGR(255, 255, 230); // filo brillante del barrido
      else col = rainbow((i - front) / 90 - t / 700); // degradado que se desplaza
      r.psetRGBA(x0 + i, y0 + j, col);
    }
  // destello en la esquina del logo
  if (t >= BOOT.chime && t < BOOT.chime + 420) {
    const f = Math.floor((t - BOOT.chime) / 70);
    const sx = cx + 62, sy = y - 17, s = [1, 3, 5, 3, 1, 0][f] ?? 0;
    r.rect(sx - s, sy, s * 2 + 1, 1, C.WHITE);
    r.rect(sx, sy - s, 1, s * 2 + 1, C.WHITE);
  }
  if (t > BOOT.chime) r.text('Kiddo Games', cx, cy + 22, C.SKY_LIGHT, { align: 'center', font: display.at(16) });
}

/**
 * Carga real (sin espera artificial): Quillito arma una burger, una capa por
 * tramo cargado. Si todo ya estaba cargado, el shell saltea esta pantalla.
 */
export function renderLoading(r: Renderer, scr: Rect, t: number, progress: number): void {
  const cx = scr.x + scr.w / 2, cy = scr.y + Math.floor(scr.h / 2);
  checkerBg(r, scr.x, scr.y, scr.w, scr.h, t);
  r.rect(scr.x + 20, cy - 70, scr.w - 40, 120, C.CREAM);
  r.frame(scr.x + 20, cy - 70, scr.w - 40, 120, C.INK);
  const burger = gfx.get('ui/carga-burger');
  const layer = Math.min(burger.frames - 1, Math.floor(progress * (burger.frames - 1) + 0.0001));
  r.img(burger, cx + 12, cy + 18, { frame: layer });
  r.img(gfx.get('characters/quillito-mini'), cx - 36, cy + 18, { frame: Math.floor(t / 107) % 4 });
  r.text('Armando tu pedido', cx, cy - 58, C.INK, { align: 'center', font: display.at(16) });
  r.rect(scr.x + 32, cy + 30, scr.w - 64, 4, C.GRAY);
  r.rect(scr.x + 32, cy + 30, Math.round((scr.w - 64) * progress), 4, C.ORANGE);
}

/**
 * Titulo animado KIDDO'S MINIGAME MANIA (brand/titulo), en ms desde que aparece:
 * la estrella explota girando, MINIGAME entra de la izquierda, MANIA de la derecha,
 * Kiddo's cae de arriba, golpe con flash blanco y temblor, y queda en reposo con un
 * barrido de brillo + destellos que se repite (cuadros brillo-1..8).
 */
export const TITLE = {
  star: [0, 300], minigame: [180, 460], mania: [320, 600], kiddos: [520, 800],
  slam: 800, flash: 100, shake: 260, idle: 1300, shineEvery: 2600, shineMs: 60,
} as const;
const TF = { completo: 0, estrella: 1, kiddos: 2, minigame: 3, mania: 4, silueta: 5, brillo: 6, brillos: 8 } as const;
const clamp01 = (k: number) => Math.max(0, Math.min(1, k));
const easeOutBack = (k: number) => 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2;

/** Dibuja el titulo centrado en (cx, cy). `t` = ms desde que aparece; sin intro arranca en reposo. */
export function drawTitle(r: Renderer, cx: number, cy: number, t: number, intro = true): void {
  const g = gfx.get('brand/titulo');
  if (!intro) t += TITLE.idle;
  if (t < TITLE.slam) {
    const k = clamp01((t - TITLE.star[0]) / (TITLE.star[1] - TITLE.star[0]));
    if (k > 0) r.imgX(g, cx, cy, { frame: TF.estrella, sx: Math.max(0.05, easeOutBack(k)), rot: (1 - k) * -0.7 });
    const slide = (frame: number, [a, b]: readonly [number, number], dx: number, dy: number) => {
      if (t < a) return;
      const e = 1 - easeOutBack(clamp01((t - a) / (b - a)));
      r.img(g, Math.round(cx + dx * e), Math.round(cy + dy * e), { frame });
    };
    slide(TF.minigame, TITLE.minigame, -190, 0);
    slide(TF.mania, TITLE.mania, 190, 0);
    slide(TF.kiddos, TITLE.kiddos, 0, -110);
    return;
  }
  const since = t - TITLE.slam;
  // temblor del golpe: 2 px que se apagan
  const amp = since < TITLE.shake ? Math.round(2 * (1 - since / TITLE.shake)) : 0;
  const sx = amp * (Math.floor(since / 33) % 2 ? 1 : -1), sy = amp * (Math.floor(since / 50) % 2 ? -1 : 1);
  if (since < TITLE.flash) {
    r.img(g, cx + sx, cy + sy, { frame: TF.estrella });
    r.img(g, cx + sx, cy + sy, { frame: TF.silueta });
    return;
  }
  let frame: number = TF.completo;
  if (t >= TITLE.idle) {
    const ph = (t - TITLE.idle) % TITLE.shineEvery;
    if (ph < TF.brillos * TITLE.shineMs) frame = TF.brillo + Math.floor(ph / TITLE.shineMs);
  }
  r.img(g, cx + sx, cy + sy, { frame });
}

/** Centro del logo en titulo y menu: de ahi salen los rayos del fondo. */
export const LOGO_Y = 70;

/** Fondo de rayos que nacen del centro del logo (celestes, como el cielo de Kiddo). */
function logoRays(r: Renderer, scr: Rect, t: number): void {
  sunburst(r, scr, scr.x + scr.w / 2, scr.y + LOGO_Y, t, C.SKY, C.SKY_LIGHT);
}

/** Piso a cuadros con borde de tinta desde y hasta abajo. */
function floor(r: Renderer, scr: Rect, fy: number, t = 0): void {
  checkerBg(r, scr.x, fy, scr.w, scr.y + scr.h - fy, t);
  r.rect(scr.x, fy, scr.w, 2, C.INK);
}

export function renderTitle(r: Renderer, scr: Rect, t: number, beatMs: number, showTap: boolean): void {
  const cx = scr.x + scr.w / 2;
  logoRays(r, scr, t);
  const bob = Math.floor(t / (beatMs / 2)) % 2;
  drawTitle(r, cx, scr.y + LOGO_Y + (t >= TITLE.idle ? bob : 0), t);
  const fy = scr.y + scr.h - 56;
  floor(r, scr, fy);
  const blink = t % 3000 > 2850;
  r.ellipse(cx - 22, fy - 3, 44, 7, C.BLUE_MID);
  // Quillito entra de un salto despues del golpe del titulo
  const hop = t < TITLE.slam ? 200 : t < TITLE.slam + 260 ? Math.round(Math.sin(((t - TITLE.slam) / 260) * Math.PI) * 10) : 0;
  if (t >= TITLE.slam) r.img(gfx.get('characters/quillito'), cx, fy - hop, { frame: hop ? Q.festeja1 : blink ? Q.parpadeo : bob ? Q.quieto2 : Q.quieto1 });
  if (showTap && t >= TITLE.idle) {
    const s = 0.5 + 0.5 * Math.sin((t / beatMs) * Math.PI);
    r.text('Tocá para jugar', cx, fy + 18, s > 0.25 ? C.WHITE : C.YELLOW, { align: 'center', font: display.at(20), outline: C.INK });
  }
  r.text('Solo en Kiddo.', cx, scr.y + scr.h - 18, C.CREAM, { align: 'center', font: display.at(16), outline: C.INK });
}

export interface MenuItem { id: 'play' | 'ranking' | 'howto' | 'sound'; label: string }

/** Botones del menu (a la derecha; Quillito ocupa la izquierda sobre el piso). */
export function menuRects(scr: Rect): Rect[] {
  return [0, 1, 2, 3].map((i) => ({ x: scr.x + 78, y: scr.y + 136 + i * 31, w: 96, h: 26 }));
}

export function renderMenu(r: Renderer, scr: Rect, t: number, items: MenuItem[], pressed: number): void {
  const cx = scr.x + scr.w / 2;
  logoRays(r, scr, t);
  drawTitle(r, cx, scr.y + LOGO_Y, t, false);
  const fy = scr.y + scr.h - 30;
  floor(r, scr, fy);
  // Quillito grande a la izquierda: saluda y salta al pulso
  const beat = t / (60000 / 140);
  const hop = beat % 2 < 0.25 ? 3 : 0;
  r.ellipse(scr.x + 18, fy - 3, 44, 7, C.BLUE_MID);
  r.img(gfx.get('characters/quillito'), scr.x + 40, fy - hop, { frame: Math.floor(beat) % 2 ? Q.festeja2 : Q.festeja1 });
  // botones: entran escalonados desde la derecha con rebote
  menuRects(scr).forEach((b, i) => {
    const k = Math.max(0, Math.min(1, (t - 80 - i * 70) / 320));
    const dx = Math.round((1 - easeOutBack(k)) * 120);
    const st: ButtonState = pressed === i ? 'presionado' : 'normal';
    button(r, { ...b, x: b.x + dx }, items[i].label, st, i === 0);
    if (items[i].id === 'ranking') r.img(gfx.get('ui/trofeo'), b.x + dx + 12, b.y + 20);
  });
}

export function renderHowto(r: Renderer, scr: Rect): void {
  const cx = scr.x + scr.w / 2;
  r.rect(scr.x, scr.y, scr.w, scr.h, C.CREAM);
  r.text('Cómo jugar', cx, scr.y + 16, C.ORANGE, { align: 'center', font: display.at(24), outline: C.INK });
  const f = display.at(16);
  const lines = ['Hacé lo que dice', 'antes de que Quillito', 'toque la campana.', '', 'Tocá, mantené,', 'deslizá o arrastrá.', '', 'Cada error se come', 'una burger.', '', 'Cada 3 pedidos,', 'hora pico.'];
  let y = scr.y + 54;
  for (const l of lines) {
    if (!l) { y += f.lineHeight >> 1; continue; }
    r.text(l, cx, y, C.INK, { align: 'center', font: f });
    y += f.lineHeight;
  }
  drawLives(r, cx - 17, y + 30, 3);
  r.text('Tocá para volver', cx, scr.y + scr.h - 18, C.BLUE, { align: 'center', font: f });
}

/** Panel crema con borde (tarjetas de pausa, fin y ranking). */
export function panel(r: Renderer, x: number, y: number, w: number, h: number): void {
  const g = gfx.get('ui/boton');
  r.nine(g, 0, g.spec.nineSlice ?? [6, 6, 8, 6], x, y, w, h);
}

/** Botones de pausa: Seguir (donde estaba "tocá para seguir") y Menú. */
export function pauseRects(scr: Rect): Rect[] {
  return [0, 1].map((i) => ({ x: scr.x + 30, y: scr.y + 128 + i * 36, w: scr.w - 60, h: 28 }));
}

export function renderPause(r: Renderer, scr: Rect, pressed: number): void {
  const cx = scr.x + scr.w / 2;
  panel(r, scr.x + 18, scr.y + 66, scr.w - 36, 146);
  r.text('Pausa', cx, scr.y + 78, C.ORANGE, { align: 'center', font: display.at(24), outline: C.INK });
  r.text('La fila te espera.', cx, scr.y + 104, C.INK, { align: 'center', font: display.at(16) });
  const [a, b] = pauseRects(scr);
  button(r, a, 'Seguir', pressed === 0 ? 'presionado' : 'normal', true);
  button(r, b, 'Menú', pressed === 1 ? 'presionado' : 'normal');
}

/** Fin de partida: Otra vuelta, Ranking y Menú. */
export function overRects(scr: Rect): Rect[] {
  return [0, 1, 2].map((i) => ({ x: scr.x + 30, y: scr.y + 128 + i * 34, w: scr.w - 60, h: 28 }));
}

export function renderOver(r: Renderer, scr: Rect, t: number, score: number, orders: number, pressed: number): void {
  const cx = scr.x + scr.w / 2;
  checkerBg(r, scr.x, scr.y, scr.w, scr.y + scr.h, t);
  const drop = Math.round((1 - easeOutBack(Math.min(1, t / 380))) * -90);
  panel(r, scr.x + 16, scr.y + 22 + drop, scr.w - 32, 96);
  r.text('Se cerró la cocina', cx, scr.y + 32 + drop, C.ORANGE, { align: 'center', font: display.at(20), outline: C.INK });
  r.text(`${score} ${score === 1 ? 'punto' : 'puntos'}`, cx, scr.y + 60 + drop, C.INK, { align: 'center', font: display.at(24) });
  r.text(`${orders} ${orders === 1 ? 'pedido' : 'pedidos'}`, cx, scr.y + 88 + drop, C.SLATE, { align: 'center', font: display.at(16) });
  if (t > 500) overRects(scr).forEach((b, i) => button(r, b, ['Otra vuelta', 'Ranking', 'Menú'][i], pressed === i ? 'presionado' : 'normal', i === 0));
  r.img(gfx.get('characters/quillito'), cx, scr.y + scr.h, { frame: Math.floor(t / 428) % 2 ? Q.triste2 : Q.triste1 });
}

/** Ruedas de iniciales: flecha arriba, letra, flecha abajo (3 columnas) y boton Listo. */
export function nameRects(scr: Rect): { up: Rect[]; down: Rect[]; ok: Rect } {
  const cx = scr.x + scr.w / 2;
  const col = (i: number) => cx - 17 + (i - 1) * 42;
  return {
    up: [0, 1, 2].map((i) => ({ x: col(i), y: scr.y + 118, w: 34, h: 24 })),
    down: [0, 1, 2].map((i) => ({ x: col(i), y: scr.y + 186, w: 34, h: 24 })),
    ok: { x: scr.x + 40, y: scr.y + 232, w: scr.w - 80, h: 28 },
  };
}

function arrow(r: Renderer, b: Rect, up: boolean, on: boolean): void {
  const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
  const s = up ? -1 : 1;
  r.fillPoly([cx - 9, cy - 4 * s, cx + 9, cy - 4 * s, cx, cy + 6 * s], C.INK);
  r.fillPoly([cx - 6, cy - 3 * s, cx + 6, cy - 3 * s, cx, cy + 4 * s], on ? C.YELLOW : C.ORANGE);
}

export function renderNameEntry(r: Renderer, scr: Rect, t: number, name: string, score: number, pos: number, pressed: string | null): void {
  const cx = scr.x + scr.w / 2;
  logoRays(r, scr, t);
  panel(r, scr.x + 12, scr.y + 18, scr.w - 24, 270);
  // fila "trofeo + Puesto N" centrada
  const f16 = display.at(16), place = `Puesto ${pos + 1}`, rowW = 24 + r.measure(place, f16);
  r.img(gfx.get('ui/trofeo'), cx - rowW / 2 + 10, scr.y + 46 + (Math.floor(t / 214) % 2));
  r.text(place, cx - rowW / 2 + 24, scr.y + 30, C.ORANGE_DARK, { align: 'left', font: f16 });
  r.text('Nuevo récord', cx, scr.y + 52, C.ORANGE, { align: 'center', font: display.at(20), outline: C.INK });
  r.text(`${score} ${score === 1 ? 'punto' : 'puntos'}`, cx, scr.y + 78, C.INK, { align: 'center', font: f16 });
  r.text('Dejá tus iniciales', cx, scr.y + 96, C.SLATE, { align: 'center', font: f16 });
  const R = nameRects(scr);
  for (let i = 0; i < 3; i++) {
    arrow(r, R.up[i], true, pressed === `u${i}`);
    arrow(r, R.down[i], false, pressed === `d${i}`);
    const b = { x: R.up[i].x, y: scr.y + 146, w: 34, h: 36 };
    r.rect(b.x, b.y, b.w, b.h, C.INK);
    r.rect(b.x + 2, b.y + 2, b.w - 4, b.h - 4, C.WHITE);
    const f = display.at(24);
    r.text(name[i], b.x + b.w / 2, b.y + Math.floor((b.h - f.bodyHeight) / 2), C.BLUE, { align: 'center', font: f });
  }
  button(r, R.ok, 'Listo', pressed === 'ok' ? 'presionado' : 'normal', true);
}

/** Tabla de ranking. `fromGame`: botones Otra vuelta / Menú; si no, Volver. */
export function rankingRects(scr: Rect, fromGame: boolean): Rect[] {
  return fromGame
    ? [0, 1].map((i) => ({ x: scr.x + 12 + i * 80, y: scr.y + scr.h - 38, w: 76, h: 28 }))
    : [{ x: scr.x + 40, y: scr.y + scr.h - 38, w: scr.w - 80, h: 28 }];
}

export function renderRanking(r: Renderer, scr: Rect, t: number, list: { name: string; score: number }[], highlight: number | null, fromGame: boolean, pressed: number): void {
  const cx = scr.x + scr.w / 2;
  logoRays(r, scr, t);
  panel(r, scr.x + 8, scr.y + 10, scr.w - 16, 262);
  r.img(gfx.get('ui/trofeo'), scr.x + 30, scr.y + 38);
  r.text('Ranking', cx + 10, scr.y + 20, C.ORANGE, { align: 'center', font: display.at(24), outline: C.INK });
  const f = display.at(16);
  if (!list.length) {
    ['Todavía no hay récords.', 'Jugá y dejá', 'tus iniciales.'].forEach((l, i) => r.text(l, cx, scr.y + 110 + i * 20, C.INK, { align: 'center', font: f }));
  }
  list.forEach((e, i) => {
    const y = scr.y + 54 + i * 20;
    const k = Math.max(0, Math.min(1, (t - i * 40) / 200)); // filas que entran en cascada
    if (k <= 0) return;
    const dx = Math.round((1 - k) * 40);
    if (i === highlight && Math.floor(t / 300) % 2 === 0) r.rect(scr.x + 14, y - 3, scr.w - 28, 18, C.YELLOW);
    const col = i < 3 ? [C.ORANGE, C.BLUE, C.ORANGE_DARK][i] : C.INK;
    r.text(`${i + 1}.`, scr.x + 36 + dx, y, col, { align: 'right', font: f });
    r.text(e.name, scr.x + 44 + dx, y, C.INK, { align: 'left', font: f });
    r.text(String(e.score), scr.x + scr.w - 20 + dx, y, C.INK, { align: 'right', font: f });
  });
  const labels = fromGame ? ['Jugar', 'Menú'] : ['Volver'];
  rankingRects(scr, fromGame).forEach((b, i) => button(r, b, labels[i], pressed === i ? 'presionado' : 'normal', i === 0));
}
