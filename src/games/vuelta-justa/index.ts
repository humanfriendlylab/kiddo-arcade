// Vuelta Justa (M03) - Fase 2 (arte final en validacion).
// Logica en ../_shared/cook.ts; arte en ./art.ts.
import type { Renderer } from '../../engine/fb';
import { BIG_FONT } from '../../engine/font-big';
import { C } from '../../engine/palette';
import type { InputFrame } from '../../engine/input';
import type { Microgame, MicrogameCtx, MicrogameModule } from '../../engine/types';
import { CookWindow, Doneness, doneness, judge, makeWindow, rawProgress } from './logic';
import { FACE, GLOVE, PATTY, SPATULA } from './art';

const B1 = 16, B2 = 32;
const K = {
  steelL: B2 + 4, steel: B2 + 5, steelD: B2 + 6, plate: B2 + 7, plateD: B2 + 8,
  oil: B2 + 9, oilL: B2 + 10, smoke: B2 + 11, tile: B2 + 12, tileD: B2 + 13,
};
const FLIP_MS = 360;
const PX = 80, PY = 132; // ancla de la carne en el escenario

export const meta = {
  id: 'vuelta-justa',
  title: 'Vuelta Justa',
  verb: 'DALA VUELTA!',
  gesture: 'tap',
  beats: 8,
  timeoutResult: 'lose',
} as const;

export function create(ctx: MicrogameCtx): Microgame {
  const win: CookWindow = makeWindow(ctx.rng, ctx.speed, ctx.msPerBeat);
  let tapAt: number | null = null;
  let outcome: Doneness | null = null;

  return {
    update(input: InputFrame) {
      if (outcome) return;
      for (const e of input.events) {
        if (e.type !== 'press') continue;
        if (e.x < 0 || e.y < 0 || e.x >= ctx.stage.w || e.y >= ctx.stage.h) continue;
        const j = judge(ctx.t, win);
        tapAt = ctx.t;
        outcome = j.kind;
        ctx.sfx(j.kind === 'golden' ? 'win' : 'lose');
        ctx.resolve(j.kind === 'golden' ? 'win' : 'lose', j.bonus01);
        return;
      }
      if (ctx.t > win.end) {
        outcome = 'burnt';
        ctx.sfx('lose');
        ctx.resolve('lose', 0);
      }
    },

    render(r: Renderer) {
      const t = ctx.t;
      const live = doneness(t, win);
      const res = ctx.result;
      drawKitchen(r, ctx.stage.w, res);

      // --- carne
      let face = FACE.top0;
      const p = rawProgress(t, win);
      if (live === 'raw') face = p < 0.4 ? FACE.top0 : p < 0.75 ? FACE.top1 : FACE.top2;
      else if (live === 'golden') face = Math.floor(t / 140) % 2 ? FACE.topJuiceA : FACE.topJuiceB;
      else face = FACE.topBurnt;
      let lift = 0, edgeOn = false;
      if (tapAt !== null) {
        const k = Math.min(1, (t - tapAt) / FLIP_MS);
        lift = Math.round(Math.sin(Math.PI * k) * 30);
        edgeOn = k > 0.38 && k < 0.62;
        if (k >= 0.62) face = outcome === 'golden' ? FACE.seared : outcome === 'raw' ? FACE.pale : FACE.charred;
      } else if (outcome === 'burnt') face = FACE.topBurnt;

      if (lift > 0) r.ellipse(PX - 44, PY - 4, 88, 30, K.plateD); // sombra en la plancha
      if (edgeOn) {
        r.rect(PX - 44, PY - lift - 2, 88, 6, B1 + 9);
        r.rect(PX - 44, PY - lift - 2, 88, 2, B1 + 7);
        r.frame(PX - 45, PY - lift - 3, 90, 8, C.INK);
      } else {
        r.spr(PATTY, PX, PY - lift, { frame: face });
      }
      if (!res && live !== 'burnt') drawSizzle(r, t, live === 'golden');
      if (live === 'burnt' || outcome === 'burnt') drawSmoke(r, t);

      // --- espatula con el guante de Kiddito
      if (tapAt !== null && t - tapAt < FLIP_MS + 120) {
        const k = Math.min(1, (t - tapAt) / FLIP_MS);
        const sx = PX - 10 + Math.round((1 - Math.min(1, k * 3)) * 40);
        const up = Math.round(Math.sin(Math.PI * Math.min(1, k)) * 26);
        r.spr(SPATULA, sx, PY + 8 - up);
        r.spr(GLOVE, sx + 54, PY + 6 - up);
      } else if (tapAt === null) {
        // en reposo, a la derecha: anticipa la accion
        const bob = live === 'golden' && Math.floor(t / 110) % 2 ? -1 : 0;
        r.spr(SPATULA, 104, 180 + bob);
        r.spr(GLOVE, 140, 176 + bob);
      }

      // --- medidor y estado
      drawMeter(r, ctx.stage.w, t, ctx.totalMs, win);
      if (res) {
        const word = outcome === 'golden' ? 'JUSTO!' : outcome === 'raw' ? 'CRUDA' : 'QUEMADA';
        r.text(word, 80, 34, res === 'win' ? C.WHITE : C.CREAM, { align: 'center', outline: C.INK, font: BIG_FONT });
      } else if (t > ctx.msPerBeat) {
        const hint = live === 'raw' ? 'ESPERÁ EL DORADO' : 'AHORA!';
        r.text(hint, 80, 212, live === 'golden' ? C.YELLOW : C.CREAM, { align: 'center', outline: C.INK });
      }
    },

    debug: () => ({ windowStart: win.start, windowEnd: win.end, windowCenter: win.center, outcome, tapAt }),
  };
}

/** Cocina Kiddo: azulejos crema con junta celeste, guarda a cuadros, cartel redondo, salsas y plancha. */
function drawKitchen(r: Renderer, w: number, res: 'win' | 'lose' | null): void {
  // Feedback de resultado sin texto (como WarioWare): la pared cambia de color al instante.
  const wallA = res === 'win' ? C.YELLOW : res === 'lose' ? C.INK : B2 + 2;
  const wallB = res === 'win' ? C.YELLOW_LIGHT : res === 'lose' ? C.SLATE : K.tile;
  r.rect(0, 0, w, 70, wallA);
  for (let y = 0; y < 56; y += 8) {
    r.rect(0, y + 7, w, 1, wallB);
    for (let x = (y / 8) % 2 ? 8 : 0; x < w; x += 16) r.rect(x, y, 1, 7, wallB);
  }
  // guarda a cuadros naranja/crema (papel Kiddo)
  for (let x = 0; x < w; x += 4) {
    r.rect(x, 56, 4, 4, (x / 4) % 2 ? C.CREAM : C.ORANGE);
    r.rect(x, 60, 4, 4, (x / 4) % 2 ? C.ORANGE : C.CREAM);
  }
  r.rect(0, 64, w, 6, C.BLUE);
  r.rect(0, 64, w, 1, C.BLUE_MID);
  if (!res) {
    // cartel redondo Kiddo (burger en circulo)
    r.ellipse(10, 8, 34, 34, C.ORANGE, C.BLUE);
    r.ellipse(16, 14, 22, 22, C.BLUE, C.INK);
    r.ellipse(20, 18, 14, 8, C.ORANGE, C.INK);
    r.rect(20, 26, 14, 2, C.CREAM);
    r.rect(20, 29, 14, 3, C.ORANGE);
    r.frame(20, 29, 14, 3, C.INK);
    // estante con salsas: Kiddo Sauce (naranja), ketchup, mostaza
    r.rect(104, 46, 52, 3, K.steelL);
    r.rect(104, 49, 52, 1, K.steelD);
    bottle(r, 110, 22, C.ORANGE, C.ORANGE_DARK);
    bottle(r, 126, 24, C.RED, B1 + 6);
    bottle(r, 142, 24, C.YELLOW, B1 + 13);
  }
  // salpicadero y plancha
  r.rect(0, 70, w, 8, K.steelL);
  r.rect(0, 76, w, 2, K.steelD);
  r.rect(0, 78, w, 122, K.plate);
  r.dither(0, 78, w, 26, K.plateD, 8);
  r.dither(0, 104, w, 16, K.plateD, 3);
  for (let i = 0; i < 18; i++) r.rect((i * 37) % w, 112 + ((i * 53) % 80), 2, 1, K.plateD); // curado de la plancha
  // borde frontal y canaleta
  r.rect(0, 196, w, 2, K.steelL);
  r.rect(0, 198, w, 3, K.steelD);
  r.rect(0, 201, w, 39, K.steel);
  r.rect(0, 201, w, 1, K.steelL);
  // perillas
  for (const x of [14, 146]) {
    r.ellipse(x - 5, 226, 11, 11, C.ORANGE, C.INK);
    r.rect(x - 1, 227, 2, 4, C.CREAM);
  }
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

function drawSizzle(r: Renderer, t: number, strong: boolean): void {
  const f = Math.floor(t / 80);
  const n = strong ? 16 : 10;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + (f % 4) * 0.15;
    const rr = 50 + ((f + i) % 3) * 2;
    const x = PX + Math.cos(a) * rr, y = PY + 4 + Math.sin(a) * rr * 0.52;
    r.pset(x, y, (f + i) % 2 ? K.oilL : K.oil);
    if (strong && (f + i) % 3 === 0) r.pset(x, y - 2, C.WHITE);
  }
}

function drawSmoke(r: Renderer, t: number): void {
  const f = Math.floor(t / 60);
  for (let i = 0; i < 16; i++) {
    const rise = (f * 2 + i * 7) % 44;
    const x = PX - 30 + ((i * 13) % 60) + (((f + i) >> 2) % 2);
    r.rect(x, PY - 14 - rise, rise > 30 ? 1 : 2, rise > 30 ? 1 : 2, rise > 22 ? K.smoke : C.SLATE);
  }
}

function drawMeter(r: Renderer, w: number, t: number, total: number, win: CookWindow): void {
  const x = 26, y = 222, bw = w - 52, bh = 7;
  r.rect(x, y, bw, bh, C.INK);
  const gx0 = x + 1 + Math.round(((bw - 2) * win.start) / total);
  const gx1 = x + 1 + Math.round(((bw - 2) * win.end) / total);
  r.rect(gx0, y + 1, gx1 - gx0, bh - 2, C.YELLOW);
  r.rect(gx0, y + 1, gx1 - gx0, 1, C.YELLOW_LIGHT);
  const mx = x + 1 + Math.round(((bw - 2) * Math.min(t, total)) / total);
  r.rect(mx - 1, y - 2, 3, bh + 4, C.RED);
  r.rect(mx, y - 1, 1, bh + 2, C.WHITE);
  r.frame(x - 1, y - 1, bw + 2, bh + 2, C.CREAM);
}

const mod: MicrogameModule = { meta, create };
export default mod;
