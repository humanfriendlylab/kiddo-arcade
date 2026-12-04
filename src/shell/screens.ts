// Pantallas del shell: encendido, apertura Kiddtendo, carga, titulo, menu y
// "como se juega". Graficos desde el manifiesto (reemplazables) + fuente de
// titulares; animaciones y efectos por codigo.
import type { Renderer } from '../engine/fb';
import { C, packABGR } from '../engine/palette';
import { gfx } from '../assets/gfx';
import { display } from '../assets/fonts';
import type { Rect } from './layout';
import { button, checkerBg, softShadow, sunburst, type ButtonState } from './ui';

/** Cuadros de Kiddito grande por nombre (characters/kiddito). */
export const Q = { quieto1: 0, quieto2: 1, parpadeo: 2, festeja1: 3, festeja2: 4, triste1: 5, triste2: 6, senala: 7 } as const;

/**
 * Apertura (ms): encendido de pantalla, el logo cae con un degradado arcoiris
 * que se desplaza, un barrido blanco lo deja limpio de izquierda a derecha,
 * destello + campana; despues el titulo se abre en un iris desde su logo (game.ts).
 */
export const BOOT = { on: 320, slideEnd: 1000, sweepStart: 1050, sweepEnd: 2150, chime: 2150, fade: 3150 };

const ease = (k: number) => 1 - (1 - k) ** 3;
const easeInOut = (k: number) => (k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2);

export function renderPower(r: Renderer, scr: Rect, t: number, on: boolean): void {
  const cx = scr.x + scr.w / 2, cy = scr.y + scr.h / 2;
  r.rect(0, 0, r.fb.w, r.fb.h, C.INK);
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
  if (!on && Math.floor(t / 500) % 2 === 0) r.text('Tocá para encender', cx, cy + 42, C.YELLOW, { align: 'center', font: display.at(16), outline: C.INK, maxW: scr.w - 8 });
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
  const W = r.fb.w, H = r.fb.h; // de borde a borde: sin marco de damero en la apertura
  r.rect(0, 0, W, H, C.INK);
  if (t < BOOT.on) {
    // encendido tipo pantalla: una linea que se abre
    const k = t / BOOT.on;
    const h = Math.max(1, Math.round(H * ease(k) * 0.5)) * 2;
    r.rect(0, cy - h / 2, W, h, C.BLUE);
    r.rect(0, cy, W, 1, C.WHITE);
    return;
  }
  r.rect(0, 0, W, H, C.BLUE);
  const g = gfx.get('brand/kiddtendo-logo');
  const k = Math.min(1, (t - BOOT.on) / (BOOT.slideEnd - BOOT.on));
  const bounce = t > BOOT.slideEnd ? Math.max(0, Math.round(Math.sin(((t - BOOT.slideEnd) / 130) * Math.PI) * 3 * Math.max(0, 1 - (t - BOOT.slideEnd) / 260))) : 0;
  const y = Math.round(scr.y - 40 + (cy - scr.y + 40) * ease(k)) - bounce;
  // barrido: borde del blanco que avanza de izquierda a derecha
  const sk = Math.max(0, Math.min(1, (t - BOOT.sweepStart) / (BOOT.sweepEnd - BOOT.sweepStart)));
  const LW = g.frameW, band = 26;
  const front = -band + (LW + band * 2) * easeInOut(sk);
  const x0 = Math.round(cx) - g.ax, y0 = y - g.ay;
  for (let j = 0; j < g.frameH; j++)
    for (let i = 0; i < LW; i++) {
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
 * Carga real (sin espera artificial): Kiddito arma una burger, una capa por
 * tramo cargado. Si todo ya estaba cargado, el shell saltea esta pantalla.
 */
export function renderLoading(r: Renderer, scr: Rect, t: number, progress: number): void {
  const cx = scr.x + scr.w / 2, cy = scr.y + Math.floor(scr.h / 2);
  checkerBg(r, scr.x, scr.y, scr.w, scr.h);
  r.rect(scr.x + 20, cy - 70, scr.w - 40, 120, C.CREAM);
  r.frame(scr.x + 20, cy - 70, scr.w - 40, 120, C.INK);
  const burger = gfx.get('ui/carga-burger');
  const layer = Math.min(burger.frames - 1, Math.floor(progress * (burger.frames - 1) + 0.0001));
  r.img(burger, cx + 12, cy + 18, { frame: layer });
  r.img(gfx.get('characters/kiddito-mini'), cx - 36, cy + 18, { frame: Math.floor(t / 107) % 4 });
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
/** El piso del titulo sube desde abajo en este tiempo (ms). */
const FLOOR_RISE_MS = 520;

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

/**
 * Presentacion de Human Friendly despues de la apertura (ms): destello blanco, el logo se
 * arma desde un mosaico grueso (como las consolas de 16 bits), rebota con un "ding" y
 * chispas que salen del muñequito, "presenta" se escribe letra por letra y al final el
 * mosaico vuelve a engordar antes del iris al titulo.
 */
export const HF = { flash: 140, built: 760, typeAt: 980, outAt: 2500, end: 2800 };
const MOSAIC = [14, 10, 8, 6, 4, 3, 2, 1];
const HF_FRAME_MS = 150;

export function renderPresenta(r: Renderer, scr: Rect, t: number): void {
  const cx = scr.x + scr.w / 2, cy = scr.y + Math.floor(scr.h / 2) - 14;
  const g = gfx.get('brand/human-friendly');
  r.rect(0, 0, r.fb.w, r.fb.h, C.WHITE);
  if (t < HF.flash) return; // destello blanco del corte
  // rebote al armarse: se estira 1 px y vuelve
  const since = t - HF.built;
  const pop = since >= 0 && since < 180 ? 1 + 0.08 * Math.sin((since / 180) * Math.PI) : 1;
  r.imgX(g, cx, cy, { frame: Math.floor(t / HF_FRAME_MS) % g.frames, sx: pop });
  // mosaico: se arma, queda nitido y vuelve a engordar al salir
  const kIn = (t - HF.flash) / (HF.built - HF.flash), kOut = (t - HF.outAt) / (HF.end - HF.outAt);
  const block = kIn < 1 ? MOSAIC[Math.min(MOSAIC.length - 1, Math.floor(kIn * MOSAIC.length))] : kOut > 0 ? MOSAIC[Math.max(0, MOSAIC.length - 1 - Math.floor(kOut * MOSAIC.length))] : 1;
  const bw = g.frameW + 8, bh = g.frameH + 8;
  r.mosaic(cx - bw / 2, cy - bh / 2, bw, bh, block);
  // chispas pixeladas desde el muñequito (lado izquierdo-abajo del logo)
  if (since >= 0 && since < 560) {
    const k = since / 560, fx = cx - 22, fy = cy + 8;
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + 0.3, d = 6 + ease(k) * 34;
      const x = Math.round(fx + Math.cos(a) * d), y = Math.round(fy + Math.sin(a) * d * 0.8);
      const col = i % 3 === 0 ? C.YELLOW : C.RED;
      if (k < 0.7 || i % 2) { r.rect(x - 1, y, 3, 1, col); r.rect(x, y - 1, 1, 3, col); }
    }
  }
  // "presenta" a maquina, letra por letra, con cursor de bloque
  if (t >= HF.typeAt && kOut <= 0) {
    const word = 'presenta', n = Math.min(word.length, Math.floor((t - HF.typeAt) / 55) + 1);
    const f = display.at(16), x0 = cx - r.measure(word, f) / 2;
    const shown = word.slice(0, n);
    r.text(shown, x0, cy + 40, C.INK, { font: f });
    if (Math.floor(t / 180) % 2 === 0) r.rect(Math.round(x0 + r.measure(shown, f) + 2), cy + 40, 5, f.bodyHeight, C.RED);
  }
}

/** Cartel de Human Friendly del menu: placa blanca con borde de tinta y sombra, logo animado. */
function hfSign(r: Renderer, x: number, y: number, t: number): void {
  const g = gfx.get('brand/human-friendly-mini');
  const w = g.frameW + 8, h = g.frameH + 6;
  r.rectRGBA(x + 2, y + 2, w, h, ((r.color(C.INK) & 0xffffff) | (90 << 24)) >>> 0);
  r.rect(x + 1, y, w - 2, h, C.INK);
  r.rect(x, y + 1, w, h - 2, C.INK);
  r.rect(x + 1, y + 1, w - 2, h - 2, C.WHITE);
  r.img(g, x + w / 2, y + h / 2, { frame: Math.floor(t / HF_FRAME_MS) % g.frames });
}

/** Centro del logo en titulo y menu: de ahi salen los rayos del fondo. */
export const LOGO_Y = 70;

/** Fondo de rayos que nacen del centro del logo (celestes, como el cielo de Kiddo). */
function logoRays(r: Renderer, scr: Rect, t: number): void {
  // en telefonos mas largos o anchos el cielo sigue hasta el borde (sin marco de damero)
  const all = { x: 0, y: 0, w: r.fb.w, h: r.fb.h };
  sunburst(r, all, scr.x + scr.w / 2, scr.y + LOGO_Y, t, C.SKY, C.SKY_LIGHT);
}

/** Los pies de Kiddito (y su sombra) quedan adentro del piso, debajo del borde de tinta. */
const FEET = 7;
/** Parte de abajo del logo (brand/titulo: ancla 62, ultima fila 123 + 1 px del vaiven). */
const LOGO_BOTTOM = LOGO_Y + 62;
/** Cuanto puede meterse la gorra detras de la punta de la estrella del logo. */
const LOGO_TUCK = 4;
/** Altura de Kiddito en el dibujo (de la gorra a los pies, filas 50..110 de 112). */
const Q_HEIGHT = 61;
/**
 * Cuadros donde Kiddito ya esta en el aire en el dibujo (festeja-1 tiene los pies 5 px
 * mas arriba): la sombra se achica igual que en un salto por codigo.
 */
const Q_LIFT: Partial<Record<number, number>> = { [Q.festeja1]: 5 };

/** Piso a cuadros con borde de tinta desde y hasta abajo. */
function floor(r: Renderer, fy: number): void {
  // de borde a borde del framebuffer: sigue en el margen de telefonos anchos o largos
  checkerBg(r, 0, fy, r.fb.w, r.fb.h - fy);
  r.rect(0, fy, r.fb.w, 2, C.INK);
}

/**
 * Kiddito parado en el piso: `feet` es la linea de apoyo (dentro del piso), `up` cuanto
 * salta por codigo y `s` la escala. La sombra queda siempre en el piso, justo debajo de
 * los pies, y se achica y aclara cuanto mas alto esta.
 */
function kidditoOnFloor(r: Renderer, x: number, feet: number, frame: number, s = 1, up = 0): void {
  const lift = up + (Q_LIFT[frame] ?? 0) * s;
  const w = Math.max(10, 40 * s - lift * 1.6), h = Math.min(10, 6 * s) * Math.max(0.5, 1 - lift / 60);
  softShadow(r, x, feet, w, h, Math.round(Math.max(35, 90 - lift * 2.5)));
  r.imgX(gfx.get('characters/kiddito'), x, feet - up, { frame, sx: s });
}

/** Piso y Kiddito del titulo: grande (x2) si entra entre el logo y el piso. */
function titleLayout(scr: Rect): { fy: number; feet: number; s: number } {
  const fy = scr.y + scr.h - 54;
  const feet = fy + FEET;
  const room = feet - (scr.y + LOGO_BOTTOM);
  const s = room + LOGO_TUCK >= Q_HEIGHT * 2 ? 2 : room + LOGO_TUCK >= Q_HEIGHT * 1.5 ? 1.5 : 1;
  return { fy, feet, s };
}

/** Piso del menu y lugar de Kiddito (a la izquierda, a escala 1). */
const menuFloor = (scr: Rect) => scr.y + scr.h - 30;
const MENU_Q_X = 40;

export function renderTitle(r: Renderer, scr: Rect, t: number, beatMs: number, showTap: boolean): void {
  const cx = scr.x + scr.w / 2;
  logoRays(r, scr, t);
  const bob = Math.floor(t / (beatMs / 2)) % 2;
  // el piso sube desde abajo mientras se abre la pantalla
  const rise = Math.round((1 - ease(Math.min(1, t / FLOOR_RISE_MS))) * 64);
  const { fy: fy0, s } = titleLayout(scr);
  const fy = fy0 + rise;
  floor(r, fy);
  const blink = t % 3000 > 2850;
  // Kiddito entra de un salto despues del golpe del titulo; pies y sombra sobre el piso
  const hop = t < TITLE.slam + 260 ? Math.round(Math.sin(((t - TITLE.slam) / 260) * Math.PI) * 10 * s) : 0;
  if (t >= TITLE.slam) kidditoOnFloor(r, cx, fy + FEET, hop ? Q.festeja1 : blink ? Q.parpadeo : bob ? Q.quieto2 : Q.quieto1, s, hop);
  // el logo va encima: la gorra de Kiddito grande puede quedar detras de la punta de la estrella
  drawTitle(r, cx, scr.y + LOGO_Y + (t >= TITLE.idle ? bob : 0), t);
  titleTexts(r, scr, fy, t, beatMs, showTap && t >= TITLE.idle, rise);
}

/** "Toca para jugar" y "Solo en Kiddo." dentro del piso del titulo. */
function titleTexts(r: Renderer, scr: Rect, fy: number, t: number, beatMs: number, tap: boolean, drop: number): void {
  const cx = scr.x + scr.w / 2;
  if (tap) {
    const k = 0.5 + 0.5 * Math.sin((t / beatMs) * Math.PI);
    r.text('Tocá para jugar', cx, fy + 15, k > 0.25 ? C.WHITE : C.YELLOW, { align: 'center', font: display.at(20), outline: C.INK, maxW: scr.w - 10 });
  }
  r.text('Solo en Kiddo.', cx, scr.y + scr.h - 17 + drop, C.CREAM, { align: 'center', font: display.at(16), outline: C.INK, maxW: scr.w - 10 });
}

export interface MenuItem { id: 'play' | 'ranking' | 'howto' | 'sound'; label: string }

/** Botones del menu (a la derecha; Kiddito ocupa la izquierda sobre el piso). */
export function menuRects(scr: Rect): Rect[] {
  return [0, 1, 2, 3].map((i) => ({ x: scr.x + 72, y: scr.y + 136 + i * 31, w: 102, h: 26 }));
}

/** Paso del titulo al menu (ms): Kiddito salta de su lugar grande al del menu mientras baja el piso. */
export const MENU_MORPH_MS = 640;

export function renderMenu(r: Renderer, scr: Rect, t: number, items: MenuItem[], pressed: number, fromTitle = false): void {
  const cx = scr.x + scr.w / 2;
  logoRays(r, scr, t);
  const fyM = menuFloor(scr);
  const morph = fromTitle && t < MENU_MORPH_MS;
  if (morph) {
    // Kiddito salta del centro (grande) a la izquierda (tamano del menu); el piso baja con el
    // y los textos del titulo se hunden. Despega con el cuadro de salto y cae saludando.
    const T = titleLayout(scr);
    const k = t / MENU_MORPH_MS, e = easeInOut(k);
    const fy = Math.round(T.fy + (fyM - T.fy) * e);
    floor(r, fy);
    // "Solo en Kiddo." se hunde hasta salir por abajo del framebuffer
    titleTexts(r, scr, fy, t, 60000 / 140, false, Math.round(e * (r.fb.h - (scr.y + scr.h - 17))));
    const x = cx + (scr.x + MENU_Q_X - cx) * e;
    const s = T.s + (1 - T.s) * ease(k);
    const up = Math.round(Math.sin(Math.PI * Math.min(1, k / 0.85)) * 34);
    const frame = k < 0.08 ? Q.quieto1 : k < 0.85 ? Q.festeja1 : Q.festeja2;
    kidditoOnFloor(r, x, fy + FEET, frame, s, up);
  } else {
    floor(r, fyM);
    // Kiddito a la izquierda: saluda y salta al pulso
    const beat = t / (60000 / 140);
    const hop = beat % 2 < 0.25 ? 3 : 0;
    kidditoOnFloor(r, scr.x + MENU_Q_X, fyM + FEET, Math.floor(beat) % 2 ? Q.festeja2 : Q.festeja1, 1, hop);
  }
  drawTitle(r, cx, scr.y + LOGO_Y, t, false);
  // botones: entran escalonados desde la derecha con rebote (desde el titulo, mientras Kiddito salta)
  const t0 = fromTitle ? MENU_MORPH_MS * 0.35 : 0;
  // cartel de Human Friendly abajo a la derecha, apoyado sobre el piso; sube despues de los botones
  const rects = menuRects(scr), last = rects[rects.length - 1];
  const sy = Math.max(last.y + last.h + 6, scr.y + scr.h - 46);
  const ks = Math.max(0, Math.min(1, (t - t0 - 380) / 300));
  if (ks > 0) hfSign(r, last.x + Math.round((last.w - 80) / 2), sy + Math.round((1 - easeOutBack(ks)) * 60), t);
  menuRects(scr).forEach((b, i) => {
    const k = Math.max(0, Math.min(1, (t - t0 - 80 - i * 70) / 320));
    const dx = Math.round((1 - easeOutBack(k)) * 120);
    const st: ButtonState = pressed === i ? 'presionado' : 'normal';
    const icon = items[i].id === 'ranking';
    button(r, { ...b, x: b.x + dx }, items[i].label, st, i === 0, icon ? 18 : 0);
    if (icon) r.img(gfx.get('ui/trofeo'), b.x + dx + 13, b.y + 20);
  });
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
  r.text('Pausa', cx, scr.y + 78, C.ORANGE, { align: 'center', font: display.at(24), outline: C.INK, maxW: scr.w - 48 });
  r.text('La fila te espera.', cx, scr.y + 104, C.INK, { align: 'center', font: display.at(16), maxW: scr.w - 48 });
  const [a, b] = pauseRects(scr);
  button(r, a, 'Seguir', pressed === 0 ? 'presionado' : 'normal', true);
  button(r, b, 'Menú', pressed === 1 ? 'presionado' : 'normal');
}

/** Fin de partida: Otra vuelta, Ranking y Menú. */
export function overRects(scr: Rect): Rect[] {
  return [0, 1, 2].map((i) => ({ x: scr.x + 30, y: scr.y + 146 + i * 34, w: scr.w - 60, h: 28 }));
}

export function renderOver(r: Renderer, scr: Rect, t: number, score: number, orders: number, pressed: number): void {
  const cx = scr.x + scr.w / 2;
  checkerBg(r, scr.x, scr.y, scr.w, scr.h);
  const drop = Math.round((1 - easeOutBack(Math.min(1, t / 380))) * -90);
  // el titulo en dos renglones: entero a 20 px no entra en el panel
  panel(r, scr.x + 16, scr.y + 18 + drop, scr.w - 32, 118);
  const tf = display.at(20);
  ['Se cerró', 'la cocina'].forEach((l, i) => r.text(l, cx, scr.y + 28 + i * (tf.bodyHeight + 6) + drop, C.ORANGE, { align: 'center', font: tf, outline: C.INK, maxW: scr.w - 44 }));
  r.text(`${score} ${score === 1 ? 'punto' : 'puntos'}`, cx, scr.y + 82 + drop, C.INK, { align: 'center', font: display.at(24), maxW: scr.w - 44 });
  r.text(`${orders} ${orders === 1 ? 'pedido' : 'pedidos'}`, cx, scr.y + 110 + drop, C.SLATE, { align: 'center', font: display.at(16), maxW: scr.w - 44 });
  if (t > 500) overRects(scr).forEach((b, i) => button(r, b, ['Otra vuelta', 'Ranking', 'Menú'][i], pressed === i ? 'presionado' : 'normal', i === 0));
  r.img(gfx.get('characters/kiddito'), cx, scr.y + scr.h, { frame: Math.floor(t / 428) % 2 ? Q.triste2 : Q.triste1 });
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
  r.text('Nuevo récord', cx, scr.y + 52, C.ORANGE, { align: 'center', font: display.at(20), outline: C.INK, maxW: scr.w - 36 });
  r.text(`${score} ${score === 1 ? 'punto' : 'puntos'}`, cx, scr.y + 78, C.INK, { align: 'center', font: f16, maxW: scr.w - 36 });
  r.text('Dejá tus iniciales', cx, scr.y + 96, C.SLATE, { align: 'center', font: f16, maxW: scr.w - 36 });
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
  // trofeo + titulo, centrados juntos
  const tf = display.at(24), tw = r.measure('Ranking', tf, 1);
  r.img(gfx.get('ui/trofeo'), cx - (tw + 22) / 2 + 9, scr.y + 38);
  r.text('Ranking', cx - (tw + 22) / 2 + 22, scr.y + 20, C.ORANGE, { align: 'left', font: tf, outline: C.INK });
  const f = display.at(16);
  if (!list.length) {
    ['Todavía no', 'hay récords.', 'Jugá y dejá', 'tus iniciales.'].forEach((l, i) => r.text(l, cx, scr.y + 110 + i * 20, C.INK, { align: 'center', font: f, maxW: scr.w - 28 }));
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
