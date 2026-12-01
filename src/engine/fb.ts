// Framebuffer indexado + Renderer.
// Todo se dibuja como indices de paleta en un Uint8Array: no existe blending,
// antialiasing ni subpixel. Las coordenadas float se redondean una sola vez.
import { BitmapFont, HUD_FONT } from './font';

export interface Sprite {
  id: string;
  w: number;
  h: number;
  frames: number;
  ax: number; // ancla x
  ay: number; // ancla y
  bank: number;
  data: Uint8Array; // frames*w*h indices 0..15 (0 = transparente)
}

export interface SprOpts {
  frame?: number;
  flipX?: boolean;
  flipY?: boolean;
  bank?: number; // swap de paleta (variante)
}

export interface TextOpts {
  align?: 'left' | 'center' | 'right';
  outline?: number; // indice global del contorno de 1 px (8 vecinos)
  shadow?: number; // indice global de sombra (1 px abajo-derecha)
  font?: BitmapFont;
}

const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

export class Framebuffer {
  w = 0;
  h = 0;
  pix = new Uint8Array(0);
  resize(w: number, h: number): void {
    if (w === this.w && h === this.h) return;
    this.w = w;
    this.h = h;
    this.pix = new Uint8Array(w * h);
  }
}

export class Renderer {
  // origen y recorte en coordenadas del framebuffer
  ox = 0;
  oy = 0;
  private cx0 = 0;
  private cy0 = 0;
  private cx1 = 0;
  private cy1 = 0;

  constructor(readonly fb: Framebuffer) {
    this.resetView();
  }

  /** Vista completa del framebuffer. */
  resetView(): void {
    this.ox = 0;
    this.oy = 0;
    this.cx0 = 0;
    this.cy0 = 0;
    this.cx1 = this.fb.w;
    this.cy1 = this.fb.h;
  }

  /** Mueve el origen a (x,y) del framebuffer y recorta a w*h desde ahi. */
  setView(x: number, y: number, w: number, h: number): void {
    this.ox = Math.round(x);
    this.oy = Math.round(y);
    this.cx0 = Math.max(0, this.ox);
    this.cy0 = Math.max(0, this.oy);
    this.cx1 = Math.min(this.fb.w, this.ox + Math.round(w));
    this.cy1 = Math.min(this.fb.h, this.oy + Math.round(h));
  }

  get viewW(): number {
    return this.cx1 - this.ox;
  }
  get viewH(): number {
    return this.cy1 - this.oy;
  }

  clear(c: number): void {
    this.rect(0, 0, this.cx1 - this.ox, this.cy1 - this.oy, c);
  }

  pset(x: number, y: number, c: number): void {
    const X = Math.round(x) + this.ox, Y = Math.round(y) + this.oy;
    if (X < this.cx0 || Y < this.cy0 || X >= this.cx1 || Y >= this.cy1) return;
    this.fb.pix[Y * this.fb.w + X] = c;
  }

  rect(x: number, y: number, w: number, h: number, c: number): void {
    const X0 = Math.max(this.cx0, Math.round(x) + this.ox);
    const Y0 = Math.max(this.cy0, Math.round(y) + this.oy);
    const X1 = Math.min(this.cx1, Math.round(x) + this.ox + Math.round(w));
    const Y1 = Math.min(this.cy1, Math.round(y) + this.oy + Math.round(h));
    if (X1 <= X0 || Y1 <= Y0) return;
    const { pix, w: fw } = this.fb;
    for (let yy = Y0; yy < Y1; yy++) pix.fill(c, yy * fw + X0, yy * fw + X1);
  }

  /** Rectangulo hueco de 1 px. */
  frame(x: number, y: number, w: number, h: number, c: number): void {
    const X = Math.round(x), Y = Math.round(y), W = Math.round(w), H = Math.round(h);
    this.rect(X, Y, W, 1, c);
    this.rect(X, Y + H - 1, W, 1, c);
    this.rect(X, Y + 1, 1, H - 2, c);
    this.rect(X + W - 1, Y + 1, 1, H - 2, c);
  }

  /** Linea Bresenham de 1 px. */
  line(x0: number, y0: number, x1: number, y1: number, c: number): void {
    let X0 = Math.round(x0), Y0 = Math.round(y0);
    const X1 = Math.round(x1), Y1 = Math.round(y1);
    const dx = Math.abs(X1 - X0), dy = -Math.abs(Y1 - Y0);
    const sx = X0 < X1 ? 1 : -1, sy = Y0 < Y1 ? 1 : -1;
    let err = dx + dy;
    for (;;) {
      this.pset(X0, Y0, c);
      if (X0 === X1 && Y0 === Y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; X0 += sx; }
      if (e2 <= dx) { err += dx; Y0 += sy; }
    }
  }

  /**
   * Elipse rellena dentro de la caja (x,y,w,h), con contorno opcional de 1 px
   * (pixeles del borde segun vecindad 4). Simetrica para tamanos pares e impares.
   */
  ellipse(x: number, y: number, w: number, h: number, fill: number, outline?: number): void {
    const X = Math.round(x), Y = Math.round(y), W = Math.round(w), H = Math.round(h);
    if (W <= 0 || H <= 0) return;
    const spans = ellipseSpans(W, H);
    const inside = (i: number, j: number) => j >= 0 && j < H && i >= spans[j * 2] && i < spans[j * 2 + 1];
    for (let j = 0; j < H; j++) {
      for (let i = spans[j * 2]; i < spans[j * 2 + 1]; i++) {
        let c = fill;
        if (outline !== undefined && (!inside(i - 1, j) || !inside(i + 1, j) || !inside(i, j - 1) || !inside(i, j + 1))) c = outline;
        this.pset(X + i, Y + j, c);
      }
    }
  }

  /** Relleno con dither ordenado Bayer 4x4. level 0..16. Patron anclado al origen (px,py). */
  dither(x: number, y: number, w: number, h: number, c: number, level: number, px = 0, py = 0): void {
    const X = Math.round(x), Y = Math.round(y), W = Math.round(w), H = Math.round(h);
    const L = Math.max(0, Math.min(16, Math.round(level)));
    if (L === 0) return;
    for (let j = 0; j < H; j++)
      for (let i = 0; i < W; i++) {
        const m = BAYER4[(((Y + j - py) & 3) << 2) | ((X + i - px) & 3)];
        if (L > m) this.pset(X + i, Y + j, c);
      }
  }

  /** Dibuja un sprite indexado. El ancla del sprite queda en (x,y). */
  spr(s: Sprite, x: number, y: number, o: SprOpts = {}): void {
    const frame = ((o.frame ?? 0) % s.frames + s.frames) % s.frames;
    const base = (o.bank ?? s.bank) * 16;
    const X0 = Math.round(x) - (o.flipX ? s.w - 1 - s.ax : s.ax) + this.ox;
    const Y0 = Math.round(y) - (o.flipY ? s.h - 1 - s.ay : s.ay) + this.oy;
    const off = frame * s.w * s.h;
    const { pix, w: fw } = this.fb;
    for (let j = 0; j < s.h; j++) {
      const Y = Y0 + j;
      if (Y < this.cy0 || Y >= this.cy1) continue;
      const sj = o.flipY ? s.h - 1 - j : j;
      for (let i = 0; i < s.w; i++) {
        const X = X0 + i;
        if (X < this.cx0 || X >= this.cx1) continue;
        const v = s.data[off + sj * s.w + (o.flipX ? s.w - 1 - i : i)];
        if (v !== 0) pix[Y * fw + X] = base + v;
      }
    }
  }

  measure(str: string, font: BitmapFont = HUD_FONT): number {
    const s = font.upper ? str.toUpperCase() : str;
    let w = 0;
    for (const ch of s) {
      const g = font.glyph(ch);
      w += (ch === ' ' || !g ? font.spaceWidth : g.w) + font.spacing;
    }
    return Math.max(0, w - font.spacing);
  }

  /** Texto bitmap. y = borde superior del cuerpo de las letras. Devuelve el ancho. */
  text(str: string, x: number, y: number, c: number, o: TextOpts = {}): number {
    const font = o.font ?? HUD_FONT;
    const s = font.upper ? str.toUpperCase() : str;
    const w = this.measure(s, font);
    let X = Math.round(x);
    if (o.align === 'center') X -= Math.floor(w / 2);
    else if (o.align === 'right') X -= w;
    const Y = Math.round(y);
    const pass = (dx: number, dy: number, col: number) => {
      let cx = X + dx;
      for (const ch of s) {
        const g = font.glyph(ch);
        if (ch === ' ' || !g) { cx += font.spaceWidth + font.spacing; continue; }
        this.bits(g.bits, g.w, g.h, cx, Y + dy, col);
        const acc = font.accent(ch);
        if (acc) this.bits(acc.mark.bits, acc.mark.w, acc.mark.h, cx + Math.floor((g.w - acc.mark.w) / 2), Y + dy - acc.mark.h - 1, col);
        cx += g.w + font.spacing;
      }
    };
    if (o.outline !== undefined) {
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (dx || dy) pass(dx, dy, o.outline);
    }
    if (o.shadow !== undefined) pass(1, 1, o.shadow);
    pass(0, 0, c);
    return w;
  }

  private bits(bits: Uint8Array, w: number, h: number, x: number, y: number, c: number): void {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (bits[j * w + i]) this.pset(x + i, y + j, c);
  }
}

/** Spans [x0,x1) por fila de una elipse inscripta en w*h, calculados sobre centros de pixel. */
export function ellipseSpans(w: number, h: number): Int16Array {
  const out = new Int16Array(h * 2);
  const rx = w / 2, ry = h / 2;
  for (let j = 0; j < h; j++) {
    const yy = (j + 0.5 - ry) / ry;
    const half = rx * Math.sqrt(Math.max(0, 1 - yy * yy));
    const x0 = Math.round(rx - half);
    out[j * 2] = x0;
    out[j * 2 + 1] = w - x0;
  }
  return out;
}
