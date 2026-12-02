// Paleta de referencia de la marca: 16 bancos x 16 colores, cuantizada a RGB555.
// El codigo dibuja con indices (C.ORANGE, banco*16+i) que se traducen a RGBA al
// escribir en el framebuffer. Los PNG de la diseñadora usan colores libres; esta
// paleta queda como guia (muestras para Photoshop) y para el arte procedural.
import paletteJson from '../data/palette.json';

export const BANKS = 16;
export const BANK_SIZE = 16;

/** Indices fijos dentro de cada banco (convencion de la biblia). */
export const IDX = { TRANSPARENT: 0, INK: 1, CREAM: 2, WHITE: 3 } as const;

/** Indices globales del banco 0 (shell / marca). */
export const C = {
  BACKDROP: 0,
  INK: 1,
  CREAM: 2,
  WHITE: 3,
  BLUE: 4,
  BLUE_MID: 5,
  SKY: 6,
  SKY_LIGHT: 7,
  ORANGE: 8,
  ORANGE_DARK: 9,
  YELLOW: 10,
  YELLOW_LIGHT: 11,
  RED: 12,
  GREEN: 13,
  SLATE: 14,
  GRAY: 15,
} as const;

export function to555(hex: string): [number, number, number] {
  const n = parseInt(hex.replace('#', ''), 16);
  const q = (v: number) => {
    const c5 = Math.round((v * 31) / 255);
    return (c5 << 3) | (c5 >> 2);
  };
  return [q((n >> 16) & 255), q((n >> 8) & 255), q(n & 255)];
}

export const packABGR = (r: number, g: number, b: number, a = 255) => ((a << 24) | (b << 16) | (g << 8) | r) >>> 0;

export class Palette {
  readonly rgb = new Uint8Array(256 * 3);
  readonly base = new Uint32Array(256);
  readonly lut = new Uint32Array(256);

  constructor() {
    const banks = (paletteJson as { banks: { colors: { hex: string }[] }[] }).banks;
    for (let b = 0; b < BANKS; b++) {
      for (let i = 0; i < BANK_SIZE; i++) {
        const hex = banks[b]?.colors[i]?.hex ?? '#FF00FF'; // magenta = banco sin definir
        const [r, g, bl] = to555(hex);
        const k = b * BANK_SIZE + i;
        this.rgb.set([r, g, bl], k * 3);
        this.base[k] = packABGR(r, g, bl);
      }
    }
    this.reset();
  }

  reset(): void {
    this.lut.set(this.base);
  }
}

/** Paleta global (una sola por juego). */
export const PALETTE = new Palette();

/**
 * LUT identidad: el pixel guarda el indice global en el byte bajo, con alfa 255
 * para que cuente como opaco (lo usa bake() para hornear sprites indexados).
 */
export const IDENTITY_LUT = Uint32Array.from({ length: 256 }, (_, i) => (0xff000000 | i) >>> 0);

/**
 * Fundido del cuadro terminado hacia un color, en 16 pasos con cuantizacion
 * RGB555 (se ve escalonado, como en GBA). Funciona con arte de PNG y de codigo.
 */
export function fadeFrame(px: Uint32Array, level: number, targetGlobal: number): void {
  const l = Math.max(0, Math.min(16, Math.round(level)));
  if (l === 0) return;
  const p = PALETTE.rgb;
  const tr = p[targetGlobal * 3], tg = p[targetGlobal * 3 + 1], tb = p[targetGlobal * 3 + 2];
  const q = (a: number, t: number) => (Math.round((a + ((t - a) * l) / 16) / 8) * 8) & 255;
  for (let i = 0; i < px.length; i++) {
    const v = px[i];
    px[i] = packABGR(q(v & 255, tr), q((v >>> 8) & 255, tg), q((v >>> 16) & 255, tb));
  }
}
