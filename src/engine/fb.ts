// Framebuffer RGBA de baja resolucion + Renderer por software.
// - El codigo dibuja con indices de paleta (C.ORANGE, 16+5...) que se traducen a
//   color al escribir; los PNG de la diseñadora se dibujan con su color real.
// - Nada se suaviza: no hay antialiasing ni subpixel. Las coordenadas float se
//   redondean una sola vez. Escalar/rotar usa vecino mas cercano (como los
//   sprites afines de GBA), asi el resultado sigue sobre la grilla.
// - Alfa: 'binary' (umbral 50 %, el default para pixel art), 'soft' (mezcla real,
//   para vidrio, liquido, humo) u 'opaque'.
import { BitmapFont, HUD_FONT } from './font';
import { PALETTE } from './palette';

/** Sprite indexado heredado (grillas de texto y arte horneado por codigo). */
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

/** Imagen RGBA decodificada (ABGR little-endian, como ImageData). */
export interface Image32 {
  w: number;
  h: number;
  px: Uint32Array;
}

export type AlphaMode = 'binary' | 'soft' | 'opaque';

/** Lo que el Renderer necesita para dibujar un recurso grafico (tira horizontal de cuadros). */
export interface Drawable {
  img: Image32;
  frameW: number;
  frameH: number;
  frames: number;
  ax: number;
  ay: number;
  alpha: AlphaMode;
}

export interface SprOpts {
  frame?: number;
  flipX?: boolean;
  flipY?: boolean;
  bank?: number; // swap de paleta (variante)
}

export interface ImgOpts {
  frame?: number;
  flipX?: boolean;
  flipY?: boolean;
  /** 0..1, multiplica el alfa (cuantizado a 16 pasos). */
  opacity?: number;
}

export interface XformOpts extends ImgOpts {
  sx?: number;
  sy?: number;
  /** radianes, alrededor del ancla */
  rot?: number;
}

export interface TextOpts {
  align?: 'left' | 'center' | 'right';
  outline?: number; // indice global del contorno de 1 px (8 vecinos)
  shadow?: number; // indice global de sombra (1 px abajo-derecha)
  font?: BitmapFont;
  /** ancho maximo: si no entra, se usa la fuente mas chica que entre (`font.smaller`) */
  maxW?: number;
}

export type MaskShape =
  | { rect: [number, number, number, number] }
  | { poly: ArrayLike<number> }
  | { image: Drawable; frame?: number; x: number; y: number };

const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

export class Framebuffer {
  w = 0;
  h = 0;
  pix = new Uint32Array(0);
  resize(w: number, h: number): void {
    if (w === this.w && h === this.h) return;
    this.w = w;
    this.h = h;
    this.pix = new Uint32Array(w * h);
  }
}

/** Mezcla src sobre dst con alfa a (0..255). Devuelve opaco. */
export function blendABGR(d: number, s: number, a: number): number {
  const ia = 255 - a;
  const r = ((s & 255) * a + (d & 255) * ia + 127) / 255;
  const g = (((s >>> 8) & 255) * a + ((d >>> 8) & 255) * ia + 127) / 255;
  const b = (((s >>> 16) & 255) * a + ((d >>> 16) & 255) * ia + 127) / 255;
  return ((255 << 24) | ((b & 255) << 16) | ((g & 255) << 8) | (r & 255)) >>> 0;
}

export class Renderer {
  // origen y recorte en coordenadas del framebuffer
  ox = 0;
  oy = 0;
  private cx0 = 0;
  private cy0 = 0;
  private cx1 = 0;
  private cy1 = 0;
  private mask: Uint8Array | null = null;
  private maskStack: (Uint8Array | null)[] = [];

  constructor(readonly fb: Framebuffer, readonly lut: Uint32Array = PALETTE.base) {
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

  /**
   * Mosaico de consola (efecto de SNES): cada bloque de `b` px toma el color de su centro.
   * Solo dentro del rectangulo (coordenadas de la vista) y del recorte actual.
   */
  mosaic(x: number, y: number, w: number, h: number, b: number): void {
    b = Math.floor(b);
    if (b <= 1) return;
    const { pix, w: fw } = this.fb;
    const X0 = Math.max(this.cx0, Math.round(x) + this.ox), Y0 = Math.max(this.cy0, Math.round(y) + this.oy);
    const X1 = Math.min(this.cx1, Math.round(x + w) + this.ox), Y1 = Math.min(this.cy1, Math.round(y + h) + this.oy);
    for (let by = Y0; by < Y1; by += b)
      for (let bx = X0; bx < X1; bx += b) {
        const sx = Math.min(X1 - 1, bx + (b >> 1)), sy = Math.min(Y1 - 1, by + (b >> 1));
        const v = pix[sy * fw + sx];
        for (let j = by; j < Math.min(Y1, by + b); j++) pix.fill(v, j * fw + bx, j * fw + Math.min(X1, bx + b));
      }
  }

  get viewW(): number {
    return this.cx1 - this.ox;
  }
  get viewH(): number {
    return this.cy1 - this.oy;
  }

  /** Color RGBA de un indice de paleta. */
  color(c: number): number {
    return this.lut[c];
  }

  clear(c: number): void {
    this.rect(0, 0, this.cx1 - this.ox, this.cy1 - this.oy, c);
  }

  pset(x: number, y: number, c: number): void {
    this.psetRGBA(x, y, this.lut[c]);
  }

  /** Pixel con color RGBA directo (ABGR). Si el alfa < 255 se mezcla. */
  psetRGBA(x: number, y: number, abgr: number): void {
    const X = Math.round(x) + this.ox, Y = Math.round(y) + this.oy;
    if (X < this.cx0 || Y < this.cy0 || X >= this.cx1 || Y >= this.cy1) return;
    const i = Y * this.fb.w + X;
    if (this.mask && !this.mask[i]) return;
    const a = abgr >>> 24;
    this.fb.pix[i] = a === 255 ? abgr : a === 0 ? this.fb.pix[i] : blendABGR(this.fb.pix[i], abgr, a);
  }

  rect(x: number, y: number, w: number, h: number, c: number): void {
    this.rectRGBA(x, y, w, h, this.lut[c]);
  }

  rectRGBA(x: number, y: number, w: number, h: number, abgr: number): void {
    const X0 = Math.max(this.cx0, Math.round(x) + this.ox);
    const Y0 = Math.max(this.cy0, Math.round(y) + this.oy);
    const X1 = Math.min(this.cx1, Math.round(x) + this.ox + Math.round(w));
    const Y1 = Math.min(this.cy1, Math.round(y) + this.oy + Math.round(h));
    if (X1 <= X0 || Y1 <= Y0) return;
    const { pix, w: fw } = this.fb;
    const a = abgr >>> 24;
    const m = this.mask;
    if (a === 255 && !m) {
      for (let yy = Y0; yy < Y1; yy++) pix.fill(abgr, yy * fw + X0, yy * fw + X1);
      return;
    }
    for (let yy = Y0; yy < Y1; yy++)
      for (let xx = X0; xx < X1; xx++) {
        const i = yy * fw + xx;
        if (m && !m[i]) continue;
        pix[i] = a === 255 ? abgr : blendABGR(pix[i], abgr, a);
      }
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
    const sp = ellipseSpans(W, H);
    if (outline === undefined) {
      for (let j = 0; j < H; j++) this.rect(X + sp[j * 2], Y + j, sp[j * 2 + 1] - sp[j * 2], 1, fill);
      return;
    }
    // contorno: elipse llena en color de contorno + interior = interseccion con filas vecinas, 1 px adentro
    for (let j = 0; j < H; j++) this.rect(X + sp[j * 2], Y + j, sp[j * 2 + 1] - sp[j * 2], 1, outline);
    for (let j = 1; j < H - 1; j++) {
      const a = Math.max(sp[j * 2] + 1, sp[(j - 1) * 2], sp[(j + 1) * 2]);
      const b = Math.min(sp[j * 2 + 1] - 1, sp[(j - 1) * 2 + 1], sp[(j + 1) * 2 + 1]);
      if (b > a) this.rect(X + a, Y + j, b - a, 1, fill);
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

  /** Poligono relleno (regla par-impar, muestreo en el centro del pixel). pts = [x0,y0,x1,y1,...]. */
  fillPoly(pts: ArrayLike<number>, c: number): void {
    this.polySpans(pts, (y, x0, x1) => this.rect(x0, y, x1 - x0, 1, c));
  }

  private polySpans(pts: ArrayLike<number>, span: (y: number, x0: number, x1: number) => void): void {
    const n = pts.length >> 1;
    if (n < 3) return;
    let minY = Infinity, maxY = -Infinity;
    for (let k = 0; k < n; k++) { minY = Math.min(minY, pts[k * 2 + 1]); maxY = Math.max(maxY, pts[k * 2 + 1]); }
    const xs: number[] = [];
    for (let y = Math.ceil(minY - 0.5); y <= Math.floor(maxY - 0.5); y++) {
      const cy = y + 0.5;
      xs.length = 0;
      for (let k = 0; k < n; k++) {
        const ax = pts[k * 2], ay = pts[k * 2 + 1];
        const bx = pts[((k + 1) % n) * 2], by = pts[((k + 1) % n) * 2 + 1];
        if ((ay <= cy && by > cy) || (by <= cy && ay > cy)) xs.push(ax + ((cy - ay) / (by - ay)) * (bx - ax));
      }
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        const x0 = Math.ceil(xs[k] - 0.5), x1 = Math.ceil(xs[k + 1] - 0.5);
        if (x1 > x0) span(y, x0, x1);
      }
    }
  }

  /**
   * Restringe todo el dibujo siguiente a una forma (se combina con la mascara
   * actual). Usar siempre con popMask(). Sirve para liquido dentro de un vaso,
   * solapas de papel, iris de transicion, etc.
   */
  pushMask(shape: MaskShape): void {
    const { w, h } = this.fb;
    const m = new Uint8Array(w * h);
    const set = (X: number, Y: number) => {
      if (X >= 0 && Y >= 0 && X < w && Y < h) m[Y * w + X] = 1;
    };
    if ('rect' in shape) {
      const [x, y, rw, rh] = shape.rect;
      for (let j = 0; j < Math.round(rh); j++) for (let i = 0; i < Math.round(rw); i++) set(Math.round(x) + i + this.ox, Math.round(y) + j + this.oy);
    } else if ('poly' in shape) {
      this.polySpans(shape.poly, (y, x0, x1) => { for (let x = x0; x < x1; x++) set(x + this.ox, y + this.oy); });
    } else {
      const d = shape.image;
      const f = clampFrame(shape.frame ?? 0, d.frames);
      const X0 = Math.round(shape.x) - d.ax + this.ox, Y0 = Math.round(shape.y) - d.ay + this.oy;
      for (let j = 0; j < d.frameH; j++)
        for (let i = 0; i < d.frameW; i++)
          if (d.img.px[j * d.img.w + f * d.frameW + i] >>> 24 >= 128) set(X0 + i, Y0 + j);
    }
    if (this.mask) for (let i = 0; i < m.length; i++) m[i] &= this.mask[i];
    this.maskStack.push(this.mask);
    this.mask = m;
  }

  popMask(): void {
    this.mask = this.maskStack.pop() ?? null;
  }

  /** Dibuja un recurso grafico con su ancla en (x,y). Camino rapido sin escala. */
  img(d: Drawable, x: number, y: number, o: ImgOpts = {}): void {
    const f = clampFrame(o.frame ?? 0, d.frames);
    const X0 = Math.round(x) - (o.flipX ? d.frameW - 1 - d.ax : d.ax) + this.ox;
    const Y0 = Math.round(y) - (o.flipY ? d.frameH - 1 - d.ay : d.ay) + this.oy;
    const op = o.opacity === undefined ? 16 : Math.max(0, Math.min(16, Math.round(o.opacity * 16)));
    if (op === 0) return;
    const { pix, w: fw } = this.fb;
    const src = d.img.px, sw = d.img.w;
    const m = this.mask;
    for (let j = 0; j < d.frameH; j++) {
      const Y = Y0 + j;
      if (Y < this.cy0 || Y >= this.cy1) continue;
      const sj = o.flipY ? d.frameH - 1 - j : j;
      const row = sj * sw + f * d.frameW;
      for (let i = 0; i < d.frameW; i++) {
        const X = X0 + i;
        if (X < this.cx0 || X >= this.cx1) continue;
        const v = src[row + (o.flipX ? d.frameW - 1 - i : i)];
        const k = Y * fw + X;
        if (m && !m[k]) continue;
        writePx(pix, k, v, d.alpha, op);
      }
    }
  }

  /**
   * Dibuja escalado y/o rotado alrededor del ancla, con vecino mas cercano.
   * Para profundidad (pseudo-3D): escala = f/(f+z). La escala se redondea a 1/16
   * para evitar parpadeo al achicarse.
   */
  imgX(d: Drawable, x: number, y: number, o: XformOpts = {}): void {
    const q = (v: number) => Math.max(1 / 16, Math.round(v * 16) / 16);
    const sx = q(o.sx ?? 1), sy = q(o.sy ?? o.sx ?? 1), rot = o.rot ?? 0;
    if (sx === 1 && sy === 1 && rot === 0) return this.img(d, x, y, o);
    const f = clampFrame(o.frame ?? 0, d.frames);
    const op = o.opacity === undefined ? 16 : Math.max(0, Math.min(16, Math.round(o.opacity * 16)));
    if (op === 0) return;
    const cos = Math.cos(rot), sin = Math.sin(rot);
    const cxw = Math.round(x) + this.ox, cyw = Math.round(y) + this.oy;
    // caja de destino
    const corners = [[-d.ax, -d.ay], [d.frameW - d.ax, -d.ay], [-d.ax, d.frameH - d.ay], [d.frameW - d.ax, d.frameH - d.ay]];
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const [u, v] of corners) {
      const px = u * sx * cos - v * sy * sin, py = u * sx * sin + v * sy * cos;
      minX = Math.min(minX, px); maxX = Math.max(maxX, px); minY = Math.min(minY, py); maxY = Math.max(maxY, py);
    }
    const X0 = Math.max(this.cx0, Math.floor(cxw + minX)), X1 = Math.min(this.cx1, Math.ceil(cxw + maxX));
    const Y0 = Math.max(this.cy0, Math.floor(cyw + minY)), Y1 = Math.min(this.cy1, Math.ceil(cyw + maxY));
    const { pix, w: fw } = this.fb;
    const src = d.img.px, sw = d.img.w;
    const m = this.mask;
    for (let Y = Y0; Y < Y1; Y++)
      for (let X = X0; X < X1; X++) {
        const dx = X + 0.5 - cxw, dy = Y + 0.5 - cyw;
        let u = (dx * cos + dy * sin) / sx + d.ax, v = (-dx * sin + dy * cos) / sy + d.ay;
        if (u < 0 || v < 0 || u >= d.frameW || v >= d.frameH) continue;
        u = Math.floor(u); v = Math.floor(v);
        if (o.flipX) u = d.frameW - 1 - u;
        if (o.flipY) v = d.frameH - 1 - v;
        const k = Y * fw + X;
        if (m && !m[k]) continue;
        writePx(pix, k, src[v * sw + f * d.frameW + u], d.alpha, op);
      }
  }

  /**
   * Copia un sub-rectangulo (sx,sy,sw,sh) de un cuadro a (dx,dy) sin ancla, repitiendo
   * (tiling) si el destino es mas grande. Base de 9-slice y fondos en mosaico.
   */
  imgRect(d: Drawable, frame: number, sx: number, sy: number, sw: number, sh: number, dx: number, dy: number, dw = sw, dh = sh, offX = 0, offY = 0): void {
    if (sw <= 0 || sh <= 0 || dw <= 0 || dh <= 0) return;
    const f = clampFrame(frame, d.frames);
    const X0 = Math.round(dx) + this.ox, Y0 = Math.round(dy) + this.oy;
    const { pix, w: fw } = this.fb;
    const src = d.img.px, sw0 = d.img.w;
    const m = this.mask;
    for (let j = 0; j < Math.round(dh); j++) {
      const Y = Y0 + j;
      if (Y < this.cy0 || Y >= this.cy1) continue;
      const v = sy + ((((j + offY) % sh) + sh) % sh);
      for (let i = 0; i < Math.round(dw); i++) {
        const X = X0 + i;
        if (X < this.cx0 || X >= this.cx1) continue;
        const k = Y * fw + X;
        if (m && !m[k]) continue;
        const u = sx + ((((i + offX) % sw) + sw) % sw);
        writePx(pix, k, src[v * sw0 + f * d.frameW + u], d.alpha, 16);
      }
    }
  }

  /** 9-slice: esquinas fijas, bordes y centro repetidos. b = [arriba, derecha, abajo, izquierda]. */
  nine(d: Drawable, frame: number, b: [number, number, number, number], x: number, y: number, w: number, h: number, center = true): void {
    const [t, r, bo, l] = b, W = d.frameW, H = d.frameH, X = Math.round(x), Y = Math.round(y), Ww = Math.round(w), Hh = Math.round(h);
    const cw = W - l - r, ch = H - t - bo, iw = Ww - l - r, ih = Hh - t - bo;
    this.imgRect(d, frame, 0, 0, l, t, X, Y);
    this.imgRect(d, frame, W - r, 0, r, t, X + Ww - r, Y);
    this.imgRect(d, frame, 0, H - bo, l, bo, X, Y + Hh - bo);
    this.imgRect(d, frame, W - r, H - bo, r, bo, X + Ww - r, Y + Hh - bo);
    this.imgRect(d, frame, l, 0, cw, t, X + l, Y, iw, t);
    this.imgRect(d, frame, l, H - bo, cw, bo, X + l, Y + Hh - bo, iw, bo);
    this.imgRect(d, frame, 0, t, l, ch, X, Y + t, l, ih);
    this.imgRect(d, frame, W - r, t, r, ch, X + Ww - r, Y + t, r, ih);
    if (center) this.imgRect(d, frame, l, t, cw, ch, X + l, Y + t, iw, ih);
  }

  /** Dibuja un sprite indexado heredado. El ancla del sprite queda en (x,y). */
  spr(s: Sprite, x: number, y: number, o: SprOpts = {}): void {
    const frame = clampFrame(o.frame ?? 0, s.frames);
    const base = (o.bank ?? s.bank) * 16;
    const X0 = Math.round(x) - (o.flipX ? s.w - 1 - s.ax : s.ax) + this.ox;
    const Y0 = Math.round(y) - (o.flipY ? s.h - 1 - s.ay : s.ay) + this.oy;
    const off = frame * s.w * s.h;
    const { pix, w: fw } = this.fb;
    const m = this.mask;
    for (let j = 0; j < s.h; j++) {
      const Y = Y0 + j;
      if (Y < this.cy0 || Y >= this.cy1) continue;
      const sj = o.flipY ? s.h - 1 - j : j;
      for (let i = 0; i < s.w; i++) {
        const X = X0 + i;
        if (X < this.cx0 || X >= this.cx1) continue;
        const v = s.data[off + sj * s.w + (o.flipX ? s.w - 1 - i : i)];
        const k = Y * fw + X;
        if (v !== 0 && (!m || m[k])) pix[k] = this.lut[base + v];
      }
    }
  }

  /**
   * Ancho del texto. Los avances pueden ser fraccionarios (fuentes rasterizadas): se
   * acumulan en float y se redondea al final. `extra` = separacion adicional entre letras.
   */
  measure(str: string, font: BitmapFont = HUD_FONT, extra = 0): number {
    const s = font.upper ? str.toUpperCase() : str;
    const sp = font.spacing + extra;
    let w = 0;
    for (const ch of s) {
      const g = font.glyph(ch);
      w += (ch === ' ' || !g ? font.spaceWidth : g.adv ?? g.w) + sp;
    }
    return Math.max(0, Math.round(w - sp));
  }

  /** Texto bitmap. y = borde superior del cuerpo de las letras. Devuelve el ancho. */
  text(str: string, x: number, y: number, c: number, o: TextOpts = {}): number {
    let font = o.font ?? HUD_FONT;
    const s = font.upper ? str.toUpperCase() : str;
    // con contorno, 1 px mas entre letras: si no, los contornos vecinos se funden y la palabra se empasta
    const extra = o.outline !== undefined ? 1 : 0;
    let w = this.measure(s, font, extra);
    // no entra: misma fuente mas chica; el cuerpo queda centrado en el mismo renglon
    const body0 = font.bodyHeight;
    while (o.maxW !== undefined && w > o.maxW && font.smaller) {
      font = font.smaller();
      w = this.measure(s, font, extra);
    }
    y += Math.floor((body0 - font.bodyHeight) / 2);
    const sp = font.spacing + extra;
    let X = Math.round(x);
    if (o.align === 'center') X -= Math.floor(w / 2);
    else if (o.align === 'right') X -= w;
    const Y = Math.round(y);
    const pass = (dx: number, dy: number, col: number) => {
      let cx = X + dx;
      for (const ch of s) {
        const g = font.glyph(ch);
        if (ch === ' ' || !g) { cx += font.spaceWidth + sp; continue; }
        const gx = Math.round(cx);
        this.bits(g.bits, g.w, g.h, gx + (g.ox ?? 0), Y + dy + (g.oy ?? 0), col);
        const acc = font.accent(ch);
        if (acc) this.bits(acc.mark.bits, acc.mark.w, acc.mark.h, gx + Math.floor((g.w - acc.mark.w) / 2), Y + dy - acc.mark.h - 1, col);
        cx += (g.adv ?? g.w) + sp;
      }
    };
    if (o.outline !== undefined) {
      // contorno solo por fuera: los huecos de la e, la o o la a quedan del color de fondo
      const col = o.outline;
      let cx = X;
      for (const ch of s) {
        const g = font.glyph(ch);
        if (ch === ' ' || !g) { cx += font.spaceWidth + sp; continue; }
        const gx = Math.round(cx);
        const m = outerOutline(g.bits, g.w, g.h);
        this.bits(m, g.w + 2, g.h + 2, gx + (g.ox ?? 0) - 1, Y + (g.oy ?? 0) - 1, col);
        const acc = font.accent(ch);
        if (acc) {
          const am = outerOutline(acc.mark.bits, acc.mark.w, acc.mark.h);
          this.bits(am, acc.mark.w + 2, acc.mark.h + 2, gx + Math.floor((g.w - acc.mark.w) / 2) - 1, Y - acc.mark.h - 2, col);
        }
        cx += (g.adv ?? g.w) + sp;
      }
    }
    if (o.shadow !== undefined) pass(1, 1, o.shadow);
    pass(0, 0, c);
    return w;
  }

  private bits(bits: Uint8Array, w: number, h: number, x: number, y: number, c: number): void {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (bits[j * w + i]) this.pset(x + i, y + j, c);
  }
}

const outlineCache = new WeakMap<Uint8Array, Uint8Array>();

/**
 * Contorno de 1 px (8 vecinos) de un bitmap, solo del lado de afuera: se marcan los
 * pixeles vacios que tocan tinta y estan conectados con el borde (relleno por 4 vecinos
 * desde afuera). Los huecos cerrados de las letras no se pintan. Mide (w+2) x (h+2).
 */
export function outerOutline(bits: Uint8Array, w: number, h: number): Uint8Array {
  const hit = outlineCache.get(bits);
  if (hit) return hit;
  const W = w + 2, H = h + 2;
  const ink = (i: number, j: number) => i >= 1 && j >= 1 && i <= w && j <= h && bits[(j - 1) * w + (i - 1)] === 1;
  const out = new Uint8Array(W * H);
  const seen = new Uint8Array(W * H);
  const stack: number[] = [];
  for (let i = 0; i < W; i++) stack.push(i, (H - 1) * W + i);
  for (let j = 0; j < H; j++) stack.push(j * W, j * W + W - 1);
  while (stack.length) {
    const k = stack.pop()!;
    if (seen[k]) continue;
    const i = k % W, j = (k / W) | 0;
    if (ink(i, j)) continue;
    seen[k] = 1;
    if (ink(i - 1, j) || ink(i + 1, j) || ink(i, j - 1) || ink(i, j + 1) || ink(i - 1, j - 1) || ink(i + 1, j - 1) || ink(i - 1, j + 1) || ink(i + 1, j + 1)) out[k] = 1;
    if (i > 0) stack.push(k - 1);
    if (i < W - 1) stack.push(k + 1);
    if (j > 0) stack.push(k - W);
    if (j < H - 1) stack.push(k + W);
  }
  outlineCache.set(bits, out);
  return out;
}

function clampFrame(f: number, n: number): number {
  return ((Math.floor(f) % n) + n) % n;
}

function writePx(pix: Uint32Array, k: number, v: number, mode: AlphaMode, op: number): void {
  let a = v >>> 24;
  if (mode === 'opaque') a = 255;
  else if (mode === 'binary') a = a >= 128 ? 255 : 0;
  if (op < 16) a = (a * op) >> 4;
  if (a === 0) return;
  pix[k] = a === 255 ? (v | 0xff000000) >>> 0 : blendABGR(pix[k], v, a);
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
