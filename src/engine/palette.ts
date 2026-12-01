// Paleta maestra: 16 bancos x 16 colores, cuantizada a RGB555 (modelo GBA).
// El framebuffer guarda indices globales (banco*16 + indice) y la LUT los
// convierte a RGBA solo al presentar. Fades y flashes operan sobre la LUT.
import paletteJson from '../../assets/src/palette.json';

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

const packABGR = (r: number, g: number, b: number) => ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0;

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

  /** Mezcla toda la paleta hacia un color en 16 pasos discretos (0 = original, 16 = color pleno). */
  fadeTo(level: number, targetGlobal: number = C.INK): void {
    const l = Math.max(0, Math.min(16, Math.round(level)));
    const tr = this.rgb[targetGlobal * 3], tg = this.rgb[targetGlobal * 3 + 1], tb = this.rgb[targetGlobal * 3 + 2];
    for (let k = 0; k < 256; k++) {
      const r = this.rgb[k * 3], g = this.rgb[k * 3 + 1], b = this.rgb[k * 3 + 2];
      // Mantiene la cuantizacion a pasos de 8 (RGB555) durante el fade.
      const m = (a: number, t: number) => (Math.round((a + ((t - a) * l) / 16) / 8) * 8) & 255;
      this.lut[k] = packABGR(m(r, tr), m(g, tg), m(b, tb));
    }
  }

  /** Reemplaza temporalmente un color global (flash de feedback). */
  override(globalIndex: number, sourceGlobal: number): void {
    this.lut[globalIndex] = this.base[sourceGlobal];
  }
}
