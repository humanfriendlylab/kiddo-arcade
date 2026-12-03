// Provisorios de En su punto (npm run assets los exporta a PNG marcados).
// No son arte final: fijan tamaño, capas y lectura para la diseñadora.
//   en-su-punto/fondo     160x240 x3: pared y mesada (normal / acierto / error).
//   en-su-punto/freidora  160x144 x2: atras (tapa y cuba, va detras de la canasta) y frente (borde y gabinete, va delante).
//   en-su-punto/aceite    120x36 x2: superficie del aceite (dos cuadros de reflejo).
//   en-su-punto/canasta   84x72 x4: atras (malla del fondo), frente (malla y borde), mango, mango agarrado.
//   en-su-punto/papas     76x48 x5: pila de papas fritas en 5 estados de coccion.
import { registerPlaceholder } from '../../assets/placeholders';
import { hash2 } from '../../engine/bake';
import type { Renderer } from '../../engine/fb';
import { C } from '../../engine/palette';

const B1 = 16, B2 = 32;
const K = {
  steelL: B2 + 4, steel: B2 + 5, steelD: B2 + 6, plate: B2 + 7, plateD: B2 + 8,
  oil: B2 + 9, oilL: B2 + 10, tile: B2 + 12, tileD: B2 + 13,
};
const OILC = { deep: B1 + 9, base: B1 + 14, mid: B2 + 9, light: B2 + 10 };

registerPlaceholder('en-su-punto/fondo', (r, f) => wall(r, f === 1 ? 'win' : f === 2 ? 'lose' : null));
registerPlaceholder('en-su-punto/freidora', (r, f) => (f === 0 ? fryerBack(r) : fryerFront(r)));
registerPlaceholder('en-su-punto/aceite', (r, f) => oil(r, f));
registerPlaceholder('en-su-punto/canasta', (r, f) => [basketBack, basketFront, (rr: Renderer) => handle(rr, false), (rr: Renderer) => handle(rr, true)][f](r));
registerPlaceholder('en-su-punto/papas', (r, f) => fries(r, f));

// ------------------------------------------------------------------ fondo
function wall(r: Renderer, res: 'win' | 'lose' | null): void {
  const w = 160;
  const wallA = res === 'win' ? C.YELLOW : res === 'lose' ? C.INK : K.tile;
  const wallB = res === 'win' ? C.YELLOW_LIGHT : res === 'lose' ? C.SLATE : K.tileD;
  r.rect(0, 0, w, 88, wallA);
  for (let y = 0; y < 88; y += 12) {
    r.rect(0, y + 11, w, 1, wallB);
    for (let x = (y / 12) % 2 ? 6 : 0; x < w; x += 12) r.rect(x, y, 1, 11, wallB);
  }
  // guarda a cuadros y zocalo azul
  for (let x = 0; x < w; x += 4) {
    r.rect(x, 88, 4, 4, (x / 4) % 2 ? C.CREAM : C.ORANGE);
    r.rect(x, 92, 4, 4, (x / 4) % 2 ? C.ORANGE : C.CREAM);
  }
  r.rect(0, 96, w, 4, C.BLUE);
  r.rect(0, 96, w, 1, C.BLUE_MID);
  if (!res) {
    // cuadrito con la burger (izquierda) y estante con salsas (derecha)
    r.rect(6, 14, 28, 28, C.ORANGE);
    r.frame(6, 14, 28, 28, C.INK);
    r.frame(8, 16, 24, 24, C.CREAM);
    r.ellipse(12, 21, 16, 8, C.CREAM);
    r.rect(12, 29, 16, 2, C.CREAM);
    r.rect(12, 32, 16, 3, C.CREAM);
    r.rect(118, 46, 40, 3, K.steelL);
    r.rect(118, 49, 40, 1, K.steelD);
    bottle(r, 122, 24, C.RED, B1 + 6);
    bottle(r, 135, 24, C.YELLOW, B1 + 13);
    bottle(r, 148, 26, C.ORANGE, C.ORANGE_DARK);
  }
  // mesada de acero
  r.rect(0, 100, w, 140, K.steel);
  r.rect(0, 100, w, 2, K.steelL);
  r.dither(0, 102, w, 138, K.steelD, 3);
}

function bottle(r: Renderer, x: number, y: number, c: number, shade: number): void {
  r.rect(x + 3, y - 4, 2, 4, C.CREAM);
  r.rect(x + 1, y, 6, 3, C.CREAM);
  r.frame(x + 1, y, 6, 3, C.INK);
  r.rect(x, y + 3, 8, 19, c);
  r.rect(x + 5, y + 4, 2, 17, shade);
  r.rect(x + 1, y + 5, 1, 6, C.WHITE);
  r.frame(x, y + 3, 8, 19, C.INK);
}

// ------------------------------------------------------------------ freidora (cuadro de 160x128 en y=112 del escenario)
// Cuba: x 12..148, filas 8..46 (la tapa el aceite). Borde frontal: filas 46..54. Gabinete: 54..128.
function fryerBack(r: Renderer): void {
  r.rect(4, 0, 152, 48, K.steelL);
  r.rect(4, 0, 152, 2, C.WHITE);
  r.frame(3, -1, 154, 50, C.INK);
  r.rect(10, 6, 140, 42, C.INK); // borde interior de la cuba
  r.rect(12, 8, 136, 38, K.plateD);
  r.dither(4, 2, 6, 46, K.steel, 6);
  r.dither(150, 2, 6, 46, K.steel, 6);
}

/** Borde frontal de la cuba y gabinete (perilla, luz piloto, calco Kiddo). Transparente arriba del borde. */
function fryerFront(r: Renderer): void {
  r.rect(4, 46, 152, 8, K.steelL);
  r.rect(12, 46, 136, 2, K.steel);
  r.rect(4, 53, 152, 1, K.steelD);
  r.frame(3, 45, 154, 10, C.INK);
  r.rect(4, 55, 152, 73, K.steel);
  r.frame(3, 54, 154, 75, C.INK);
  r.rect(5, 56, 150, 2, K.steelL);
  r.dither(5, 108, 150, 20, K.steelD, 6);
  r.frame(10, 62, 140, 44, K.steelD);
  // perilla y luz piloto (derecha), calco Kiddo (izquierda)
  r.ellipse(118, 76, 16, 16, C.INK);
  r.ellipse(119, 77, 14, 14, C.ORANGE, C.INK);
  r.rect(125, 78, 2, 6, C.CREAM);
  r.ellipse(138, 80, 7, 7, C.RED, C.INK);
  r.pset(139, 81, C.YELLOW_LIGHT);
  r.ellipse(16, 70, 24, 24, C.BLUE, C.INK);
  r.ellipse(19, 73, 18, 18, C.ORANGE, C.CREAM);
  r.text('K', 28, 77, C.WHITE, { align: 'center', outline: C.INK });
}

// ------------------------------------------------------------------ aceite (136x38, en x=12 y=120)
function oil(r: Renderer, f: number): void {
  r.rect(0, 0, 136, 38, OILC.base);
  r.dither(0, 0, 136, 10, OILC.deep, 10); // sombra de la pared del fondo de la cuba
  r.dither(0, 10, 136, 8, OILC.deep, 3);
  for (let i = 0; i < 18; i++) {
    const y = 6 + ((i * 7) % 30);
    const x = (i * 41 + f * 9) % 126;
    const len = 4 + ((i * 5) % 9);
    r.rect(x, y, len, 1, i % 3 === 0 ? OILC.light : OILC.mid);
  }
  r.rect(0, 0, 136, 1, C.INK);
}

// ------------------------------------------------------------------ canasta (100x80, ancla en el centro del borde frontal (50,14))
// Boca: fila 2 (borde de atras, x 10..90) a fila 14 (borde de adelante, x 4..96). Frente: filas 14..54.
function basketBack(r: Renderer): void {
  for (let y = 4; y < 54; y += 4) r.rect(10, y, 81, 1, K.steelD);
  for (let x = 10; x <= 90; x += 4) r.rect(x, 3, 1, 51, K.steelD);
  r.rect(9, 2, 83, 2, K.steel);
  r.frame(8, 1, 85, 4, C.INK);
}

function basketFront(r: Renderer): void {
  r.line(10, 2, 4, 14, K.steelL);
  r.line(90, 2, 96, 14, K.steelL);
  r.line(9, 2, 3, 14, C.INK);
  r.line(91, 2, 97, 14, C.INK);
  for (let y = 19; y < 54; y += 5) r.rect(4, y, 93, 1, K.steel);
  for (let x = 4; x <= 96; x += 5) r.rect(x, 16, 1, 38, K.steel);
  r.frame(3, 15, 95, 40, C.INK);
  r.rect(4, 52, 93, 2, K.steelD);
  r.rect(2, 12, 97, 4, K.steelL);
  r.rect(2, 15, 97, 1, K.steelD);
  r.frame(1, 11, 99, 6, C.INK);
}

/** Mango: dos varillas desde el frente de la canasta hacia el jugador y empuñadura naranja. */
function handle(r: Renderer, grabbed: boolean): void {
  r.rect(44, 16, 3, 44, K.steelL);
  r.rect(53, 16, 3, 44, K.steelL);
  r.rect(46, 16, 1, 44, K.steelD);
  r.rect(55, 16, 1, 44, K.steelD);
  r.frame(43, 15, 5, 46, C.INK);
  r.frame(52, 15, 5, 46, C.INK);
  r.rect(41, 56, 18, 23, grabbed ? C.YELLOW : C.ORANGE);
  r.rect(53, 57, 4, 21, grabbed ? C.ORANGE : C.ORANGE_DARK);
  r.rect(43, 57, 2, 16, grabbed ? C.WHITE : C.YELLOW_LIGHT);
  for (let y = 62; y < 78; y += 4) r.rect(42, y, 16, 1, grabbed ? C.ORANGE : C.ORANGE_DARK);
  r.frame(40, 55, 20, 25, C.INK);
}

// ------------------------------------------------------------------ papas (104x64, ancla abajo al centro (52,63))
// Montaña de bastones finos de largo y angulo variados (la base queda dentro de
// la canasta). Cada estado cambia cuerpo, luz, sombra y puntas (que se doran antes).
const FRY_COLORS = [
  { body: C.CREAM, light: C.WHITE, shade: C.GRAY, tip: C.GRAY, speck: -1 }, // cruda: blanca, almidonada
  { body: C.YELLOW_LIGHT, light: C.CREAM, shade: C.GRAY, tip: C.CREAM, speck: -1 }, // inicial: amarillo palido, todavia cruda
  { body: B1 + 12, light: C.YELLOW_LIGHT, shade: C.YELLOW, tip: B1 + 13, speck: -1 }, // intermedia: amarilla, las puntas empiezan a dorarse
  { body: B1 + 13, light: B1 + 12, shade: B1 + 14, tip: B1 + 14, speck: B1 + 14 }, // dorada: naranja dorado, crocante
  { body: B1 + 8, light: B1 + 7, shade: B1 + 10, tip: B1 + 11, speck: B1 + 11 }, // pasada: marron con puntas negras
];

interface FryStick { x: number; y: number; len: number; ang: number }
/** Bastones de atras hacia adelante. La base de cada uno cae dentro de la canasta (filas 50..62). */
const STICKS: FryStick[] = (() => {
  const out: FryStick[] = [];
  const N = 30;
  for (let i = 0; i < N; i++) {
    const h1 = hash2(i, 1, 41), h2 = hash2(i, 2, 41), h3 = hash2(i, 3, 41);
    const x = 12 + ((i * 37) % 80) + h1 * 3;
    const c = (x - 52) / 44; // -1 izquierda .. 1 derecha
    const depth = i / N; // 0 atras .. 1 adelante
    // montaña: mas largos en el medio; se abren hacia los costados
    const len = 30 + (1 - c * c) * 22 + h2 * 10 - depth * 8;
    const ang = c * 0.55 + (h3 - 0.5) * 0.9 + (i % 7 === 3 ? (h1 < 0.5 ? -1 : 1) * 0.7 : 0);
    out.push({ x, y: 52 + depth * 10, len, ang });
  }
  return out;
})();

function fries(r: Renderer, state: number): void {
  const col = FRY_COLORS[state];
  for (const s of STICKS) {
    const dx = Math.sin(s.ang), dy = -Math.cos(s.ang);
    const px = -dy, py = dx; // perpendicular (hacia la derecha del baston)
    const quad = (hw: number, off: number, a = 0, b = 1) => {
      const ax = s.x + dx * s.len * a + px * off, ay = s.y + dy * s.len * a + py * off;
      const bx = s.x + dx * s.len * b + px * off, by = s.y + dy * s.len * b + py * off;
      return [ax - px * hw, ay - py * hw, bx - px * hw, by - py * hw, bx + px * hw, by + py * hw, ax + px * hw, ay + py * hw];
    };
    r.fillPoly(quad(2.7, 0, -0.03, 1.04), C.INK);
    r.fillPoly(quad(1.7, 0), col.body);
    r.fillPoly(quad(0.55, 1.1), col.shade);
    r.fillPoly(quad(0.5, -1.0, 0.08, 0.9), col.light);
    r.fillPoly(quad(1.7, 0, 0.88, 1), col.tip); // punta (se dora antes)
    if (col.speck >= 0)
      for (let k = 0; k < 3; k++) {
        const a = 0.25 + 0.2 * k + hash2(s.x | 0, k, state) * 0.1;
        r.pset(s.x + dx * s.len * a, s.y + dy * s.len * a, col.speck);
      }
  }
}
