// En su punto (M08). Reglas en ./logic.ts.
// Freidora vista de 3/4. La canasta cuelga sobre el aceite con papas crudas:
// swipe hacia abajo la hunde (salpicadura, espuma) y empiezan a fritarse; swipe
// hacia arriba la saca (escurre y gotea) y se juzga como estan en ese momento.
// Sin medidor ni cartel: se lee en las papas (5 estados) y en el aceite (espuma
// fuerte al principio, se calma al dorarse, humo si se pasan).
// Capas por id: fondo, freidora(atras), aceite, canasta(atras), papas,
// canasta(frente), aceite sobre la parte hundida, freidora(frente), canasta(mango).
// Efectos por codigo: espuma y burbujas, salpicadura, goteo, humo, temblor.
import { display } from '../../assets/fonts';
import { gfx } from '../../assets/gfx';
import { hash2 } from '../../engine/bake';
import type { Renderer } from '../../engine/fb';
import type { InputFrame } from '../../engine/input';
import { C } from '../../engine/palette';
import type { Microgame, MicrogameCtx, MicrogameModule } from '../../engine/types';
import {
  bubbles, DROP_MS, Fryer, fryState, judge, look, makePlan, resultLabel, smoke, timeoutOutcome,
  type FryState, type Outcome,
} from './logic';
import './placeholders';

const B2 = 32;
const OILC = { light: B2 + 10, mid: B2 + 9, smoke: B2 + 11 };

// --- Encuadre (escenario 160x240). Ningun valor sale del tamaño de una imagen.
const BX = 80; // centro de la canasta
const RIM_UP = 92; // borde frontal de la canasta colgando
const RIM_DOWN = 142; // borde frontal con la canasta hundida
const LIFT_TOP = RIM_UP - 4; // al sacarla sube un poco mas
const BODY = 40; // alto del frente de la canasta
const FLOOR = 13; // base de la pila de papas, desde el borde frontal
const WATER = 150; // linea de flotacion: abajo de esto la canasta queda bajo el aceite
const OIL = { x: 12, y: 120, w: 136, h: 38 };
const FRYER_Y = 112;
const SETTLE_MS = 200;
const LIFT_MS = 200;
const DRAIN_MS = 420;
const WRONG_MS = 220;
const SPLASH_MS = 460;

export const meta = {
  id: 'en-su-punto',
  title: 'En su punto',
  verb: 'FREÍLAS!',
  gesture: 'swipe',
  beats: 8,
  timeoutResult: 'lose',
} as const;

export function create(ctx: MicrogameCtx): Microgame {
  const plan = makePlan(ctx.rng, ctx.speed, ctx.msPerBeat);
  const fry = new Fryer(plan);
  let outcome: Outcome | null = null;
  let judged: FryState | null = null;
  let frying = false;
  let held = false;
  let drag = 0; // el dedo arrastra la canasta unos px antes de que salga el swipe
  let dragAtLower = 0;

  const finish = (o: Outcome, bonus: number) => {
    outcome = o;
    judged = fryState(fry.cookMs(ctx.t), plan);
    if (frying) ctx.loop('fry', false);
    frying = false;
    ctx.sfx(o === 'golden' ? 'win' : 'lose');
    ctx.resolve(o === 'golden' ? 'win' : 'lose', bonus);
  };

  /** Borde frontal de la canasta (y) en el instante t. */
  const rimY = (t: number): number => {
    if (fry.lowerAt === null) {
      const bob = ctx.beat % 1 < 0.5 ? 0 : 1; // cuelga y se mece al beat
      return RIM_UP + bob + Math.max(0, drag);
    }
    const dl = t - fry.lowerAt;
    if (fry.liftAt === null) {
      if (dl < DROP_MS) {
        const p = dl / DROP_MS;
        return RIM_UP + dragAtLower + (RIM_DOWN - RIM_UP - dragAtLower) * p * p; // cae acelerando
      }
      const ds = dl - DROP_MS;
      if (ds < SETTLE_MS) return RIM_DOWN + Math.round(4 * Math.sin((Math.PI * ds) / (SETTLE_MS * 0.6)) * (1 - ds / SETTLE_MS)); // rebote
      const boil = bubbles(fry.cookMs(t), plan) > 0.45 && Math.floor(t / 50) % 2 ? 1 : 0; // tiembla con el hervor
      return RIM_DOWN + boil + Math.min(0, drag);
    }
    const du = t - fry.liftAt;
    const from = RIM_DOWN + Math.min(0, drag);
    if (du < LIFT_MS) {
      const p = du / LIFT_MS;
      return from + (LIFT_TOP - from) * (1 - (1 - p) * (1 - p));
    }
    const dd = du - LIFT_MS;
    if (dd < DRAIN_MS) return LIFT_TOP + Math.round(2.4 * Math.sin((dd / DRAIN_MS) * Math.PI * 6) * (1 - dd / DRAIN_MS)); // escurre
    return LIFT_TOP;
  };

  return {
    update(input: InputFrame) {
      if (outcome) return;
      held = input.pointer.down;
      drag = held ? Math.max(-6, Math.min(6, (input.pointer.y - input.pointer.downY) * 0.5)) : 0;
      for (const e of input.events) {
        if (e.type !== 'swipe') continue;
        const before = drag;
        const res = fry.swipe(e.dir, ctx.t);
        if (res === 'wrong') ctx.sfx('wrong');
        else if (res === 'lower') dragAtLower = Math.max(0, before);
        else if (res === 'lift') {
          const j = judge(fry.cookMs(ctx.t), plan);
          finish(j.kind, j.bonus01);
          return;
        }
      }
      if (fry.basket === 'down') {
        if (!frying && ctx.t >= fry.lowerAt! + DROP_MS) {
          ctx.loop('fry', true);
          frying = true;
        }
        if (fry.cookMs(ctx.t) >= plan.charAt) return finish('burnt', 0); // carbonizadas
      }
      if (ctx.t >= ctx.totalMs) finish(timeoutOutcome(fry, ctx.t), 0);
    },

    render(r: Renderer) {
      const t = ctx.t;
      const res = ctx.result;
      const cook = fry.cookMs(t);
      const oilFrame = Math.floor(t / 240) % 2;
      const aceite = gfx.get('en-su-punto/aceite');
      const canasta = gfx.get('en-su-punto/canasta');
      const papas = gfx.get('en-su-punto/papas');

      r.img(gfx.get('en-su-punto/fondo'), 0, 0, { frame: res === 'win' ? 1 : res === 'lose' ? 2 : 0 });
      r.img(gfx.get('en-su-punto/freidora'), 0, FRYER_Y, { frame: 0 });
      r.img(aceite, OIL.x, OIL.y, { frame: oilFrame });

      // canasta (con sacudida si el gesto no corresponde)
      const lw = fry.lastWrong;
      const wob = lw && t - lw.t < WRONG_MS && !res ? (Math.floor(t / 36) % 2 ? 2 : -2) : 0;
      const bx = BX + wob, by = Math.round(rimY(t));
      const submerged = fry.lowerAt !== null && (fry.liftAt === null || t - fry.liftAt < LIFT_MS * 0.6) && t - fry.lowerAt >= DROP_MS * 0.7;
      if (submerged) drawRipples(r, t, by);
      r.img(canasta, bx, by, { frame: 0 });
      const lk = look(cook, plan);
      r.img(papas, bx, by + FLOOR, { frame: lk.frame });
      if (lk.mix > 0) r.img(papas, bx, by + FLOOR, { frame: lk.next, opacity: lk.mix });
      r.img(canasta, bx, by, { frame: 1 });
      // la parte hundida se ve a traves del aceite
      if (by + BODY > WATER) {
        r.pushMask({ rect: [OIL.x, WATER, OIL.w, OIL.y + OIL.h - WATER] });
        r.img(aceite, OIL.x, OIL.y, { frame: oilFrame, opacity: 0.8 });
        r.popMask();
      }
      // espuma y burbujas: fuerte al entrar, se calma al dorarse
      let lvl = 0.05;
      if (fry.lowerAt !== null && t - fry.lowerAt >= DROP_MS) {
        lvl = bubbles(cook, plan);
        if (fry.liftAt !== null) lvl *= Math.max(0, 1 - (t - fry.liftAt) / 300);
      }
      drawFoam(r, t, lvl, submerged, bx);
      r.img(gfx.get('en-su-punto/freidora'), 0, FRYER_Y, { frame: 1 });
      r.img(canasta, bx, by, { frame: held && !res ? 3 : 2 });

      if (fry.lowerAt !== null) drawSplash(r, t - fry.lowerAt - DROP_MS);
      if (fry.liftAt !== null) drawDrips(r, t - fry.liftAt, bx, by);
      const sm = smoke(cook, plan);
      if (sm > 0) drawSmoke(r, t, bx, by - 34, sm);
      // antes de bajarla, una flecha chica indica el gesto (no el momento)
      if (fry.lowerAt === null && !res) drawDownHint(r, bx + 22, by + 50, t);

      if (res && outcome) {
        if (outcome === 'golden') drawGlint(r, bx, by - 30, t);
        r.text(resultLabel(outcome, judged ?? undefined), BX, 14, res === 'win' ? C.WHITE : C.CREAM, { align: 'center', outline: C.INK, font: display.at(24), maxW: 140 });
      }
    },

    debug: () => {
      const cook = fry.cookMs(ctx.t);
      const at = fry.lowerAt === null ? null : fry.lowerAt + DROP_MS;
      return {
        basket: fry.basket,
        lowerAt: fry.lowerAt,
        liftAt: fry.liftAt,
        cookMs: cook,
        fry: fryState(cook, plan),
        goldAt: plan.goldAt,
        goldEnd: plan.goldEnd,
        charAt: plan.charAt,
        // ventana en tiempo de juego (solo si ya esta en el aceite)
        windowStart: at === null ? null : at + plan.goldAt,
        windowEnd: at === null ? null : at + plan.goldEnd,
        windowCenter: at === null ? null : at + (plan.goldAt + plan.goldEnd) / 2,
        wrongs: fry.wrongs,
        outcome,
      };
    },
  };
}

// ------------------------------------------------------------------ efectos

/** Ondas del aceite a los costados de la canasta hundida. */
function drawRipples(r: Renderer, t: number, by: number): void {
  const k = Math.floor(t / 90) % 3;
  for (const side of [-1, 1]) {
    const x = BX + side * (49 + k * 3);
    const y = Math.min(WATER, by + 6) - 1 + k;
    r.rect(side < 0 ? x - 6 : x, y, 6, 1, OILC.light);
  }
}

/**
 * Espuma (franja blanca contra el frente de la canasta) y burbujas que nacen,
 * crecen y revientan. lvl 0..1 decide cuantas: con la papa cruda el aceite
 * hierve en espuma; cuando estan listas, quedan pocas y chicas.
 */
function drawFoam(r: Renderer, t: number, lvl: number, submerged: boolean, bx: number): void {
  if (submerged && lvl > 0.2) {
    const d = Math.round(Math.min(1, (lvl - 0.2) / 0.6) * 12);
    r.dither(bx - 47, WATER - 2, 95, 4, C.CREAM, d, 0, Math.floor(t / 60));
    r.dither(bx - 47, WATER - 2, 95, 2, C.WHITE, Math.round(d * 0.6), Math.floor(t / 80), 0);
  }
  const n = Math.round(3 + lvl * 46);
  for (let i = 0; i < n; i++) {
    const period = 240 + ((i * 53) % 220);
    const ph = (t + i * 97) % period;
    const cyc = Math.floor((t + i * 97) / period);
    const p = ph / period;
    const hx = hash2(i, cyc, 11), hy = hash2(i, cyc, 12);
    let x: number, y: number;
    if (submerged && i % 10 < 7) {
      x = bx - 45 + hx * 90;
      y = WATER + hy * 7;
    } else {
      x = OIL.x + 3 + hx * (OIL.w - 6);
      y = OIL.y + 4 + hy * (OIL.h - 7);
      if (submerged && y < WATER + 1 && Math.abs(x - bx) < 49) continue; // detras de la canasta
    }
    x = Math.round(x); y = Math.round(y);
    const big = lvl > 0.5 && i % 3 === 0;
    if (p < 0.35) r.pset(x, y, OILC.light);
    else if (p < 0.75) {
      r.rect(x, y, 2, big ? 2 : 1, C.WHITE);
      if (big) r.pset(x + 1, y + 1, OILC.light);
    } else if (p < 0.9) {
      // revienta: anillito
      r.pset(x - 1, y, C.CREAM);
      r.pset(x + 2, y, C.CREAM);
      r.pset(x, y - 1, C.CREAM);
      r.pset(x + 1, y + 1, C.CREAM);
    }
  }
}

/** Salpicadura al tocar el aceite: gotas con gravedad. */
function drawSplash(r: Renderer, dt: number): void {
  if (dt < 0 || dt > SPLASH_MS) return;
  const s = dt / 1000;
  for (let i = 0; i < 18; i++) {
    const side = i % 2 ? 1 : -1;
    const x0 = BX + side * (24 + hash2(i, 0, 31) * 26);
    const vx = side * (25 + hash2(i, 1, 31) * 55);
    const vy = -(70 + hash2(i, 2, 31) * 90);
    const x = x0 + vx * s, y = WATER - 2 + vy * s + 0.5 * 700 * s * s;
    if (y > WATER + 2) continue;
    r.rect(x, y, i % 3 ? 1 : 2, i % 3 ? 2 : 1, i % 4 === 0 ? C.WHITE : OILC.light);
  }
}

/** Gotas que caen de la canasta al sacarla. */
function drawDrips(r: Renderer, dt: number, bx: number, by: number): void {
  if (dt < LIFT_MS * 0.6 || dt > 1400) return;
  const bottom = by + BODY + 1;
  for (let i = 0; i < 5; i++) {
    if (dt > 900 && i % 2) continue;
    const p = ((dt + i * 130) % 330) / 330;
    const y = bottom + p * (WATER + 4 - bottom);
    r.rect(bx - 36 + i * 18, y, 1, 2, OILC.light);
  }
}

/** Humo gris que sube de las papas pasadas; mas denso y oscuro cuanto mas se pasan. */
function drawSmoke(r: Renderer, t: number, x: number, top: number, s: number): void {
  const n = Math.round(5 + s * 13);
  for (let i = 0; i < n; i++) {
    const p = ((t + i * 173) % 1000) / 1000;
    const size = p < 0.3 ? 4 : p < 0.65 ? 6 : 8;
    const px = x - 38 + ((i * 23) % 72) + Math.round(Math.sin(p * 5 + i) * 4) - size / 2;
    const py = top + 10 - p * 56;
    const a = Math.round((150 + 90 * s) * (1 - p * 0.75));
    const col = ((a << 24) | (r.color(p < 0.45 ? C.SLATE : OILC.smoke) & 0xffffff)) >>> 0;
    r.rectRGBA(px, py, size, size, col);
    r.rectRGBA(px + 1, py - 1, size - 2, 1, col);
  }
}

/** Antes de bajar la canasta: flecha chica hacia abajo junto al mango (solo el gesto). */
function drawDownHint(r: Renderer, x: number, y: number, t: number): void {
  const off = [0, 1, 2, 1][Math.floor(t / 110) % 4];
  const cells: [number, number][] = [];
  for (let j = 0; j < 3; j++) for (let i = -1; i <= 1; i++) cells.push([i, j]); // cuerpo
  for (let j = 0; j < 4; j++) for (let i = -(3 - j); i <= 3 - j; i++) cells.push([i, 3 + j]); // punta
  for (const [i, j] of cells) r.rect(x + i - 1, y + off + j - 1, 3, 3, C.WHITE);
  for (const [i, j] of cells) r.pset(x + i, y + off + j, C.BLUE);
}

/** Brillo de papa crocante al sacarla en su punto (solo despues del resultado). */
function drawGlint(r: Renderer, x: number, y: number, t: number): void {
  if (Math.floor(t / 120) % 2) return;
  for (const [dx, dy] of [[-24, -6], [18, -10], [4, -16]]) {
    r.rect(x + dx - 2, y + dy, 5, 1, C.WHITE);
    r.rect(x + dx, y + dy - 2, 1, 5, C.WHITE);
  }
}

const mod: MicrogameModule = { meta, create };
export default mod;
