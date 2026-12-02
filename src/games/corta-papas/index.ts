// Corta las papas - GREYBOX de Fase 1.
// Tabla de madera con una papa pelada. Cada tap baja el cuchillo y separa un
// baston. Completar los cortes antes del final gana.
import { ellipseSpans, type Renderer } from '../../engine/fb';
import { C } from '../../engine/palette';
import type { InputFrame } from '../../engine/input';
import type { Microgame, MicrogameCtx, MicrogameModule } from '../../engine/types';
import { cut, isDone, newCuts, nextCutX, pieces, timeBonus, type CutState, type Piece } from './logic';

const B1 = 16;
const B2 = 32;
const K = {
  steelLight: B2 + 4, steel: B2 + 5, steelShadow: B2 + 6,
  tile: B2 + 12, tileShadow: B2 + 13, wood: B2 + 14, woodShadow: B2 + 15,
};
const POTATO = { light: C.WHITE, fill: C.YELLOW_LIGHT, shade: B1 + 12, eye: B1 + 14, cutFace: C.CREAM };

const PW = 112; // ancho de la papa entera
const PH = 34;
const GAP = 4; // separacion entre bastones
const CX = 80;
const PY = 128; // borde superior de la papa
const CHOP_MS = 150;
const SPANS = ellipseSpans(PW, PH);

export const meta = {
  id: 'corta-papas',
  title: 'Cortá las papas',
  verb: 'CORTALAS!',
  gesture: 'tap-repeat',
  beats: 8,
  timeoutResult: 'lose',
} as const;

type Outcome = 'done' | 'short';

export function create(ctx: MicrogameCtx): Microgame {
  const st: CutState = newCuts(ctx.speed);
  let chopAt: number | null = null;
  let chopX = 0; // x relativa donde cayo el ultimo corte
  let outcome: Outcome | null = null;
  let doneAt: number | null = null;

  return {
    update(input: InputFrame) {
      if (outcome) return;
      for (const e of input.events) {
        if (e.type !== 'press') continue;
        if (e.x < 0 || e.y < 0 || e.x >= ctx.stage.w || e.y >= ctx.stage.h) continue;
        const x = nextCutX(st, PW, GAP);
        if (x === null) break;
        chopX = x;
        chopAt = ctx.t;
        const complete = cut(st);
        ctx.sfx('chop');
        if (complete) {
          outcome = 'done';
          doneAt = ctx.t;
          ctx.sfx('win');
          ctx.resolve('win', timeBonus(ctx.t, ctx.totalMs));
          return;
        }
      }
      if (ctx.t >= ctx.totalMs && !isDone(st)) {
        outcome = 'short';
        ctx.sfx('lose');
        ctx.resolve('lose', 0);
      }
    },

    render(r: Renderer) {
      const { w, h } = ctx.stage;
      const t = ctx.t;
      drawKitchen(r, w, h);
      drawBoard(r);

      // Los pedazos todavia unidos se dibujan como un solo bloque.
      const all = pieces(st, PW, GAP);
      const ps: Piece[] = all.filter((p) => p.separated);
      const rest = all.filter((p) => !p.separated);
      if (rest.length) ps.push({ x: rest[0].x, srcX: rest[0].srcX, w: rest.reduce((a, p) => a + p.w, 0), separated: false });
      // Al completar, los bastones saltan un poco (festejo).
      const hop = (k: number) => (doneAt !== null ? Math.max(0, Math.round(Math.sin(Math.min(1, (t - doneAt - k * 25) / 220) * Math.PI) * 5)) : 0);
      ps.forEach((p, k) => {
        const drop = p.separated ? 2 : 0;
        if (p.separated) r.rect(CX + p.x + 1, PY + PH + drop - 1, p.w, 3, K.woodShadow);
        drawPiece(r, p, CX + p.x, PY + drop - hop(k));
      });
      if (!isDone(st)) {
        // Sombra del ultimo bloque y guia de la proxima linea de corte
        const nx = nextCutX(st, PW, GAP)!;
        for (let y = PY - 3; y < PY + PH + 3; y += 4) r.rect(CX + nx - 1, y, 2, 2, outcome ? C.SLATE : C.RED);
      }

      // Cuchillo: cae en el mismo tick del tap y vuelve a subir.
      let down = 0, kx = CX + (isDone(st) ? chopX : nextCutX(st, PW, GAP)!);
      if (chopAt !== null && t - chopAt < CHOP_MS) {
        down = 1 - (t - chopAt) / CHOP_MS;
        kx = CX + chopX;
      }
      drawKnife(r, kx, Math.round(PY - 8 + down * (PH + 10)));
      if (chopAt !== null && t - chopAt < 90) drawChips(r, CX + chopX, PY + PH, t - chopAt);

      // Progreso: un casillero por corte
      const n = st.need, pw = 9;
      const x0 = Math.round(w / 2 - (n * pw - 2) / 2);
      for (let i = 0; i < n; i++) {
        r.rect(x0 + i * pw, 196, 7, 7, i < st.done ? C.YELLOW : C.INK);
        r.frame(x0 + i * pw - 1, 195, 9, 9, i < st.done ? C.INK : C.SLATE);
      }
      const label = outcome === 'done' ? 'LISTO!' : outcome === 'short' ? 'FALTÓ CORTAR!' : `${st.done}/${st.need}`;
      const col = outcome === 'done' ? C.YELLOW : outcome === 'short' ? C.RED : C.CREAM;
      r.text(label, w / 2, 212, col, { align: 'center', outline: C.INK });
    },

    debug: () => ({ cuts: st.done, need: st.need, outcome, chopAt }),
  };
}

function drawKitchen(r: Renderer, w: number, h: number): void {
  r.rect(0, 0, w, 92, K.tile);
  for (let y = 0; y < 92; y += 16) r.rect(0, y, w, 1, K.tileShadow);
  for (let y = 0; y < 92; y += 16) for (let x = (y / 16) % 2 ? 8 : 0; x < w; x += 16) r.rect(x, y, 1, 16, K.tileShadow);
  r.rect(0, 92, w, h - 92, K.steel);
  r.rect(0, 92, w, 2, K.steelLight);
  r.rect(0, 94, w, 1, K.steelShadow);
  r.rect(0, 190, w, h - 190, K.steelShadow);
  r.rect(0, 190, w, 1, C.INK);
}

function drawBoard(r: Renderer): void {
  const x = 6, y = 104, bw = 148, bh = 80;
  r.rect(x + 2, y + 3, bw, bh, K.steelShadow); // sombra
  r.rect(x, y, bw, bh, K.wood);
  r.frame(x, y, bw, bh, C.INK);
  r.rect(x + 1, y + bh - 4, bw - 2, 3, K.woodShadow); // canto
  // vetas
  for (const [gx, gy, gw] of [[14, 112, 40], [70, 116, 60], [20, 170, 50], [96, 172, 44], [40, 120, 18]] as const) r.rect(gx, gy, gw, 1, K.woodShadow);
  // agujero del mango
  r.ellipse(x + bw - 14, y + 6, 8, 6, K.steelShadow, C.INK);
}

/** Dibuja una rebanada de la papa (recorte de la elipse entre srcX y srcX+w). */
function drawPiece(r: Renderer, p: Piece, x: number, y: number): void {
  const a = p.srcX, b = p.srcX + p.w;
  const span = (j: number): [number, number] => (j < 0 || j >= PH ? [0, 0] : [Math.max(a, SPANS[j * 2]), Math.min(b, SPANS[j * 2 + 1])]);
  const inside = (i: number, j: number) => { const [s0, s1] = span(j); return i >= s0 && i < s1; };
  for (let j = 0; j < PH; j++) {
    const [s0, s1] = span(j);
    for (let i = s0; i < s1; i++) {
      let c: number = j > PH - 9 ? POTATO.shade : POTATO.fill;
      if (j < 8 && i < a + p.w - 3 && ((i + j) & 1) === 0 && j > 2) c = POTATO.light;
      if (p.separated && (i === a || i === b - 1)) c = POTATO.cutFace; // cara del corte
      if (!inside(i - 1, j) || !inside(i + 1, j) || !inside(i, j - 1) || !inside(i, j + 1)) c = C.INK;
      r.pset(x + i - a, y + j, c);
    }
  }
  // "ojos" de la papa en el bloque sin cortar
  if (!p.separated) {
    for (const [ex, ey] of [[30, 12], [62, 20], [88, 10], [16, 22], [100, 22]]) {
      if (ex >= a && ex < b - 2 && inside(ex, ey) && inside(ex + 2, ey)) {
        r.rect(x + ex - a, y + ey, 2, 1, POTATO.eye);
      }
    }
  }
}

function drawKnife(r: Renderer, cx: number, bottom: number): void {
  const bw = 12, bh = 30;
  const x = Math.round(cx - 2), y = bottom - bh;
  // hoja tipo cuchilla: el filo (izquierda) cae justo en la linea de corte
  r.rect(x, y, bw, bh, K.steelLight);
  r.rect(x + bw - 4, y, 4, bh, K.steel);
  r.rect(x, y + bh - 2, bw, 2, C.WHITE);
  r.frame(x - 1, y - 1, bw + 2, bh + 2, C.INK);
  r.rect(x + bw - 4, y + 4, 2, 2, K.steelShadow); // remache
  // mango naranja Kiddo
  r.rect(x + 2, y - 16, 8, 15, C.ORANGE);
  r.rect(x + 7, y - 15, 2, 13, C.ORANGE_DARK);
  r.frame(x + 1, y - 17, 10, 17, C.INK);
}

function drawChips(r: Renderer, x: number, y: number, dt: number): void {
  const s = Math.floor(dt / 30) + 1;
  for (let i = 0; i < 4; i++) {
    const dx = (i < 2 ? -1 : 1) * (3 + i * 2) * s / 2;
    r.rect(x + dx, y - 6 - s * 2 + (i % 2) * 3, 2, 2, C.WHITE);
  }
}

const mod: MicrogameModule = { meta, create };
export default mod;
