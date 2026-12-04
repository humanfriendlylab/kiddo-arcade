// Presentacion pixel-perfect: el canvas de pantalla tiene exactamente los pixeles
// del dispositivo y el framebuffer se escala por un ENTERO. No hay escalado por CSS.
// El framebuffer cubre todo el viewport (ancho >= coreW); los bordes se recortan
// en vez de re-muestrearse.
import type { Framebuffer } from './fb';

export interface Layout {
  devW: number;
  devH: number;
  s: number; // escala entera
  fbW: number;
  fbH: number;
  ox: number; // offset en px de dispositivo (<= 0)
  oy: number;
}

export function computeLayout(devW: number, devH: number, coreW: number, minH: number): Layout {
  const s = Math.max(1, Math.min(Math.floor(devW / coreW), Math.floor(devH / minH)));
  const fbW = Math.ceil(devW / s);
  const fbH = Math.ceil(devH / s);
  return { devW, devH, s, fbW, fbH, ox: Math.floor((devW - fbW * s) / 2), oy: Math.floor((devH - fbH * s) / 2) };
}

export class Presenter {
  layout: Layout;
  private ctx: CanvasRenderingContext2D;
  private off: HTMLCanvasElement;
  private offCtx: CanvasRenderingContext2D;
  private img: ImageData | null = null;
  private u32: Uint32Array | null = null;
  private listeners: ((l: Layout) => void)[] = [];
  /**
   * Filtro dither OPCIONAL, apagado por defecto. Solo existe con ?dither[=niveles]&dm=2|4|8;
   * ahi la tecla D lo prende y apaga para comparar.
   */
  dither: { levels: number; matrix: number } | null = null;

  constructor(readonly canvas: HTMLCanvasElement, readonly coreW: number, readonly minH: number) {
    const q = new URLSearchParams(location.search);
    if (q.has('dither')) {
      const cfg = { levels: Math.max(2, Number(q.get('dither')) || 6), matrix: [2, 4, 8].includes(Number(q.get('dm'))) ? Number(q.get('dm')) : 4 };
      this.dither = cfg;
      window.addEventListener('keydown', (e) => { if (e.key === 'd' || e.key === 'D') this.dither = this.dither ? null : cfg; });
    }
    this.ctx = canvas.getContext('2d', { alpha: false })!;
    this.off = document.createElement('canvas');
    this.offCtx = this.off.getContext('2d', { alpha: false })!;
    this.layout = this.measureFallback();
    this.apply(this.layout.devW, this.layout.devH);
    this.observe();
    window.visualViewport?.addEventListener('resize', () => this.apply(...this.devSize()));
  }

  onResize(fn: (l: Layout) => void): void {
    this.listeners.push(fn);
  }

  private devSize(): [number, number] {
    const l = this.measureFallback();
    return [l.devW, l.devH];
  }

  private measureFallback(): Layout {
    const r = this.canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    const devW = Math.max(1, Math.round(r.width * dpr));
    const devH = Math.max(1, Math.round(r.height * dpr));
    return computeLayout(devW, devH, this.coreW, this.minH);
  }

  private observe(): void {
    try {
      const ro = new ResizeObserver((entries) => {
        const e = entries[0];
        const dp = (e as ResizeObserverEntry & { devicePixelContentBoxSize?: ReadonlyArray<ResizeObserverSize> }).devicePixelContentBoxSize;
        const [fw, fh] = this.devSize();
        // devicePixelContentBoxSize es exacto en dispositivos reales (corrige el
        // redondeo de DPR fraccional), pero algunos entornos emulados lo reportan
        // en px CSS: solo se acepta si coincide con css*dpr dentro de 1 px.
        if (dp && dp[0] && Math.abs(dp[0].inlineSize - fw) <= 1 && Math.abs(dp[0].blockSize - fh) <= 1) this.apply(dp[0].inlineSize, dp[0].blockSize);
        else this.apply(fw, fh);
      });
      ro.observe(this.canvas, { box: 'device-pixel-content-box' as ResizeObserverBoxOptions });
    } catch {
      const ro = new ResizeObserver(() => this.apply(...this.devSize()));
      ro.observe(this.canvas);
    }
  }

  private apply(devW: number, devH: number): void {
    const l = computeLayout(devW, devH, this.coreW, this.minH);
    const changed = !this.img || l.devW !== this.layout.devW || l.devH !== this.layout.devH;
    this.layout = l;
    if (this.canvas.width !== devW) this.canvas.width = devW;
    if (this.canvas.height !== devH) this.canvas.height = devH;
    if (this.off.width !== l.fbW || this.off.height !== l.fbH || !this.img) {
      this.off.width = l.fbW;
      this.off.height = l.fbH;
      this.img = this.offCtx.createImageData(l.fbW, l.fbH);
      this.u32 = new Uint32Array(this.img.data.buffer);
    }
    if (changed) this.listeners.forEach((fn) => fn(l));
  }

  present(fb: Framebuffer): void {
    const l = this.layout;
    if (!this.img || !this.u32 || fb.w !== l.fbW || fb.h !== l.fbH) return;
    this.u32.set(fb.pix);
    if (this.dither) ditherOrdered(this.img.data, l.fbW, l.fbH, this.dither.levels, this.dither.matrix);
    this.offCtx.putImageData(this.img, 0, 0);
    const ctx = this.ctx;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(this.off, 0, 0, l.fbW, l.fbH, l.ox, l.oy, l.fbW * l.s, l.fbH * l.s);
  }

  /** Coordenadas de cliente (CSS) -> coordenadas del framebuffer (float). */
  toFb(clientX: number, clientY: number): [number, number] {
    const r = this.canvas.getBoundingClientRect();
    const l = this.layout;
    const dx = (clientX - r.left) * (l.devW / r.width);
    const dy = (clientY - r.top) * (l.devH / r.height);
    return [(dx - l.ox) / l.s, (dy - l.oy) / l.s];
  }

  /** Cuantos pixeles de framebuffer mide 1 px CSS. */
  fbPerCss(): number {
    const r = this.canvas.getBoundingClientRect();
    return this.layout.devW / Math.max(1, r.width) / this.layout.s;
  }

  /** Copia del framebuffer a resolucion nativa (para capturas de prueba). */
  nativeDataURL(): string {
    return this.off.toDataURL('image/png');
  }
}

// ------------------------------------------------------------------ dither
// Dither ordenado (Bayer) a resolucion de framebuffer: cada celda del patron es
// 1 px de juego, asi la trama respeta la escala entera del pixel art. Cuantiza
// cada canal a `levels` niveles con el umbral de la matriz (2x2, 4x4 u 8x8).
const BAYER: Record<number, Float32Array> = {};
function bayer(n: number): Float32Array {
  if (BAYER[n]) return BAYER[n];
  let m = [[0]];
  for (let s = 1; s < n; s *= 2) {
    const k = m.length, nm: number[][] = Array.from({ length: k * 2 }, () => new Array(k * 2).fill(0));
    for (let y = 0; y < k; y++) for (let x = 0; x < k; x++) {
      const v = m[y][x] * 4;
      nm[y][x] = v; nm[y][x + k] = v + 2; nm[y + k][x] = v + 3; nm[y + k][x + k] = v + 1;
    }
    m = nm;
  }
  const out = new Float32Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) out[y * n + x] = (m[y][x] + 0.5) / (n * n) - 0.5;
  return (BAYER[n] = out);
}

export function ditherOrdered(d: Uint8ClampedArray, w: number, h: number, levels: number, n: number): void {
  const t = bayer(n), step = 255 / (levels - 1), mask = n - 1;
  for (let y = 0; y < h; y++) {
    const row = (y & mask) * n;
    for (let x = 0; x < w; x++) {
      const o = t[row + (x & mask)] * step, i = (y * w + x) * 4;
      for (let c = 0; c < 3; c++) d[i + c] = Math.round(Math.round((d[i + c] + o) / step) * step);
    }
  }
}
