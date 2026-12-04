// Fuente HUD 5x7 dibujada a mano sobre grilla (original de KIDDO ARCADE).
// Solo mayusculas: el texto se pasa a mayusculas al dibujar.
// Los acentos se dibujan por encima de la celda (y-3 .. y-2), dejando 1 fila libre,
// para que las letras acentuadas mantengan el mismo cuerpo que las demas.

export interface Glyph {
  w: number;
  h: number;
  bits: Uint8Array; // w*h, 1 = tinta
  /** desplazamiento de dibujo respecto de la celda (fuentes rasterizadas) */
  ox?: number;
  oy?: number;
  /** avance horizontal (si falta, se usa w) */
  adv?: number;
}

export interface BitmapFont {
  name: string;
  lineHeight: number;
  bodyHeight: number;
  spacing: number;
  spaceWidth: number;
  glyph(ch: string): Glyph | undefined;
  accent(ch: string): { mark: Glyph; base: string } | undefined;
  upper: boolean;
  /** la misma fuente 2 px mas chica (para que un texto entre en `maxW`) */
  smaller?: () => BitmapFont;
}

const G: Record<string, string> = {
  A: '.###.|#...#|#...#|#####|#...#|#...#|#...#',
  B: '####.|#...#|#...#|####.|#...#|#...#|####.',
  C: '.###.|#...#|#....|#....|#....|#...#|.###.',
  D: '####.|#...#|#...#|#...#|#...#|#...#|####.',
  E: '#####|#....|#....|####.|#....|#....|#####',
  F: '#####|#....|#....|####.|#....|#....|#....',
  G: '.###.|#...#|#....|#.###|#...#|#...#|.####',
  H: '#...#|#...#|#...#|#####|#...#|#...#|#...#',
  I: '###|.#.|.#.|.#.|.#.|.#.|###',
  J: '..###|...#.|...#.|...#.|#..#.|#..#.|.##..',
  K: '#...#|#..#.|#.#..|##...|#.#..|#..#.|#...#',
  L: '#....|#....|#....|#....|#....|#....|#####',
  M: '#...#|##.##|#.#.#|#.#.#|#...#|#...#|#...#',
  N: '#...#|##..#|#.#.#|#..##|#...#|#...#|#...#',
  O: '.###.|#...#|#...#|#...#|#...#|#...#|.###.',
  P: '####.|#...#|#...#|####.|#....|#....|#....',
  Q: '.###.|#...#|#...#|#...#|#.#.#|#..#.|.##.#',
  R: '####.|#...#|#...#|####.|#.#..|#..#.|#...#',
  S: '.####|#....|#....|.###.|....#|....#|####.',
  T: '#####|..#..|..#..|..#..|..#..|..#..|..#..',
  U: '#...#|#...#|#...#|#...#|#...#|#...#|.###.',
  V: '#...#|#...#|#...#|#...#|#...#|.#.#.|..#..',
  W: '#...#|#...#|#...#|#.#.#|#.#.#|##.##|#...#',
  X: '#...#|#...#|.#.#.|..#..|.#.#.|#...#|#...#',
  Y: '#...#|#...#|.#.#.|..#..|..#..|..#..|..#..',
  Z: '#####|....#|...#.|..#..|.#...|#....|#####',
  '0': '.###.|#...#|#..##|#.#.#|##..#|#...#|.###.',
  '1': '..#..|.##..|..#..|..#..|..#..|..#..|.###.',
  '2': '.###.|#...#|....#|...#.|..#..|.#...|#####',
  '3': '####.|....#|....#|.###.|....#|....#|####.',
  '4': '...#.|..##.|.#.#.|#..#.|#####|...#.|...#.',
  '5': '#####|#....|####.|....#|....#|#...#|.###.',
  '6': '.###.|#....|#....|####.|#...#|#...#|.###.',
  '7': '#####|....#|...#.|..#..|..#..|..#..|..#..',
  '8': '.###.|#...#|#...#|.###.|#...#|#...#|.###.',
  '9': '.###.|#...#|#...#|.####|....#|....#|.###.',
  '!': '#|#|#|#|#|.|#',
  '¡': '#|.|#|#|#|#|#',
  '?': '.###.|#...#|....#|...#.|..#..|.....|..#..',
  '¿': '..#..|.....|..#..|.#...|#....|#...#|.###.',
  '.': '.|.|.|.|.|.|#',
  ',': '..|..|..|..|..|.#|#.',
  ':': '.|#|.|.|.|#|.',
  '-': '...|...|...|###|...|...|...',
  '+': '.....|..#..|..#..|#####|..#..|..#..|.....',
  '/': '....#|....#|...#.|..#..|.#...|#....|#....',
  '%': '##..#|##..#|...#.|..#..|.#...|#..##|#..##',
  '#': '.#.#.|.#.#.|#####|.#.#.|#####|.#.#.|.#.#.',
  "'": '#|#|.|.|.|.|.',
  '"': '#.#|#.#|...|...|...|...|...',
  '(': '.#|#.|#.|#.|#.|#.|.#',
  ')': '#.|.#|.#|.#|.#|.#|#.',
  '×': '.....|#...#|.#.#.|..#..|.#.#.|#...#|.....',
  '=': '.....|.....|#####|.....|#####|.....|.....',
};

// Marcas de acento: 2 filas, se dibujan en y-3 y y-2 sobre un cuerpo de 5 px.
const MARKS: Record<string, string> = {
  acute: '...#.|..#..',
  tilde: '.##.#|#..#.',
  diaeresis: '.....|.#.#.',
};

const COMPOSED: Record<string, [string, string]> = {
  'Á': ['A', 'acute'],
  'É': ['E', 'acute'],
  'Í': ['I', 'acute'],
  'Ó': ['O', 'acute'],
  'Ú': ['U', 'acute'],
  'Ü': ['U', 'diaeresis'],
  'Ñ': ['N', 'tilde'],
};

function parse(src: string): Glyph {
  const rows = src.split('|');
  const h = rows.length;
  const w = rows[0].length;
  const bits = new Uint8Array(w * h);
  rows.forEach((row, y) => {
    if (row.length !== w) throw new Error(`Glyph row width mismatch: ${src}`);
    for (let x = 0; x < w; x++) bits[y * w + x] = row[x] === '#' ? 1 : 0;
  });
  return { w, h, bits };
}

export interface FontDef {
  name: string;
  glyphs: Record<string, string>;
  marks: Record<string, string>;
  lineHeight: number;
  bodyHeight: number;
  spacing: number;
  spaceWidth: number;
}

export function makeFont(d: FontDef): BitmapFont {
  const glyphs = new Map<string, Glyph>();
  for (const [ch, src] of Object.entries(d.glyphs)) glyphs.set(ch, parse(src));
  const marks = new Map<string, Glyph>();
  for (const [k, src] of Object.entries(d.marks)) marks.set(k, parse(src));
  return {
    name: d.name,
    lineHeight: d.lineHeight,
    bodyHeight: d.bodyHeight,
    spacing: d.spacing,
    spaceWidth: d.spaceWidth,
    upper: true,
    glyph: (ch) => glyphs.get(ch) ?? glyphs.get(COMPOSED[ch]?.[0] ?? ''),
    accent: (ch) => {
      const c = COMPOSED[ch];
      if (!c) return undefined;
      const mark = marks.get(c[1]);
      return mark ? { mark, base: c[0] } : undefined;
    },
  };
}

export const HUD_FONT = makeFont({ name: 'hud5x7', glyphs: G, marks: MARKS, lineHeight: 11, bodyHeight: 7, spacing: 1, spaceWidth: 3 });

/** Caracteres que la fuente puede dibujar (para validar strings de i18n). */
export function supportedChars(glyphs: Record<string, string> = G): Set<string> {
  const base = new Set(Object.keys(glyphs));
  return new Set([...base, ...Object.keys(COMPOSED).filter((c) => base.has(COMPOSED[c][0])), ' ']);
}
