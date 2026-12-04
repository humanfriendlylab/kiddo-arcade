// Fuente de titulares (assets/fonts/display.ttf, hoy Paytone One OFL; reemplazable).
// Se rasteriza a la resolucion del juego con umbral de alfa: el caracter "pixelado"
// sale de la resolucion, no de una tipografia pixelada. Cache por tamaño; se
// recarga en caliente si se reemplaza el archivo.
import type { BitmapFont, Glyph } from '../engine/font';

const FILE = 'fonts/display.ttf';

export class DisplayFont {
  private family = 'kiddo-display-0';
  private version = 0;
  private sizes = new Map<number, BitmapFont>();
  loaded = false;
  error: string | null = null;

  async load(): Promise<void> {
    this.version++;
    const family = `kiddo-display-${this.version}`;
    try {
      const face = new FontFace(family, `url(${import.meta.env.BASE_URL}${FILE}?v=${Date.now()})`);
      await face.load();
      (document.fonts as unknown as { add(f: FontFace): void }).add(face);
      this.family = family;
      this.loaded = true;
      this.error = null;
    } catch (e) {
      this.error = `no se pudo cargar ${FILE} (${(e as Error).message})`;
      if (import.meta.env.DEV) console.warn(`[fuente] ${this.error}`);
    }
    // los objetos BitmapFont entregados se actualizan en el lugar
    for (const [px, f] of this.sizes) Object.assign(f, this.build(px));
  }

  /** Fuente bitmap de un tamaño (px del juego). Siempre devuelve el mismo objeto por tamaño. */
  at(px: number): BitmapFont {
    let f = this.sizes.get(px);
    if (!f) {
      f = this.build(px);
      this.sizes.set(px, f);
    }
    return f;
  }

  private build(px: number): BitmapFont {
    const H = Math.ceil(px * 1.6), base = Math.ceil(px * 1.15);
    const c = document.createElement('canvas');
    c.width = px * 3;
    c.height = H;
    const ctx = c.getContext('2d', { willReadFrequently: true })!;
    const font = `${px}px "${this.family}", system-ui, sans-serif`;
    ctx.font = font;
    const cap = Math.round(ctx.measureText('H').actualBoundingBoxAscent) || Math.round(px * 0.7);
    const cache = new Map<string, Glyph>();
    const glyph = (ch: string): Glyph | undefined => {
      if (ch === ' ') return undefined;
      let g = cache.get(ch);
      if (g) return g;
      ctx.clearRect(0, 0, c.width, c.height);
      ctx.font = font;
      ctx.fillStyle = '#fff';
      ctx.textBaseline = 'alphabetic';
      ctx.fillText(ch, 2, base);
      const adv = Math.max(1, ctx.measureText(ch).width); // fraccionario: se acumula en float
      const w = Math.ceil(adv) + 4;
      const data = ctx.getImageData(0, 0, w, H).data;
      const bits = new Uint8Array(w * H);
      for (let i = 0; i < w * H; i++) bits[i] = data[i * 4 + 3] >= 128 ? 1 : 0;
      g = { w, h: H, bits, ox: -2, oy: -(base - cap), adv };
      cache.set(ch, g);
      return g;
    };
    ctx.font = font;
    const space = Math.max(2, ctx.measureText(' ').width);
    return {
      name: `display-${px}`,
      lineHeight: Math.round(px * 1.15),
      bodyHeight: cap,
      spacing: 1, // 1 px entre letras: las titulares son gruesas y sin aire se empastan
      spaceWidth: space,
      upper: false,
      glyph,
      accent: () => undefined,
      smaller: px > 10 ? () => this.at(px - 2) : undefined,
    };
  }
}

export const display = new DisplayFont();
