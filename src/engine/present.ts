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

  constructor(readonly canvas: HTMLCanvasElement, readonly coreW: number, readonly minH: number) {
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

  present(fb: Framebuffer, lut: Uint32Array): void {
    const l = this.layout;
    if (!this.img || !this.u32 || fb.w !== l.fbW || fb.h !== l.fbH) return;
    const { pix } = fb;
    const u32 = this.u32;
    for (let i = 0; i < pix.length; i++) u32[i] = lut[pix[i]];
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
