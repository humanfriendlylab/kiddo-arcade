// En su punto (M08) - GREYBOX de Fase 1.
// Freidora con canasta de papas. Swipe hacia arriba saca la canasta: gana si
// las papas estan doradas (ventana compartida con Vuelta Justa).
import type { Renderer } from '../../engine/fb';
import { C } from '../../engine/palette';
import type { InputFrame } from '../../engine/input';
import type { Microgame, MicrogameCtx, MicrogameModule } from '../../engine/types';
import { CookWindow, Doneness, doneness, judge, liftsBasket, makeWindow, rawProgress, resultLabel } from './logic';

const B1 = 16; // banco carne-pan
const B2 = 32; // banco cocina
const FRY = {
  rawLight: C.WHITE, raw: C.CREAM, rawShadow: C.YELLOW_LIGHT,
  goldLight: B1 + 12, gold: B1 + 15, goldShadow: B1 + 13,
  burnt: B1 + 10, burntLight: B1 + 8, coal: B1 + 11,
};
const K = {
  steelLight: B2 + 4, steel: B2 + 5, steelShadow: B2 + 6,
  plate: B2 + 7, plateDark: B2 + 8, oil: B2 + 9, oilLight: B2 + 10, smoke: B2 + 11,
  tile: B2 + 12, tileShadow: B2 + 13, oilDeep: B1 + 14, burntOil: B1 + 9,
};

const LIFT_MS = 260;
const LIFT_PX = 46;
const WRONG_MS = 450;
const OIL_Y = 146; // superficie del aceite
const BASKET = { x: 36, w: 88, y: 128, h: 52 };

export const meta = {
  id: 'en-su-punto',
  title: 'En su punto',
  verb: 'SACALAS!',
  gesture: 'swipe',
  beats: 8,
  timeoutResult: 'lose',
} as const;

export function create(ctx: MicrogameCtx): Microgame {
  const win: CookWindow = makeWindow(ctx.rng, ctx.speed, ctx.msPerBeat);
  let liftAt: number | null = null;
  let outcome: Doneness | null = null;
  let wrongAt: number | null = null;
  let wrongSwipes = 0;
  let grabbed = false; // dedo apoyado: la empunadura se ilumina (feedback inmediato)

  return {
    update(input: InputFrame) {
      if (outcome) return;
      grabbed = input.pointer.down;
      for (const e of input.events) {
        if (e.type !== 'swipe') continue;
        if (!liftsBasket(e.dir)) {
          // Direccion equivocada: no pasa nada con las papas, solo un aviso.
          wrongAt = ctx.t;
          wrongSwipes++;
          continue;
        }
        const j = judge(ctx.t, win);
        liftAt = ctx.t;
        outcome = j.kind;
        ctx.sfx(j.kind === 'golden' ? 'win' : 'lose');
        ctx.resolve(j.kind === 'golden' ? 'win' : 'lose', j.bonus01);
        return;
      }
      // Se paso la ventana sin sacarlas: se queman.
      if (ctx.t > win.end) {
        outcome = 'burnt';
        ctx.resolve('lose', 0);
      }
    },

    render(r: Renderer) {
      const { w } = ctx.stage;
      const t = ctx.t;
      const live = doneness(t, win);
      const shown: Doneness = outcome ?? live;

      drawKitchen(r, w, ctx.stage.h);

      // Elevacion de la canasta (ease-out).
      let lift = 0;
      if (liftAt !== null) {
        const p = Math.min(1, (t - liftAt) / LIFT_MS);
        lift = Math.round(LIFT_PX * (1 - (1 - p) * (1 - p)));
      }
      // Sacudida corta ante un swipe en otra direccion.
      const shakeX = wrongAt !== null && t - wrongAt < WRONG_MS / 2 ? (Math.floor(t / 33) % 2 ? 2 : -2) : 0;
      const bx = BASKET.x + shakeX, by = BASKET.y - lift;

      drawFryer(r, w, t);
      drawBasket(r, bx, by, shown, rawProgress(t, win), t, grabbed && !outcome);
      // El aceite tapa la parte sumergida de la canasta.
      drawOil(r, t, liftAt === null);
      if (liftAt !== null) drawDrips(r, bx, by, t - liftAt);
      if (shown === 'burnt') drawSmoke(r, BASKET.x + BASKET.w / 2, by - 20, t);
      else if (!outcome) drawHint(r, bx + BASKET.w + 6, by - 54, t);

      drawMeter(r, w, t, ctx.totalMs, win);
      let label: string, col: number;
      if (outcome) {
        label = resultLabel(outcome);
        col = outcome === 'golden' ? C.YELLOW : C.RED;
      } else if (wrongAt !== null && t - wrongAt < WRONG_MS) {
        label = 'PARA ARRIBA!';
        col = C.ORANGE;
      } else {
        label = live === 'raw' ? 'ESPERÁ EL DORADO' : 'AHORA!';
        col = live === 'golden' ? C.YELLOW : C.CREAM;
      }
      r.text(label, w / 2, 204, col, { align: 'center', outline: C.INK });
    },

    debug: () => ({ windowStart: win.start, windowEnd: win.end, windowCenter: win.center, outcome, liftAt, wrongSwipes }),
  };
}

function drawKitchen(r: Renderer, w: number, h: number): void {
  r.rect(0, 0, w, 96, K.tile);
  for (let y = 0; y < 96; y += 16) r.rect(0, y, w, 1, K.tileShadow);
  for (let y = 0; y < 96; y += 16) for (let x = (y / 16) % 2 ? 8 : 0; x < w; x += 16) r.rect(x, y, 1, 16, K.tileShadow);
  r.rect(0, 96, w, h - 96, K.steel);
  r.rect(0, 96, w, 2, K.steelLight);
  r.rect(0, 98, w, 1, K.steelShadow);
  r.rect(0, 196, w, 1, K.steelShadow);
  r.rect(0, 197, w, h - 197, K.steelShadow);
}

/** Cuba de la freidora: marco de acero y fondo oscuro sobre el aceite. */
function drawFryer(r: Renderer, w: number, t: number): void {
  const x = 16, y = 108, fw = w - 32, fh = 84;
  r.rect(x - 4, y - 4, fw + 8, fh + 8, K.steelLight);
  r.frame(x - 4, y - 4, fw + 8, fh + 8, C.INK);
  r.rect(x, y, fw, fh, K.plate);
  r.frame(x, y, fw, fh, C.INK);
  r.dither(x + 1, y + 1, fw - 2, 10, K.plateDark, 8);
  // perilla y luz piloto
  r.rect(x + fw - 14, y + fh + 6, 8, 8, C.INK);
  r.rect(x + fw - 13, y + fh + 7, 6, 6, Math.floor(t / 400) % 2 ? C.RED : C.ORANGE_DARK);
}

function drawOil(r: Renderer, t: number, basketDown: boolean): void {
  const x = 17, w = 126, y = OIL_Y, h = 191 - OIL_Y;
  // aceite ambar oscuro: contrasta con las papas claras, doradas y quemadas
  r.rect(x, y, w, h, K.oilDeep);
  r.dither(x, y, w, 8, K.oil, 9);
  r.dither(x, y + 8, w, h - 8, K.burntOil, 4);
  r.rect(x, y, w, 1, K.oilLight);
  // burbujas: mas activas con la canasta adentro
  const f = Math.floor(t / 80);
  const n = basketDown ? 16 : 5;
  for (let i = 0; i < n; i++) {
    const bx = x + 4 + ((i * 37 + f * 3) % (w - 8));
    const by = y + 2 + ((i * 11 + f) % 5);
    r.rect(bx, by, 2, 1, K.oilLight);
    if ((f + i) % 3 === 0) r.pset(bx, by - 1, C.WHITE);
  }
  // malla de la canasta sumergida (se ve a traves del aceite)
  if (basketDown) {
    for (let i = 0; i < 8; i++) r.rect(BASKET.x + 10 + i * 10, y + 2, 1, BASKET.y + BASKET.h - y - 3, K.burntOil);
  }
}

function drawBasket(r: Renderer, x: number, y: number, d: Doneness, rawP: number, t: number, grabbed: boolean): void {
  const { w, h } = BASKET;
  // fondo de la canasta (malla)
  r.rect(x, y, w, h, K.steelShadow);
  r.frame(x, y, w, h, C.INK);
  for (let i = 1; i < 9; i++) r.rect(x + i * 10, y + 1, 1, h - 2, K.steel);
  for (let j = 1; j < 5; j++) r.rect(x + 1, y + j * 10, w - 2, 1, K.steel);
  // papas: bastones parados que asoman sobre el borde
  const fill = d === 'raw' ? FRY.raw : d === 'golden' ? FRY.gold : FRY.burnt;
  const light = d === 'raw' ? FRY.rawLight : d === 'golden' ? FRY.goldLight : FRY.burntLight;
  const shade = d === 'raw' ? FRY.rawShadow : d === 'golden' ? FRY.goldShadow : FRY.coal;
  const jig = Math.floor(t / 120) % 2; // hervor: las papas tiemblan
  for (let i = 0; i < 11; i++) {
    const fx = x + 4 + i * 7 + ((i * 5) % 3);
    const top = y - 16 + ((i * 7) % 5) * 2 + (i % 2 ? jig : 0);
    const fh = 30;
    r.rect(fx, top, 6, fh, fill);
    r.rect(fx + 4, top + 1, 1, fh - 1, shade);
    r.rect(fx + 1, top + 1, 1, fh - 2, light);
    r.frame(fx - 1, top - 1, 8, fh + 1, C.INK);
    if (d === 'raw' && rawP > 0) r.dither(fx, top, 6, 6, FRY.goldLight, Math.round(rawP * 9), fx, top);
  }
  // borde superior de la canasta
  r.rect(x - 2, y, w + 4, 4, K.steelLight);
  r.frame(x - 2, y, w + 4, 4, C.INK);
  // mango: sale a la derecha y sube; la empunadura naranja se ilumina al tocar
  const hx = x + w + 2;
  r.rect(hx, y + 1, 10, 3, K.steelLight);
  r.rect(hx + 7, y - 28, 3, 31, K.steelLight);
  r.frame(hx - 1, y, 12, 5, C.INK);
  r.frame(hx + 6, y - 29, 5, 33, C.INK);
  r.rect(hx + 4, y - 46, 9, 20, grabbed ? C.YELLOW : C.ORANGE);
  r.rect(hx + 10, y - 45, 2, 18, grabbed ? C.ORANGE : C.ORANGE_DARK);
  r.frame(hx + 3, y - 47, 11, 22, C.INK);
}

function drawDrips(r: Renderer, x: number, y: number, dt: number): void {
  const bottom = y + BASKET.h;
  for (let i = 0; i < 6; i++) {
    const fall = (Math.floor(dt / 30) + i * 5) % 18;
    if (bottom + fall >= OIL_Y) continue;
    r.rect(x + 8 + i * 14, bottom + fall, 1, 2, K.oilLight);
  }
}

/** Flechas que invitan a sacar la canasta hacia arriba (parpadean al beat). */
function drawHint(r: Renderer, x: number, y: number, t: number): void {
  const off = Math.floor(t / 150) % 3;
  for (let k = 0; k < 2; k++) {
    const yy = y - k * 6 - off;
    for (let i = 0; i < 4; i++) {
      r.pset(x + 3 - i, yy + i, C.WHITE);
      r.pset(x + 4 + i, yy + i, C.WHITE);
      r.pset(x + 3 - i, yy + i + 1, C.INK);
      r.pset(x + 4 + i, yy + i + 1, C.INK);
    }
  }
}

function drawSmoke(r: Renderer, cx: number, top: number, t: number): void {
  const f = Math.floor(t / 70);
  for (let i = 0; i < 18; i++) {
    const rise = (f * 2 + i * 7) % 44;
    r.rect(cx - 36 + ((i * 17) % 72), top - rise, 3, 3, K.smoke);
    if (i % 3 === 0) r.rect(cx - 36 + ((i * 17) % 72) + 1, top - rise - 1, 1, 1, C.GRAY);
  }
}

function drawMeter(r: Renderer, w: number, t: number, total: number, win: CookWindow): void {
  const x = 16, y = 220, bw = w - 32, bh = 8;
  r.rect(x, y, bw, bh, C.INK);
  const gx0 = x + 1 + Math.round(((bw - 2) * win.start) / total);
  const gx1 = x + 1 + Math.round(((bw - 2) * win.end) / total);
  r.rect(gx0, y + 1, gx1 - gx0, bh - 2, C.YELLOW);
  const mx = x + 1 + Math.round(((bw - 2) * Math.min(t, total)) / total);
  r.rect(mx - 1, y - 2, 2, bh + 4, C.RED);
  r.frame(x - 1, y - 1, bw + 2, bh + 2, C.CREAM);
}

const mod: MicrogameModule = { meta, create };
export default mod;
