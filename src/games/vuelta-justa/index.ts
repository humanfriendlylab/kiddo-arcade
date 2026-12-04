// Vuelta Justa (M03). Logica en ../_shared/cook.ts.
// Graficos por id (assets/graphics/manifest.json): vuelta-justa/fondo, carne,
// espatula, guante. Efectos por codigo: chisporroteo, humo, vuelta de canto, medidor.
import { ellipseSpans, type Renderer } from '../../engine/fb';
import { display } from '../../assets/fonts';
import { C, packABGR } from '../../engine/palette';
import type { InputFrame } from '../../engine/input';
import type { Microgame, MicrogameCtx, MicrogameModule } from '../../engine/types';
import { CookWindow, Doneness, doneness, judge, makeWindow, rawProgress } from './logic';
import { gfx } from '../../assets/gfx';
import { FACE } from './art';
import './placeholders';

const B2 = 32;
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
  let sizzling = false;

  return {
    update(input: InputFrame) {
      if (outcome) return;
      if (!sizzling) { ctx.loop('sizzle', true); sizzling = true; }
      for (const e of input.events) {
        if (e.type !== 'press') continue;
        if (e.x < 0 || e.y < 0 || e.x >= ctx.stage.w || e.y >= ctx.stage.h) continue;
        const j = judge(ctx.t, win);
        tapAt = ctx.t;
        outcome = j.kind;
        ctx.loop('sizzle', false);
        ctx.sfx('flip');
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
      r.img(gfx.get('vuelta-justa/fondo'), 0, 0, { frame: res === 'win' ? 1 : res === 'lose' ? 2 : 0 });

      // --- carne
      let face = FACE.top0;
      const p = rawProgress(t, win);
      if (live === 'raw') face = p < 0.4 ? FACE.top0 : p < 0.75 ? FACE.top1 : FACE.top2;
      else if (live === 'golden') face = Math.floor(t / 140) % 2 ? FACE.topJuiceA : FACE.topJuiceB;
      else face = FACE.topBurnt;
      let lift = 0, squash = 1;
      if (tapAt !== null) {
        const k = Math.min(1, (t - tapAt) / FLIP_MS);
        lift = Math.round(Math.sin(Math.PI * k) * 30);
        // la vuelta: la carne se aplana hasta quedar de canto y se abre mostrando la otra cara
        squash = Math.abs(Math.cos(Math.PI * k));
        if (k >= 0.5) face = outcome === 'golden' ? FACE.seared : outcome === 'raw' ? FACE.pale : FACE.charred;
      } else if (outcome === 'burnt') face = FACE.topBurnt;

      if (lift > 0) shadow(r, PX, PY + 2, 88 - lift, 30 - Math.round(lift / 2)); // sombra en la plancha
      if (squash < 1) r.imgX(gfx.get('vuelta-justa/carne'), PX, PY - lift, { frame: face, sx: 1, sy: Math.max(1 / 16, squash) });
      else r.img(gfx.get('vuelta-justa/carne'), PX, PY - lift, { frame: face });
      if (!res && live !== 'burnt') drawSizzle(r, t, live === 'golden');
      if (live === 'burnt' || outcome === 'burnt') drawSmoke(r, t);

      // --- espatula con el guante de Kiddito
      if (tapAt !== null && t - tapAt < FLIP_MS + 120) {
        const k = Math.min(1, (t - tapAt) / FLIP_MS);
        const sx = PX - 10 + Math.round((1 - Math.min(1, k * 3)) * 40);
        const up = Math.round(Math.sin(Math.PI * Math.min(1, k)) * 26);
        r.img(gfx.get('vuelta-justa/espatula'), sx, PY + 8 - up);
        r.img(gfx.get('vuelta-justa/guante'), sx + 54, PY + 6 - up);
      } else if (tapAt === null) {
        // en reposo, a la derecha: anticipa la accion
        const bob = live === 'golden' && Math.floor(t / 110) % 2 ? -1 : 0;
        r.img(gfx.get('vuelta-justa/espatula'), 104, 180 + bob);
        r.img(gfx.get('vuelta-justa/guante'), 140, 176 + bob);
      }

      // --- medidor y estado
      drawMeter(r, ctx.stage.w, t, ctx.totalMs, win);
      if (res) {
        const word = outcome === 'golden' ? 'Justo!' : outcome === 'raw' ? 'Cruda' : 'Quemada';
        r.text(word, 80, 34, res === 'win' ? C.WHITE : C.CREAM, { align: 'center', outline: C.INK, font: display.at(24), maxW: 140 });
      } else if (t > ctx.msPerBeat) {
        const hint = live === 'raw' ? 'Esperá el dorado' : 'Ahora!';
        r.text(hint, 80, 204, live === 'golden' ? C.YELLOW : C.CREAM, { align: 'center', outline: C.INK, font: display.at(16), maxW: 140 });
      }
    },

    debug: () => ({ windowStart: win.start, windowEnd: win.end, windowCenter: win.center, outcome, tapAt }),
  };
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

/** Sombra suave (oscurece la plancha, no la tapa): elipse centrada en (cx,cy). */
const SHADOW = packABGR(12, 14, 28, 120);
function shadow(r: Renderer, cx: number, cy: number, w: number, h: number): void {
  if (w <= 0 || h <= 0) return;
  const sp = ellipseSpans(w, h), x = Math.round(cx - w / 2), y = Math.round(cy - h / 2);
  for (let j = 0; j < h; j++) r.rectRGBA(x + sp[j * 2], y + j, sp[j * 2 + 1] - sp[j * 2], 1, SHADOW);
}
