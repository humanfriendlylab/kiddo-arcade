// Pantallas del shell: encendido, apertura Kiddtendo, carga, titulo, menu y
// "como se juega". Graficos desde el manifiesto (reemplazables) + fuente de
// titulares; animaciones y efectos por codigo.
import type { Renderer } from '../engine/fb';
import { C, packABGR } from '../engine/palette';
import { gfx } from '../assets/gfx';
import { display } from '../assets/fonts';
import type { Rect } from './layout';
import { button, checkerBg, sunburst, type ButtonState } from './ui';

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
  if (t > BOOT.chime) r.text('KIDDO GAMES', cx, cy + 26, C.SKY_LIGHT, { align: 'center' });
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

export function renderTitle(r: Renderer, scr: Rect, t: number, beatMs: number, showTap: boolean): void {
  const cx = scr.x + scr.w / 2;
  sunburst(r, scr, cx, scr.y + 140, t, C.SKY, C.SKY_LIGHT);
  const bob = Math.floor(t / (beatMs / 2)) % 2;
  drawTitle(r, cx, scr.y + 74 + (t >= TITLE.idle ? bob : 0), t);
  // piso a cuadros
  const fy = scr.y + scr.h - 56;
  checkerBg(r, scr.x, fy, scr.w, scr.y + scr.h - fy, 0);
  r.rect(scr.x, fy, scr.w, 2, C.INK);
  const blink = t % 3000 > 2850;
  r.ellipse(cx - 22, fy - 3, 44, 7, C.BLUE_MID);
  r.img(gfx.get('characters/quillito'), cx, fy, { frame: blink ? Q.parpadeo : bob ? Q.quieto2 : Q.quieto1 });
  if (showTap && t >= TITLE.idle) {
    const s = 0.5 + 0.5 * Math.sin((t / beatMs) * Math.PI);
    r.text('Tocá para jugar', cx, fy + 18, s > 0.25 ? C.WHITE : C.YELLOW, { align: 'center', font: display.at(20), outline: C.INK });
  }
  r.text('SOLO EN KIDDO.', cx, scr.y + scr.h - 12, C.INK, { align: 'center', outline: C.CREAM });
}

export interface MenuItem { id: 'play' | 'howto' | 'sound'; label: string }

export function menuRects(scr: Rect): Rect[] {
  return [0, 1, 2].map((i) => ({ x: scr.x + 26, y: scr.y + 132 + i * 34, w: scr.w - 52, h: 28 }));
}

export function renderMenu(r: Renderer, scr: Rect, t: number, items: MenuItem[], pressed: number): void {
  const cx = scr.x + scr.w / 2;
  sunburst(r, scr, cx, scr.y + 140, t, C.SKY, C.SKY_LIGHT);
  drawTitle(r, cx, scr.y + 66, t, false);
  menuRects(scr).forEach((b, i) => {
    const st: ButtonState = pressed === i ? 'presionado' : 'normal';
    button(r, b, items[i].label, st, i === 0);
  });
  const fy = scr.y + scr.h - 30;
  checkerBg(r, scr.x, fy, scr.w, scr.y + scr.h - fy, 0);
  r.rect(scr.x, fy, scr.w, 2, C.INK);
  r.img(gfx.get('characters/quillito'), scr.x + scr.w - 30, fy + 4, { frame: Math.floor(t / 428) % 2 ? Q.festeja2 : Q.festeja1 });
}

export function renderHowto(r: Renderer, scr: Rect): void {
  const cx = scr.x + scr.w / 2;
  r.rect(scr.x, scr.y, scr.w, scr.h, C.CREAM);
  r.text('Cómo se juega', cx, scr.y + 20, C.ORANGE, { align: 'center', font: display.at(24), outline: C.INK });
  const f = display.at(16);
  const lines = ['Hacé lo que dice', 'la pantalla antes de', 'que Quillito toque', 'la campana.', '', 'Tocá · Mantené', 'Deslizá · Arrastrá', '', '3 vidas.', 'Cada 3 pedidos:', 'hora pico.'];
  lines.forEach((l, i) => r.text(l, cx, scr.y + 62 + i * (f.lineHeight + 2), C.INK, { align: 'center', font: f }));
  r.text('Tocá para volver', cx, scr.y + scr.h - 30, C.BLUE, { align: 'center', font: f });
}
