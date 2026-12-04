// Kit de interfaz reutilizable: fondo a cuadros, marco del escenario, botones,
// cartel de consigna, barra superior. Todo usa recursos del manifiesto (que la
// diseñadora reemplaza) + la fuente de titulares; la animacion es por codigo.
import { gfx } from '../assets/gfx';
import { display } from '../assets/fonts';
import { Framebuffer, Renderer, ellipseSpans, type Drawable } from '../engine/fb';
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
/** Reloj comun del damero: el shell lo actualiza en cada cuadro. */
export const uiClock = { t: 0 };

/**
 * Damero de marca. Anclado al framebuffer y con un solo reloj: el borde (fuera de la
 * pantalla 9:16), los fondos y el piso son la misma trama continua, sin costuras.
 */
export function checkerBg(r: Renderer, x: number, y: number, w: number, h: number): void {
  const g = gfx.get('backgrounds/damero');
  const o = Math.floor(uiClock.t / 70);
  r.imgRect(g, 0, 0, 0, g.frameW, g.frameH, x, y, w, h, o + x, o + y);
}

/** Sombra suave (tinta translucida) para personajes apoyados en el piso. */
export function softShadow(r: Renderer, cx: number, cy: number, w: number, h: number, alpha = 90): void {
  const W = Math.round(w), H = Math.max(1, Math.round(h));
  const sp = ellipseSpans(W, H), X = Math.round(cx - W / 2), Y = Math.round(cy - H / 2);
  const c = ((r.color(C.INK) & 0xffffff) | (alpha << 24)) >>> 0;
  for (let j = 0; j < H; j++) r.rectRGBA(X + sp[j * 2], Y + j, sp[j * 2 + 1] - sp[j * 2], 1, c);
}

/** Marco blanco redondeado alrededor del escenario (por fuera, 5 px). */
export function stageFrame(r: Renderer, s: Rect): void {
  const g = gfx.get('ui/marco-escenario');
  r.nine(g, 0, g.spec.nineSlice ?? [5, 5, 5, 5], s.x - 5, s.y - 5, s.w + 10, s.h + 10, false);
}

export type ButtonState = 'normal' | 'presionado' | 'apagado';

/** `padL`: lugar a la izquierda para un icono (el texto se centra en el resto). */
export function button(r: Renderer, b: Rect, label: string, state: ButtonState, primary = false, padL = 0): void {
  const g = gfx.get(primary ? 'ui/boton-principal' : 'ui/boton');
  const f = state === 'normal' ? 0 : state === 'presionado' ? 1 : 2;
  const nine = g.spec.nineSlice ?? [6, 6, 8, 6];
  // presionado: baja 2 px y se "come" el labio (el cuadro ya viene mas oscuro)
  const down = state === 'presionado' ? 2 : 0;
  r.nine(g, f, nine, b.x, b.y + down, b.w, b.h - down);
  const font = display.at(16);
  const ty = b.y + Math.floor((b.h - nine[2] + 2 - font.bodyHeight) / 2) + down;
  const maxW = b.w - (padL ? 6 : 10) - padL, lx = b.x + padL + (b.w - padL) / 2;
  if (primary && state !== 'apagado') r.text(label, lx, ty, C.WHITE, { align: 'center', font, outline: C.INK, maxW });
  else r.text(label, lx, ty, state === 'apagado' ? C.SLATE : C.INK, { align: 'center', font, maxW });
}

/** Rectangulo de un boton que contiene el punto. */
export const inRect = (b: Rect, x: number, y: number) => x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h;

/** Dibuja `paint` en un lienzo propio y lo devuelve como imagen (para escalar texto + placa sin re-rasterizar). */
export function bake(w: number, h: number, ax: number, ay: number, paint: (r: Renderer) => void): Drawable {
  const fb = new Framebuffer();
  fb.resize(w, h);
  const r = new Renderer(fb);
  r.setView(0, 0, w, h);
  paint(r);
  return { img: { w, h, px: fb.pix }, frameW: w, frameH: h, frames: 1, ax, ay, alpha: 'binary' };
}

/** Copia una region del framebuffer como imagen (capturas para transiciones). */
export function capture(r: Renderer, x: number, y: number, w: number, h: number): Drawable {
  const px = new Uint32Array(w * h), src = r.fb.pix, fw = r.fb.w;
  for (let j = 0; j < h; j++) {
    const Y = y + j;
    if (Y < 0 || Y >= r.fb.h) continue;
    const x0 = Math.max(0, x), x1 = Math.min(fw, x + w);
    if (x1 > x0) px.set(src.subarray(Y * fw + x0, Y * fw + x1), j * w + (x0 - x));
  }
  return { img: { w, h, px }, frameW: w, frameH: h, frames: 1, ax: w >> 1, ay: h >> 1, alpha: 'opaque' };
}

/**
 * Iris (apertura): copia `img` (cuadro anterior, framebuffer completo) solo afuera del
 * circulo de radio `rad`, con un aro de tinta de 3 px en el borde.
 */
export function irisOut(r: Renderer, img: Drawable, cx: number, cy: number, rad: number): void {
  const { pix, w: fw, h: fh } = r.fb, src = img.img.px, iw = img.img.w;
  const ink = r.color(C.INK), rIn = rad * rad, rOut = (rad + 3) * (rad + 3);
  for (let y = 0; y < Math.min(fh, img.img.h); y++) {
    const dy = y + 0.5 - cy;
    for (let x = 0; x < Math.min(fw, iw); x++) {
      const dx = x + 0.5 - cx, d2 = dx * dx + dy * dy;
      if (d2 > rOut) pix[y * fw + x] = src[y * iw + x];
      else if (d2 > rIn) pix[y * fw + x] = ink;
    }
  }
}

/** Placa de consigna ya armada (9-slice + texto en tinta), cacheada por texto y por version del grafico. */
const cartelCache = new WeakMap<object, Map<string, Drawable>>();
function cartelImg(text: string, maxW: number): Drawable {
  const g = gfx.get('ui/cartel');
  let byText = cartelCache.get(g.img);
  if (!byText) cartelCache.set(g.img, (byText = new Map()));
  const key = `${text}|${maxW}`;
  const hit = byText.get(key);
  if (hit) return hit;
  const label = sentence(text);
  const nine = g.spec.nineSlice ?? [6, 6, 7, 6];
  // consignas grandes (20-24 px, BIBLIA); si no entra en una linea, dos lineas de 20
  let f = display.at(20), lines = [label];
  for (const px of [24, 22, 20]) {
    const ff = display.at(px);
    if (Probe.measure(label, ff) <= maxW - 18) { f = ff; break; }
    if (px === 20) {
      const words = label.split(' '), half = Math.ceil(words.length / 2);
      lines = [words.slice(0, half).join(' '), words.slice(half).join(' ')];
    }
  }
  const tw = Math.max(...lines.map((l) => Probe.measure(l, f)));
  const w = Math.max(64, tw + 20), lh = f.bodyHeight + 4;
  const h = lines.length * lh - 4 + 10 + nine[2];
  const d = bake(w, h, w >> 1, h >> 1, (r) => {
    r.nine(g, 0, nine, 0, 0, w, h);
    lines.forEach((l, i) => r.text(l, w >> 1, 6 + i * lh, C.INK, { align: 'center', font: f }));
  });
  byText.set(key, d);
  return d;
}
const Probe = new Renderer(new Framebuffer());

/**
 * Cartel de consigna: placa amarilla con el texto. Entra con sobrepaso de escala
 * (~140 ms), late al beat con un aplaste y se va de golpe (lo decide quien lo llama).
 */
export function cartel(r: Renderer, cx: number, cy: number, text: string, ageMs: number, beatMs: number, maxW = 156): void {
  const k = Math.min(1, ageMs / 140);
  // sobrepaso: 0.3 -> 1.12 -> 1.0; al beat se aplasta un toque (squash)
  let sx = k < 1 ? 0.3 + 0.82 * ease(k) + Math.sin(k * Math.PI) * 0.12 : 1, sy = sx;
  if (k >= 1 && ageMs % beatMs < 70) { sx = 1.06; sy = 0.94; }
  r.imgX(cartelImg(text, maxW), cx, cy, { sx, sy });
}

/** Zona tactil del boton de pausa (esquina superior derecha, mas grande que el dibujo). */
export function pauseRect(scr: Rect): Rect {
  return { x: scr.x + scr.w - 38, y: scr.y, w: 38, h: 36 };
}

/**
 * Cuadro de la hamburguesa de vida. `lostAgeMs` = ms desde que se perdio la vida `lives`
 * (null si no se esta perdiendo): tiembla, dos mordiscones y queda el plato.
 */
export function lifeFrame(i: number, lives: number, lostAgeMs: number | null): { frame: number; dx: number } {
  if (i < lives) return { frame: 0, dx: 0 };
  if (lostAgeMs === null || i !== lives) return { frame: 3, dx: 0 };
  if (lostAgeMs < 120) return { frame: 0, dx: Math.floor(lostAgeMs / 40) % 2 ? 1 : -1 };
  if (lostAgeMs < 260) return { frame: 1, dx: 0 };
  if (lostAgeMs < 420) return { frame: 2, dx: 0 };
  return { frame: 3, dx: 0 };
}

/** Las 3 vidas (hamburguesas) a partir de x, base en y. */
export function drawLives(r: Renderer, x: number, y: number, lives: number, lostAgeMs: number | null = null, gap = 17): void {
  const g = gfx.get('ui/vida');
  for (let i = 0; i < 3; i++) {
    const { frame, dx } = lifeFrame(i, lives, lostAgeMs);
    r.img(g, x + i * gap + dx, y, { frame });
  }
}

/** Barra superior del juego: vidas (hamburguesas), numero de pedido y boton de pausa. */
export function topBar(r: Renderer, scr: Rect, lives: number, order: number, lostAgeMs: number | null, pauseOn = true): void {
  drawLives(r, scr.x + 13, scr.y + 22, lives, lostAgeMs);
  r.text(`Pedido ${order}`, scr.x + 104, scr.y + 8, C.WHITE, { align: 'center', font: display.at(16), outline: C.INK, maxW: 90 });
  if (pauseOn) r.img(gfx.get('ui/pausa'), scr.x + scr.w - 16, scr.y + 14);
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
