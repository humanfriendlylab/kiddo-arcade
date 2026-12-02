// Envuelta y lista (M04) - GREYBOX.
// Burger sobre papel abierto con 3 solapas. La solapa activa parpadea con una
// flecha que indica el swipe. Cerradas las 3 aparece el paquete con sello.
import type { Renderer } from '../../engine/fb';
import { C } from '../../engine/palette';
import type { Dir, InputFrame } from '../../engine/input';
import type { Microgame, MicrogameCtx, MicrogameModule } from '../../engine/types';
import { FLAPS, Flap, timeBonus, Wrap } from './logic';

const B1 = 16; // banco carne-pan
const B2 = 32; // banco cocina
const BUN = { light: B1 + 12, base: B1 + 13, shade: B1 + 14, cheese: B1 + 15, patty: B1 + 9 };
const WOOD = { base: B2 + 14, shade: B2 + 15 };

// Papel: centro + 3 solapas de 36 px que se pliegan sobre el centro.
const P = { x: 44, y: 84, w: 72, h: 72 };
const E = 36; // largo de cada solapa
const FOLD_MS = 160;
const WRONG_MS = 320;
const SEAL_MS = 140;
const CELL = 6; // damero del papel por fuera

export const meta = {
  id: 'envuelta',
  title: 'Envuelta y lista',
  verb: 'ENVOLVÉ!',
  gesture: 'swipe',
  beats: 8,
  timeoutResult: 'lose',
} as const;

type Outcome = 'wrapped' | 'timeout';

export function create(ctx: MicrogameCtx): Microgame {
  const wrap = new Wrap();
  let outcome: Outcome | null = null;

  return {
    update(input: InputFrame) {
      if (outcome) return;
      for (const e of input.events) {
        if (e.type !== 'swipe') continue;
        const res = wrap.swipe(e.dir, ctx.t);
        if (res === 'wrong') ctx.sfx('wrong');
        else if (res === 'advance') ctx.sfx('fold');
        else if (res === 'done') {
          outcome = 'wrapped';
          ctx.sfx('win');
          ctx.resolve('win', timeBonus(ctx.t, ctx.totalMs));
          return;
        }
      }
      if (ctx.t >= ctx.totalMs) {
        outcome = 'timeout';
        ctx.sfx('lose');
        ctx.resolve('lose', 0);
      }
    },

    render(r: Renderer) {
      const { w, h } = ctx.stage;
      const t = ctx.t;
      drawTable(r, w, h);
      drawPaperShadow(r, wrap.step);
      const wrongOn = wrap.lastWrongAt !== null && t - wrap.lastWrongAt < WRONG_MS && !outcome;
      const shake = wrongOn ? (Math.floor(t / 40) % 2 ? 2 : -2) : 0;
      const blink = Math.floor(t / 130) % 2 === 0;

      // Solapas abiertas (cara interna, crema). La activa brilla.
      FLAPS.forEach((f, i) => {
        if (i < wrap.step) return;
        const active = i === wrap.step && !outcome;
        const rc = openRect(f);
        if (active) rc.x += shake;
        r.rect(rc.x, rc.y, rc.w, rc.h, active && blink ? C.YELLOW_LIGHT : C.CREAM);
        r.frame(rc.x, rc.y, rc.w, rc.h, C.INK);
        if (active) r.frame(rc.x + 1, rc.y + 1, rc.w - 2, rc.h - 2, wrongOn ? C.RED : C.YELLOW);
      });

      // Centro del papel + burger
      r.rect(P.x, P.y, P.w, P.h, C.CREAM);
      r.frame(P.x, P.y, P.w, P.h, C.INK);
      foldLines(r);
      drawBurger(r, P.x + P.w / 2, P.y + P.h / 2);

      // Solapas cerradas o plegandose (en orden: las ultimas quedan arriba)
      for (let i = 0; i < wrap.step; i++) {
        const p = Math.min(1, (t - wrap.closedAt[i]) / FOLD_MS);
        drawFold(r, FLAPS[i], p);
      }

      // Paquete cerrado con sello
      if (wrap.done) {
        const dt = t - wrap.closedAt[wrap.closedAt.length - 1];
        if (dt >= FOLD_MS) drawSeal(r, P.x + P.w / 2, P.y + P.h / 2, Math.min(1, (dt - FOLD_MS) / SEAL_MS), t);
      }

      // Flecha sobre la solapa activa
      const active = wrap.active;
      if (active && !outcome) {
        const c = arrowCenter(active);
        const bob = [0, 1, 2, 3, 2, 1][Math.floor(t / 60) % 6];
        const dir = wrap.expected!;
        const [dx, dy] = dirVec(dir);
        drawArrow(r, c.x + dx * bob + shake, c.y + dy * bob, dir, wrongOn ? C.RED : C.ORANGE);
      }

      // Progreso: 3 casillas
      for (let i = 0; i < 3; i++) {
        const x = w / 2 - 16 + i * 12;
        r.rect(x, 224, 8, 8, i < wrap.step ? C.GREEN : C.SLATE);
        r.frame(x - 1, 223, 10, 10, C.INK);
      }

      let label: string, col: number;
      if (outcome === 'wrapped') { label = 'LISTA!'; col = C.YELLOW; }
      else if (outcome === 'timeout') { label = 'SE ENFRIÓ'; col = C.RED; }
      else if (wrongOn) { label = 'ASÍ NO!'; col = C.RED; }
      else {
        label = ['DESLIZÁ A LA DERECHA', 'DESLIZÁ A LA IZQUIERDA', 'DESLIZÁ PARA ARRIBA'][wrap.step];
        col = C.CREAM;
      }
      r.text(label, w / 2, 206, col, { align: 'center', outline: C.INK });
    },

    debug: () => ({
      step: wrap.step,
      active: wrap.active,
      expected: wrap.expected,
      wrongs: wrap.wrongs,
      outcome,
    }),
  };
}

function openRect(f: Flap): { x: number; y: number; w: number; h: number } {
  if (f === 'left') return { x: P.x - E, y: P.y, w: E + 1, h: P.h };
  if (f === 'right') return { x: P.x + P.w - 1, y: P.y, w: E + 1, h: P.h };
  return { x: P.x, y: P.y + P.h - 1, w: P.w, h: E + 1 };
}

function arrowCenter(f: Flap): { x: number; y: number } {
  if (f === 'left') return { x: P.x - E / 2 - 4, y: P.y + P.h / 2 };
  if (f === 'right') return { x: P.x + P.w + E / 2 + 4, y: P.y + P.h / 2 };
  return { x: P.x + P.w / 2, y: P.y + P.h + E / 2 + 4 };
}

function dirVec(d: Dir): [number, number] {
  return d === 'right' ? [1, 0] : d === 'left' ? [-1, 0] : d === 'up' ? [0, -1] : [0, 1];
}

function drawTable(r: Renderer, w: number, h: number): void {
  r.rect(0, 0, w, h, WOOD.base);
  for (let y = 18; y < h; y += 24) {
    r.rect(0, y, w, 1, WOOD.shade);
    r.dither(0, y + 1, w, 3, WOOD.shade, 4);
  }
}

/** Sombra del papel sobre la mesa: centro + solapas todavia abiertas. */
function drawPaperShadow(r: Renderer, step: number): void {
  r.dither(P.x + 3, P.y + 3, P.w, P.h, WOOD.shade, 8);
  FLAPS.forEach((f, i) => {
    if (i < step) return;
    const rc = openRect(f);
    r.dither(rc.x + 3, rc.y + 3, rc.w, rc.h, WOOD.shade, 8);
  });
}

function foldLines(r: Renderer): void {
  for (let i = 2; i < P.h - 2; i += 4) {
    r.pset(P.x, P.y + i, C.SLATE);
    r.pset(P.x + P.w - 1, P.y + i, C.SLATE);
  }
  for (let i = 2; i < P.w - 2; i += 4) r.pset(P.x + i, P.y + P.h - 1, C.SLATE);
}

/** Cara externa del papel: damero naranja/crema anclado a la grilla del escenario. */
function checker(r: Renderer, x: number, y: number, w: number, h: number): void {
  if (w <= 0 || h <= 0) return;
  r.rect(x, y, w, h, C.CREAM);
  const x1 = x + w, y1 = y + h;
  for (let cy = Math.floor(y / CELL) * CELL; cy < y1; cy += CELL)
    for (let cx = Math.floor(x / CELL) * CELL; cx < x1; cx += CELL) {
      if (((cx / CELL + cy / CELL) & 1) !== 0) continue;
      const ax = Math.max(x, cx), ay = Math.max(y, cy);
      r.rect(ax, ay, Math.min(x1, cx + CELL) - ax, Math.min(y1, cy + CELL) - ay, C.ORANGE);
    }
  r.frame(x, y, w, h, C.INK);
}

/** Solapa plegandose (p 0..1): primero se achica hacia el pliegue mostrando la cara interna, despues se abre del otro lado con el damero. */
function drawFold(r: Renderer, f: Flap, p: number): void {
  const first = p < 0.5;
  const ext = Math.max(1, Math.round(E * (first ? 1 - 2 * p : 2 * p - 1)));
  let x: number, y: number, w: number, h: number;
  if (f === 'left') {
    y = P.y; h = P.h; w = ext + 1;
    x = first ? P.x - ext : P.x;
  } else if (f === 'right') {
    y = P.y; h = P.h; w = ext + 1;
    x = first ? P.x + P.w - 1 : P.x + P.w - 1 - ext;
  } else {
    x = P.x; w = P.w; h = ext + 1;
    y = first ? P.y + P.h - 1 : P.y + P.h - 1 - ext;
  }
  if (first) {
    r.rect(x, y, w, h, C.CREAM);
    r.frame(x, y, w, h, C.INK);
  } else {
    checker(r, x, y, w, h);
    // canto del pliegue
    if (f === 'left') r.rect(x + w - 2, y + 1, 1, h - 2, C.ORANGE_DARK);
    if (f === 'right') r.rect(x + 1, y + 1, 1, h - 2, C.ORANGE_DARK);
    if (f === 'bottom') r.rect(x + 1, y + 1, w - 2, 1, C.ORANGE_DARK);
  }
}

function drawBurger(r: Renderer, cx: number, cy: number): void {
  r.ellipse(cx - 27, cy - 27, 54, 54, BUN.patty, C.INK);
  r.rect(cx - 20, cy - 20, 40, 40, BUN.cheese);
  r.frame(cx - 20, cy - 20, 40, 40, C.INK);
  r.ellipse(cx - 23, cy - 23, 46, 46, BUN.base, C.INK);
  r.dither(cx - 16, cy - 18, 20, 12, BUN.light, 10, cx, cy);
  r.dither(cx - 2, cy + 8, 20, 10, BUN.shade, 6, cx, cy);
  const seeds: [number, number][] = [[-10, -8], [4, -12], [10, -2], [-4, 2], [-12, 8], [6, 10], [14, 6], [-2, -16]];
  for (const [sx, sy] of seeds) r.rect(cx + sx, cy + sy, 3, 2, C.CREAM);
}

function drawSeal(r: Renderer, cx: number, cy: number, p: number, t: number): void {
  // Sello que cae y se estampa (grande -> 24 px)
  const s = Math.round(24 + (1 - p) * 14);
  r.ellipse(cx - s / 2, cy - s / 2, s, s, C.BLUE, C.INK);
  r.ellipse(cx - s / 2 + 3, cy - s / 2 + 3, s - 6, s - 6, C.BLUE_MID, C.YELLOW);
  r.text('K', cx + 1, cy - 3, C.WHITE, { align: 'center' });
  if (p >= 1 && Math.floor(t / 110) % 2 === 0) {
    for (const [dx, dy] of [[-22, -18], [22, -16], [-20, 18], [20, 20]]) {
      r.rect(cx + dx - 2, cy + dy, 5, 1, C.YELLOW_LIGHT);
      r.rect(cx + dx, cy + dy - 2, 1, 5, C.YELLOW_LIGHT);
    }
  }
}

/** Flecha gruesa con contorno de tinta. (x,y) = centro. */
function drawArrow(r: Renderer, x: number, y: number, dir: Dir, col: number): void {
  // Forma base apuntando a la derecha: cuerpo 14x6 + punta de 8 columnas.
  const parts: [number, number, number, number][] = [[-12, -3, 14, 6]];
  for (let i = 0; i < 8; i++) parts.push([2 + i, -7 + i, 1, 14 - 2 * i]);
  const tf = ([px, py, pw, ph]: [number, number, number, number]): [number, number, number, number] => {
    if (dir === 'right') return [px, py, pw, ph];
    if (dir === 'left') return [-px - pw, py, pw, ph];
    if (dir === 'up') return [py, -px - pw, ph, pw];
    return [py, px, ph, pw];
  };
  const rects = parts.map(tf);
  for (const [px, py, pw, ph] of rects) r.rect(x + px - 1, y + py - 1, pw + 2, ph + 2, C.INK);
  for (const [px, py, pw, ph] of rects) r.rect(x + px, y + py, pw, ph, col);
}

const mod: MicrogameModule = { meta, create };
export default mod;
