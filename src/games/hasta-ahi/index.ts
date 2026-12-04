// Hasta ahí (M07). Logica en ./logic.ts (mantener = llena a flujo constante;
// soltar dentro de la banda gana; al 100 % rebalsa).
// Graficos por id (assets/graphics/games/hasta-ahi/manifest.json): fondo, maquina,
// vaso-atras, vaso-mascara, vaso-frente, liquido y espuma (texturas). Por codigo:
// superficie que ondula, espuma que crece y baja, burbujas, chorro, salpicadura,
// linea objetivo, rebalse y destellos.
import type { Renderer } from '../../engine/fb';
import { C } from '../../engine/palette';
import type { InputFrame } from '../../engine/input';
import type { Microgame, MicrogameCtx, MicrogameModule } from '../../engine/types';
import { gfx } from '../../assets/gfx';
import { display } from '../../assets/fonts';
import { FillOutcome, GLASS, Glass, TARGET, innerHalf, levelY, outerHalf } from './logic';
import './placeholders';

const B1 = 16;
const COLA = { body: B1 + 10, dark: B1 + 11, lit: B1 + 9, bright: B1 + 8, bubble: B1 + 7 };
const FOAM_MAX = 4; // px de espuma arriba de la superficie mientras se sirve
const FOAM_REST = 1.2; // lo que queda al rato de soltar
const TRAY_Y = 200;

export const meta = {
  id: 'hasta-ahi',
  title: 'Hasta ahí',
  verb: 'LLENÁ!',
  gesture: 'hold-release',
  beats: 8,
  timeoutResult: 'lose',
} as const;

export function create(ctx: MicrogameCtx): Microgame {
  const glass = new Glass(ctx.speed, ctx.msPerBeat);
  let endT: number | null = null;
  let endFoam = 0;
  let pourLoop = false; // lo que se le pidio al sonido (para tests)
  const setPour = (on: boolean) => {
    if (on === pourLoop) return;
    pourLoop = on;
    ctx.loop('pour', on);
  };

  /** Espuma (px) en el momento t: crece al servir, baja al soltar. */
  const foamAt = (t: number): number => {
    if (glass.pressT === null) return 0;
    const pour = (to: number) => Math.min(FOAM_MAX, 1 + (to - glass.pressT!) / 110);
    if (endT === null) return pour(t);
    if (glass.outcome === 'spill') return FOAM_MAX + 2;
    const k = Math.max(0, 1 - (t - endT) / 700);
    return FOAM_REST + (endFoam - FOAM_REST) * k;
  };
  /** Amplitud de la ola: constante mientras cae el chorro, se calma al soltar. */
  const waveAt = (t: number): number => {
    if (glass.holding) return 1;
    if (endT === null) return 0;
    return 1.5 * Math.max(0, 1 - (t - endT) / 600);
  };

  const finish = (o: FillOutcome) => {
    endFoam = foamAt(ctx.t);
    endT = ctx.t;
    setPour(false);
    ctx.sfx(o === 'ok' ? 'win' : 'lose');
    ctx.resolve(o === 'ok' ? 'win' : 'lose', glass.bonus01);
  };

  return {
    update(input: InputFrame) {
      if (glass.outcome) return;
      for (const e of input.events) {
        if (e.type === 'press') {
          if (e.x < 0 || e.y < 0 || e.x >= ctx.stage.w || e.y >= ctx.stage.h) continue;
          const was = glass.holding;
          glass.press(ctx.t);
          if (!was && glass.holding) {
            ctx.sfx('press');
            setPour(true);
          }
        } else if (e.type === 'release') {
          const o = glass.release(ctx.t);
          if (o) return finish(o);
        }
      }
      const o = glass.tick(ctx.t);
      if (o) return finish(o);
      if (ctx.t >= ctx.totalMs) finish(glass.timeout());
    },

    render(r: Renderer) {
      const t = ctx.t;
      const res = ctx.result;
      const pouring = glass.holding;
      const level = glass.outcome ? glass.level : pouring ? glass.levelAt(t) : 0;
      const [lo, hi] = glass.band;
      const [px, py] = gfx.point('hasta-ahi/maquina', 'pico');
      const nozzle = { x: 80 + px, y: py };

      r.img(gfx.get('hasta-ahi/fondo'), 0, 0, { frame: res === 'win' ? 1 : res === 'lose' ? 2 : 0 });
      r.img(gfx.get('hasta-ahi/maquina'), 80, 0, { frame: pouring ? 1 : 0 });
      r.img(gfx.get('hasta-ahi/vaso-atras'), GLASS.cx, GLASS.rimY);
      if (level > 0 || pouring) drawLiquid(r, level, t, foamAt(t), waveAt(t), pouring, nozzle.x);
      // chorro: mientras se mantiene; al soltar, la cola del chorro termina de caer
      const surf = Math.round(levelY(level) - innerHalf(levelY(level)) * GLASS.ellipse);
      if (pouring) drawStream(r, nozzle.x, nozzle.y, surf, t);
      else if (endT !== null && glass.outcome !== 'spill') drawStream(r, nozzle.x, Math.round(nozzle.y + (t - endT) * 0.8), surf, t);
      r.img(gfx.get('hasta-ahi/vaso-frente'), GLASS.cx, GLASS.rimY);

      const state = !pouring ? 'idle' : level > hi ? 'late' : level >= lo ? 'hot' : 'idle';
      if (glass.outcome !== 'spill') drawTarget(r, lo, hi, state, t);
      if (glass.outcome === 'spill') drawSpill(r, t - (endT ?? t), t);
      if (glass.outcome === 'ok') drawShine(r, levelY(level), t - (endT ?? t));

      if (res) {
        const word = { ok: 'Justo!', spill: 'Rebalsó!', short: 'Faltó', over: 'Te pasaste', timeout: 'Tiempo!' }[glass.outcome ?? 'timeout'];
        r.text(word, 80, 14, res === 'win' ? C.WHITE : C.CREAM, { align: 'center', outline: C.INK, font: display.at(20), maxW: 140 });
      } else if (t > ctx.msPerBeat || pouring) {
        const f = display.at(16);
        if (!pouring) r.text('Mantené apretado', 80, 214, C.CREAM, { align: 'center', outline: C.INK, font: f });
        else if (state === 'hot') r.text('Soltá!', 80, 214, Math.floor(t / 90) % 2 ? C.YELLOW : C.WHITE, { align: 'center', outline: C.INK, font: f });
        else if (state === 'late') r.text('Soltá ya!', 80, 214, C.RED, { align: 'center', outline: C.INK, font: f });
      }
    },

    debug: () => ({
      level: glass.outcome ? glass.level : glass.levelAt(ctx.t),
      holding: glass.holding,
      bandMin: glass.band[0],
      bandMax: glass.band[1],
      target: TARGET,
      outcome: glass.outcome,
      bonus01: glass.bonus01,
      foam: Math.round(foamAt(ctx.t) * 10) / 10,
      pourLoop,
    }),
  };
}

/**
 * Gaseosa dentro del vaso (recortada por vaso-mascara): cuerpo con textura que
 * sube, volumen (costados y fondo mas oscuros), superficie en elipse que ondula,
 * espuma, burbujas y salpicadura donde pega el chorro.
 */
function drawLiquid(r: Renderer, level: number, t: number, foam: number, amp: number, pouring: boolean, nozzleX: number): void {
  const liq = gfx.get('hasta-ahi/liquido'), esp = gfx.get('hasta-ahi/espuma');
  r.pushMask({ image: gfx.get('hasta-ahi/vaso-mascara'), x: GLASS.cx, y: GLASS.rimY });
  const sy = levelY(level);
  const hw = innerHalf(sy), eh = hw * GLASS.ellipse;
  const bottom = Math.ceil(GLASS.floorY + innerHalf(GLASS.floorY) * GLASS.ellipse) + 1;
  const scroll = Math.floor(t / 45);
  for (let x = Math.floor(GLASS.cx - hw); x < Math.ceil(GLASS.cx + hw); x++) {
    const dx = (x + 0.5 - GLASS.cx) / hw;
    const e = eh * Math.sqrt(Math.max(0, 1 - dx * dx));
    const wv = amp * Math.sin(x * 0.55 + t * 0.021) + (pouring && Math.abs(x + 0.5 - nozzleX) < 4 ? 1 : 0);
    const top = Math.round(sy - e + wv), front = Math.round(sy + e + wv);
    if (bottom - top <= 0) continue;
    // cuerpo (textura en mosaico que sube) + volumen
    r.imgRect(liq, 0, 0, 0, 32, 32, x, top, 1, bottom - top, x, top + scroll);
    const side = 1 - Math.abs(dx);
    if (side < 0.3) r.dither(x, front, 1, bottom - front, COLA.dark, side < 0.15 ? 11 : 6);
    const deep = Math.round(front + (bottom - front) * 0.55);
    r.dither(x, deep, 1, bottom - deep, COLA.dark, 7);
    if (side > 0.55 && side < 0.75) r.dither(x, front + 2, 1, Math.min(10, bottom - front - 2), COLA.lit, 5); // luz que atraviesa
    // superficie (cara de arriba) y menisco claro en el borde de adelante
    r.rect(x, top, 1, front - top + 1, COLA.lit);
    if (side > 0.2) r.dither(x, top, 1, front - top, COLA.bright, 6);
    // espuma: tapa la superficie y asoma arriba; en los bordes siempre queda un anillo
    const ring = Math.abs(dx) > 0.84;
    const fh = foam * (0.7 + 0.3 * Math.sin(x * 1.7 + 0.5));
    if (foam > 0.4 || ring) {
      const fTop = Math.round(top - (ring ? Math.max(fh, 1.5) : fh));
      const fBot = foam > 1.6 || ring ? front : top + 1;
      r.imgRect(esp, 0, 0, 0, 32, 8, x, fTop, 1, fBot - fTop + 1, x, fTop + (pouring ? scroll : 0));
      r.pset(x, fTop - 1, C.WHITE);
    }
    r.pset(x, front + 1, COLA.bright);
  }
  // burbujas que suben (mas, y cerca del chorro, mientras se sirve)
  const span = bottom - 3 - (sy + eh);
  if (span > 3) {
    const n = pouring ? 16 : 8;
    for (let i = 0; i < n; i++) {
      const ph = (t * (0.02 + (i % 3) * 0.012) + i * 23.7) % span;
      const by = bottom - 3 - ph;
      const w = Math.max(1, Math.floor(2 * innerHalf(by) - 8));
      const bx = i >= 8 ? nozzleX - 4 + ((i * 5) % 9) : Math.round(GLASS.cx - innerHalf(by) + 4 + ((i * 37) % w));
      const wob = Math.round(Math.sin((by + i * 3) * 0.4));
      r.pset(bx + wob, by, COLA.bubble);
      if (i % 3 === 0) r.pset(bx + wob, by - 1, C.CREAM);
    }
  }
  // salpicadura donde pega el chorro
  if (pouring) {
    for (let i = 0; i < 5; i++) {
      const ph = (t / 170 + i * 0.21) % 1, dir = i % 2 ? 1 : -1;
      const x = nozzleX + dir * (2 + ph * (5 + i * 2));
      const y = sy - eh - Math.sin(ph * Math.PI) * (4 + i * 1.5);
      r.rect(x, y, i < 2 ? 2 : 1, 1, i < 3 ? C.CREAM : COLA.bright);
    }
  }
  r.popMask();
}

/** Chorro de gaseosa desde el pico hasta la superficie (ondula y lleva burbujitas). */
function drawStream(r: Renderer, x: number, fromY: number, toY: number, t: number): void {
  for (let y = fromY; y < toY; y++) {
    const X = x - 2 + Math.round(Math.sin(y * 0.3 - t * 0.035) * 0.7);
    r.pset(X - 1, y, C.INK);
    r.rect(X, y, 4, 1, COLA.body);
    r.pset(X, y, COLA.bright);
    r.pset(X + 3, y, COLA.dark);
    r.pset(X + 4, y, C.INK);
    if ((y + Math.floor(t * 0.25)) % 7 === 0) r.pset(X + 1 + (y & 1), y, COLA.bubble);
  }
}

/**
 * Linea objetivo: punteada blanca sobre el frente del vaso (curva como la boca:
 * cuando el borde del liquido la toca, esta justo) + marcas a los costados que
 * abarcan la banda valida. Se encienden mientras el nivel esta en la banda.
 */
function drawTarget(r: Renderer, lo: number, hi: number, state: 'idle' | 'hot' | 'late', t: number): void {
  const yT = levelY(TARGET);
  const hw = innerHalf(yT), eh = hw * GLASS.ellipse;
  const x0 = Math.ceil(GLASS.cx - hw) + 1, x1 = Math.floor(GLASS.cx + hw) - 1;
  for (let x = x0; x < x1; x++) {
    if ((x - x0) % 7 >= 5) continue;
    const dx = (x + 0.5 - GLASS.cx) / hw;
    const y = Math.round(yT + eh * Math.sqrt(Math.max(0, 1 - dx * dx)));
    r.pset(x, y - 2, C.INK);
    r.rect(x, y - 1, 1, 2, C.WHITE);
    r.pset(x, y + 1, C.INK);
  }
  const col = state === 'hot' ? (Math.floor(t / 90) % 2 ? C.GREEN : C.WHITE) : state === 'late' ? C.RED : C.YELLOW;
  const yHi = Math.round(levelY(hi)), yLo = Math.round(levelY(lo)), yt = Math.round(yT);
  for (const side of [-1, 1]) {
    const xw = Math.round(GLASS.cx + side * (outerHalf(yT) + 3)); // apenas afuera de la pared
    // corchete que abarca la banda
    const bx = side < 0 ? xw - 3 : xw + 1;
    r.rect(bx - 1, yHi - 1, 4, yLo - yHi + 3, C.INK);
    r.rect(bx, yHi, 2, yLo - yHi + 1, col);
    // flecha al nivel ideal, afuera del corchete y apuntando al vaso
    for (let i = 0; i < 4; i++) {
      const x = side < 0 ? bx - 2 - i : bx + 3 + i;
      r.rect(x, yt - i - 1, 1, 2 * i + 3, C.INK);
      if (i < 3) r.rect(x, yt - i, 1, 2 * i + 1, C.WHITE);
    }
  }
}

/** Rebalse: espuma que desborda la boca, gaseosa que chorrea por afuera y charco en la rejilla. */
function drawSpill(r: Renderer, dt: number, t: number): void {
  const esp = gfx.get('hasta-ahi/espuma');
  const R = GLASS.rimW / 2, e = R * GLASS.ellipse;
  // gaseosa chorreando por los costados
  const len = Math.min(TRAY_Y - GLASS.rimY + 2, Math.round(dt / 3));
  for (const side of [-1, 1]) {
    for (let k = 0; k < len; k++) {
      const y = GLASS.rimY + k;
      const x = Math.round(GLASS.cx + side * (outerHalf(Math.min(y, GLASS.baseY)) + 1));
      const X = side < 0 ? x - 3 : x;
      r.rect(X - 1, y, 5, 1, C.INK);
      r.rect(X, y, 3, 1, COLA.body);
      r.pset(side < 0 ? X : X + 2, y, COLA.bubble);
      if ((k + Math.floor(t / 40)) % 9 < 2) r.rect(X, y, 3, 1, C.CREAM); // espuma que baja
    }
  }
  if (len >= TRAY_Y - GLASS.rimY) {
    const pw = Math.min(124, 76 + Math.round((dt - 300) / 6));
    r.ellipse(GLASS.cx - pw / 2 - 1, TRAY_Y - 3, pw + 2, 9, C.INK);
    r.ellipse(GLASS.cx - pw / 2, TRAY_Y - 2, pw, 7, COLA.body);
    r.rect(GLASS.cx - pw / 4, TRAY_Y - 1, pw / 3, 1, COLA.bright);
  }
  // copete de espuma arriba de la boca
  for (let x = Math.round(GLASS.cx - R); x < GLASS.cx + R; x++) {
    const dx = (x + 0.5 - GLASS.cx) / R;
    const a = e * Math.sqrt(Math.max(0, 1 - dx * dx));
    const bump = 3 + Math.round(2 * Math.abs(Math.sin(x * 0.7 + t * 0.01)) + 3 * (1 - dx * dx));
    const top = Math.round(GLASS.rimY - a - bump), bot = Math.round(GLASS.rimY + a);
    r.pset(x, top - 1, C.INK);
    r.imgRect(esp, 0, 0, 0, 32, 8, x, top, 1, bot - top + 1, x, top);
  }
}

/** Destellos alrededor del vaso servido a punto. */
function drawShine(r: Renderer, surfaceY: number, dt: number): void {
  const f = Math.floor(dt / 100) % 2;
  const pts: [number, number][] = [[GLASS.cx - 48, surfaceY - 8], [GLASS.cx + 46, surfaceY - 14], [GLASS.cx + 40, GLASS.floorY - 22], [GLASS.cx - 42, GLASS.floorY - 34]];
  pts.forEach(([x, y], i) => {
    const s = (i + f) % 2 ? 2 : 4;
    r.rect(x - s - 1, y - 1, 2 * s + 3, 3, C.INK);
    r.rect(x - 1, y - s - 1, 3, 2 * s + 3, C.INK);
    r.rect(x - s, y, 2 * s + 1, 1, C.YELLOW_LIGHT);
    r.rect(x, y - s, 1, 2 * s + 1, C.YELLOW_LIGHT);
  });
}

const mod: MicrogameModule = { meta, create };
export default mod;
