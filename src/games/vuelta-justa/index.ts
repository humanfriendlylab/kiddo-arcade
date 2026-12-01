// Vuelta Justa (M03) - GREYBOX de Fase 1.
// Render procedural con la paleta real para validar timing, lectura del estado
// y feedback. El arte final (Fase 2) reemplaza view sin tocar logic.ts.
import type { Renderer } from '../../engine/fb';
import { C } from '../../engine/palette';
import type { InputFrame } from '../../engine/input';
import type { Microgame, MicrogameCtx, MicrogameModule } from '../../engine/types';
import { CookWindow, Doneness, doneness, judge, makeWindow, rawProgress } from './logic';

const B1 = 16; // banco carne-pan
const B2 = 32; // banco cocina
const MEAT = {
  rawLight: B1 + 4, raw: B1 + 5, rawShadow: B1 + 6,
  goldLight: B1 + 7, gold: B1 + 8, goldShadow: B1 + 9,
  burnt: B1 + 10, coal: B1 + 11,
};
const K = {
  steelLight: B2 + 4, steel: B2 + 5, steelShadow: B2 + 6,
  plate: B2 + 7, plateDark: B2 + 8, oil: B2 + 9, oilLight: B2 + 10, smoke: B2 + 11,
  tile: B2 + 12, tileShadow: B2 + 13,
};

const FLIP_MS = 320;

export const meta = {
  id: 'vuelta-justa',
  title: 'Vuelta Justa',
  verb: 'DALA VUELTA!',
  gesture: 'tap',
  beats: 16,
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
      // Se paso la ventana sin tap: la carne se quema. Feedback inmediato.
      if (ctx.t > win.end) {
        outcome = 'burnt';
        ctx.resolve('lose', 0);
      }
    },

    render(r: Renderer) {
      const { w, h } = ctx.stage;
      drawKitchen(r, w, h);
      const live = doneness(ctx.t, win);
      const shown: Doneness = outcome ?? live;
      const cx = w / 2, cy = 150;

      // Animacion de vuelta: sube, se aplasta y cae mostrando la otra cara.
      let lift = 0, squash = 0;
      if (tapAt !== null) {
        const p = Math.min(1, (ctx.t - tapAt) / FLIP_MS);
        lift = Math.round(Math.sin(Math.PI * p) * 22);
        squash = Math.round(Math.sin(Math.PI * p) * 14);
      }
      const pw = 76, ph = 40 - squash;
      const px = cx - pw / 2, py = cy - ph / 2 - lift;

      // sombra sobre la plancha durante el salto
      if (lift > 0) r.ellipse(px + 6, cy - 8, pw - 12, 16, K.plateDark);
      drawPatty(r, px, py, pw, ph, shown, rawProgress(ctx.t, win), tapAt !== null && ctx.t - tapAt < FLIP_MS / 2);
      if (!outcome || shown !== 'burnt') drawSizzle(r, cx, cy, ctx.t);
      if (shown === 'burnt') drawSmoke(r, cx, py, ctx.t);

      // Espatula durante la vuelta
      if (tapAt !== null && ctx.t - tapAt < FLIP_MS) {
        r.rect(cx + 10, py + ph - 4, 44, 4, K.steelLight);
        r.frame(cx + 10, py + ph - 5, 44, 6, C.INK);
        r.rect(cx + 54, py + ph - 3, 30, 4, C.ORANGE);
      }

      drawMeter(r, w, ctx.t, ctx.totalMs, win);
      const label = outcome
        ? outcome === 'golden' ? 'JUSTO!' : outcome === 'raw' ? 'CRUDA' : 'QUEMADA'
        : live === 'raw' ? 'ESPERÁ EL DORADO' : 'AHORA!';
      const col = outcome ? (outcome === 'golden' ? C.YELLOW : C.RED) : live === 'golden' ? C.YELLOW : C.CREAM;
      r.text(label, w / 2, 204, col, { align: 'center', outline: C.INK });
    },

    debug: () => ({ windowStart: win.start, windowEnd: win.end, windowCenter: win.center, outcome, tapAt }),
  };
}

function drawKitchen(r: Renderer, w: number, h: number): void {
  // Pared de azulejos celestes (derivados del celeste Kiddo)
  r.rect(0, 0, w, 96, K.tile);
  for (let y = 0; y < 96; y += 16) r.rect(0, y, w, 1, K.tileShadow);
  for (let y = 0; y < 96; y += 16) for (let x = (y / 16) % 2 ? 8 : 0; x < w; x += 16) r.rect(x, y, 1, 16, K.tileShadow);
  // Borde frontal de acero y plancha
  r.rect(0, 96, w, 8, K.steelLight);
  r.rect(0, 104, w, 2, K.steelShadow);
  r.rect(0, 106, w, h - 106, K.plate);
  r.dither(0, 106, w, 40, K.plateDark, 6);
  r.rect(0, 186, w, h - 186, K.steel);
  r.rect(0, 186, w, 1, K.steelLight);
  r.rect(0, 187, w, 1, K.steelShadow);
}

function drawPatty(r: Renderer, x: number, y: number, w: number, h: number, d: Doneness, rawP: number, edgeOn: boolean): void {
  if (edgeOn) {
    // Canto de la carne a mitad de la vuelta
    r.rect(x + 4, y + h / 2 - 3, w - 8, 6, MEAT.goldShadow);
    r.frame(x + 3, y + h / 2 - 4, w - 6, 8, C.INK);
    return;
  }
  const fill = d === 'raw' ? MEAT.raw : d === 'golden' ? MEAT.gold : MEAT.burnt;
  const light = d === 'raw' ? MEAT.rawLight : d === 'golden' ? MEAT.goldLight : MEAT.coal;
  const shade = d === 'raw' ? MEAT.rawShadow : d === 'golden' ? MEAT.goldShadow : MEAT.coal;
  r.ellipse(x, y + 3, w, h, shade, C.INK); // espesor
  r.ellipse(x, y, w, h - 3, fill, C.INK);
  // Luz arriba-izquierda (convencion de la biblia)
  r.dither(x + 10, y + 4, w * 0.45, 6, light, 8, x, y);
  // Mientras esta cruda, la cara inferior se va dorando: borde que avanza
  if (d === 'raw') r.dither(x + 4, y + h - 9, w - 8, 3, MEAT.goldLight, Math.round(rawP * 12), x, y);
  if (d !== 'raw') {
    for (let i = 0; i < 3; i++) r.line(x + 18 + i * 14, y + h - 10, x + 30 + i * 14, y + 6, shade);
  }
}

function drawSizzle(r: Renderer, cx: number, cy: number, t: number): void {
  const f = Math.floor(t / 90);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + (f % 3) * 0.2;
    const rr = 44 + ((f + i) % 3) * 2;
    r.pset(cx + Math.cos(a) * rr, cy + 4 + Math.sin(a) * rr * 0.5, (f + i) % 2 ? K.oilLight : K.oil);
  }
}

function drawSmoke(r: Renderer, cx: number, top: number, t: number): void {
  const f = Math.floor(t / 70);
  for (let i = 0; i < 14; i++) {
    const rise = ((f * 2 + i * 7) % 40);
    r.rect(cx - 24 + ((i * 13) % 48), top - rise, 2, 2, K.smoke);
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
