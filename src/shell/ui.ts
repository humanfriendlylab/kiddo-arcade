// Kit de interfaz reutilizable: fondo a cuadros, marco del escenario, botones,
// cartel de consigna, barra superior. Todo usa recursos del manifiesto (que la
// diseñadora reemplaza) + la fuente de titulares; la animacion es por codigo.
import { gfx } from '../assets/gfx';
import { display } from '../assets/fonts';
import type { Renderer } from '../engine/fb';
import { C } from '../engine/palette';
import type { Rect } from './layout';

const ease = (k: number) => 1 - (1 - k) ** 3;

/** "DALA VUELTA!" -> "Dala vuelta!" (los carteles se leen mejor en minusculas). */
export function sentence(s: string): string {
  const low = s.toLocaleLowerCase('es');
  const i = low.search(/\p{L}/u);
  return i < 0 ? low : low.slice(0, i) + low[i].toLocaleUpperCase('es') + low.slice(i + 1);
}

/** Fondo a cuadros de marca que se desplaza en diagonal (como el marco de WarioWare). */
export function checkerBg(r: Renderer, x: number, y: number, w: number, h: number, t: number): void {
  const g = gfx.get('backgrounds/damero');
  const o = Math.floor(t / 70);
  r.imgRect(g, 0, 0, 0, g.frameW, g.frameH, x, y, w, h, o - x, o - y);
}

/** Marco blanco redondeado alrededor del escenario (por fuera, 5 px). */
export function stageFrame(r: Renderer, s: Rect): void {
  const g = gfx.get('ui/marco-escenario');
  r.nine(g, 0, g.spec.nineSlice ?? [5, 5, 5, 5], s.x - 5, s.y - 5, s.w + 10, s.h + 10, false);
}

export type ButtonState = 'normal' | 'presionado' | 'apagado';

export function button(r: Renderer, b: Rect, label: string, state: ButtonState, primary = false): void {
  const g = gfx.get(primary ? 'ui/boton-principal' : 'ui/boton');
  const f = state === 'normal' ? 0 : state === 'presionado' ? 1 : 2;
  r.nine(g, f, g.spec.nineSlice ?? [7, 7, 9, 7], b.x, b.y, b.w, b.h);
  const font = display.at(16);
  const down = state === 'presionado' ? 2 : 0;
  const ty = b.y + Math.floor((b.h - 3 - font.bodyHeight) / 2) + down;
  if (primary) r.text(label, b.x + b.w / 2, ty, C.WHITE, { align: 'center', font, outline: C.INK });
  else r.text(label, b.x + b.w / 2, ty, C.INK, { align: 'center', font });
}

/**
 * Cartel de consigna: estallido + texto grande. Entra con sobrepaso de escala
 * (~120 ms), late al beat y se va de golpe (lo decide quien lo llama).
 */
export function cartel(r: Renderer, cx: number, cy: number, text: string, ageMs: number, beatMs: number, maxW = 156): void {
  const k = Math.min(1, ageMs / 140);
  // sobrepaso: 0.3 -> 1.12 -> 1.0
  let s = k < 1 ? 0.3 + 0.82 * ease(k) + Math.sin(k * Math.PI) * 0.12 : 1;
  if (k >= 1) s += (ageMs % beatMs) < 70 ? 0.06 : 0; // late al beat
  const g = gfx.get('ui/cartel');
  r.imgX(g, cx, cy, { sx: s, sy: s });
  const label = sentence(text);
  for (const px of [24, 22, 20, 18, 16]) {
    const size = Math.max(16, Math.round(px * Math.min(1, s)));
    const f = display.at(size);
    if (r.measure(label, f) <= maxW || px === 16) {
      if (r.measure(label, f) <= maxW) {
        r.text(label, cx, cy - Math.floor(f.bodyHeight / 2), C.WHITE, { align: 'center', font: f, outline: C.INK });
      } else {
        // dos lineas
        const words = label.split(' ');
        const half = Math.ceil(words.length / 2);
        r.text(words.slice(0, half).join(' '), cx, cy - f.lineHeight + 2, C.WHITE, { align: 'center', font: f, outline: C.INK });
        r.text(words.slice(half).join(' '), cx, cy + 2, C.WHITE, { align: 'center', font: f, outline: C.INK });
      }
      break;
    }
  }
}

/** Barra superior del juego: sello chico, vidas y numero de pedido. */
export function topBar(r: Renderer, scr: Rect, lives: number, order: number, blinkLost: boolean, t: number): void {
  r.img(gfx.get('brand/kiddo-sello-mini'), scr.x + 20, scr.y + 19);
  const h = gfx.get('ui/corazon');
  for (let i = 0; i < 3; i++) {
    const lost = i >= lives;
    if (lost && blinkLost && i === lives && Math.floor(t / 120) % 2) continue;
    r.img(h, scr.x + 46 + i * 10, scr.y + 19, { frame: lost ? 1 : 0 });
  }
  r.text(`PEDIDO ${String(order).padStart(2, '0')}`, scr.x + scr.w - 8, scr.y + 16, C.INK, { align: 'right', outline: C.CREAM });
}

/** Rayos de sol (efecto por codigo, como las piezas graficas de Kiddo). Mapa de angulos cacheado. */
let rayCache: { key: string; ang: Float32Array } | null = null;
export function sunburst(r: Renderer, scr: Rect, cx: number, cy: number, t: number, a: number, b: number): void {
  const key = `${scr.w}x${scr.h}@${cx - scr.x},${cy - scr.y}`;
  if (rayCache?.key !== key) {
    const ang = new Float32Array(scr.w * scr.h);
    for (let y = 0; y < scr.h; y++)
      for (let x = 0; x < scr.w; x++) ang[y * scr.w + x] = (Math.atan2(y + scr.y + 0.5 - cy, x + scr.x + 0.5 - cx) / (Math.PI * 2)) * 14;
    rayCache = { key, ang };
  }
  const ca = r.color(a), cb = r.color(b), rot = (t / 9000) * 14;
  const { pix, w: fw, h: fh } = r.fb;
  const ang = rayCache.ang;
  for (let y = 0; y < scr.h; y++) {
    const Y = scr.y + y;
    if (Y < 0 || Y >= fh) continue;
    let k = Y * fw + scr.x, j = y * scr.w;
    for (let x = 0; x < scr.w; x++, k++, j++) {
      const v = ang[j] + rot;
      pix[k] = v - Math.floor(v) < 0.5 ? cb : ca;
    }
  }
}

/** Circulo como poligono (para mascaras de iris). */
export function circlePoly(cx: number, cy: number, rad: number, n = 40): number[] {
  const p: number[] = [];
  for (let i = 0; i < n; i++) p.push(cx + Math.cos((i / n) * Math.PI * 2) * rad, cy + Math.sin((i / n) * Math.PI * 2) * rad);
  return p;
}
