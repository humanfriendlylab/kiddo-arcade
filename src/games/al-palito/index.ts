// Al palito (M13) - GREYBOX.
// Aro de cebolla oscilando arriba; palillo de comandas con banderin abajo.
// Tap = el aro cae vertical. La sombra sobre la mesada ayuda a apuntar.
import type { Renderer } from '../../engine/fb';
import { C } from '../../engine/palette';
import type { InputFrame } from '../../engine/input';
import type { Microgame, MicrogameCtx, MicrogameModule } from '../../engine/types';
import { Drop, FALL_BEATS, makeSwing, MAX_MISSES, ringX, RingToss } from './logic';

const B1 = 16; // banco carne-pan
const B2 = 32; // banco cocina
const RING = { light: B1 + 12, base: B1 + 13, shade: B1 + 14 };
const K = { tile: B2 + 12, tileShadow: B2 + 13, wood: B2 + 14, woodShade: B2 + 15 };

const RING_Y = 68; // centro del aro oscilando
const RING_H = 14, HOLE_H = 6;
const STICK_TIP = 122;
const BLOCK_Y = 186;
const COUNTER_Y = 196;
const REST_Y = 181; // centro del aro ensartado
const FLOOR_Y = COUNTER_Y - 3; // centro de un aro caido sobre la mesada
const BOUNCE_MS = 260;

export const meta = {
  id: 'al-palito',
  title: 'Al palito',
  verb: 'EMBOCÁ!',
  gesture: 'tap',
  beats: 8,
  timeoutResult: 'lose',
} as const;

type End = 'win' | 'misses' | 'timeout';

export function create(ctx: MicrogameCtx): Microgame {
  const swing = makeSwing(ctx.rng, ctx.speed, ctx.msPerBeat, ctx.stage.w);
  const toss = new RingToss(swing, FALL_BEATS * ctx.msPerBeat);
  const outerW = 2 * swing.tol + 14;
  const holeW = 2 * swing.tol;
  let end: End | null = null;

  const finish = (e: End) => {
    end = e;
    ctx.sfx(e === 'win' ? 'win' : 'lose');
    ctx.resolve(e === 'win' ? 'win' : 'lose', e === 'win' ? toss.bonus01 : 0);
  };

  /** Posicion animada de un aro que cayo afuera. */
  const missPose = (d: Drop, t: number): { x: number; y: number; flat: boolean } => {
    const dt = t - d.t0;
    const collide = Math.abs(d.dx) < outerW / 2 + 1; // pega en la punta del palillo
    const landY = collide ? STICK_TIP - RING_H / 2 : FLOOR_Y;
    if (dt < toss.fallMs) {
      const p = dt / toss.fallMs;
      return { x: d.x, y: RING_Y + 3 + (landY - RING_Y - 3) * p * p, flat: false };
    }
    const q = Math.min(1, (dt - toss.fallMs) / BOUNCE_MS);
    const side = d.dx >= 0 ? 1 : -1;
    const drift = collide ? outerW / 2 + 10 : 10;
    const x = Math.max(outerW / 2, Math.min(ctx.stage.w - outerW / 2, d.x + side * drift * q));
    const y = landY + (FLOOR_Y - landY) * q - (collide ? 14 : 8) * Math.sin(Math.PI * q);
    return { x, y, flat: q >= 1 };
  };

  return {
    update(input: InputFrame) {
      if (end) return;
      const ev = toss.update(ctx.t);
      if (ev === 'hit') return finish('win');
      if (ev === 'lose') return finish('misses');
      if (ev === 'miss') ctx.sfx('miss');
      for (const e of input.events) {
        if (e.type !== 'press') continue;
        if (e.x < 0 || e.y < 0 || e.x >= ctx.stage.w || e.y >= ctx.stage.h) continue;
        if (toss.drop(ctx.t)) ctx.sfx('drop');
      }
      if (ctx.t >= ctx.totalMs) finish(toss.timeout() === 'hit' ? 'win' : 'timeout');
    },

    render(r: Renderer) {
      const { w, h } = ctx.stage;
      const t = ctx.t;
      drawBackdrop(r, w, h);
      drawStick(r, swing.stickX, t);

      // Aros que cayeron afuera
      for (const d of toss.missed) {
        const m = missPose(d, t);
        drawRing(r, m.x, m.y, outerW, m.flat ? 8 : RING_H, holeW, m.flat ? 2 : HOLE_H, false, swing.stickX);
      }

      // Aro activo: oscilando, cayendo o ensartado
      const f = toss.fall;
      if (f) {
        const p = Math.min(1, (t - f.t0) / toss.fallMs);
        const y = f.hit ? RING_Y + 3 + (REST_Y - RING_Y - 3) * p * p : missPose(f, t).y;
        if (p < 1) {
          drawShadow(r, f.x, outerW);
          for (let i = 0; i < 3; i++) r.rect(f.x - 8 + i * 8, y - 14 - (i % 2) * 3, 1, 6, C.WHITE);
        }
        drawRing(r, f.x, y, outerW, RING_H, holeW, HOLE_H, f.hit && y + HOLE_H / 2 > STICK_TIP, swing.stickX);
        if (f.hit && p >= 1) drawSparkle(r, swing.stickX, REST_Y, t);
      } else if (!end) {
        const x = ringX(t, swing);
        drawShadow(r, x, outerW);
        drawRing(r, x, RING_Y, outerW, RING_H, holeW, HOLE_H, false, swing.stickX);
      }

      // Intentos (2 aritos; el usado se tacha)
      for (let i = 0; i < MAX_MISSES; i++) {
        const ix = w - 30 + i * 14;
        r.ellipse(ix - 6, 6, 12, 7, RING.base, C.INK);
        r.rect(ix - 2, 9, 4, 1, K.tileShadow);
        if (i < toss.misses) {
          r.line(ix - 5, 4, ix + 5, 14, C.RED);
          r.line(ix + 5, 4, ix - 5, 14, C.RED);
        }
      }

      let label: string, col: number;
      if (end === 'win') { label = 'ADENTRO!'; col = C.YELLOW; }
      else if (end === 'misses') { label = 'AFUERA!'; col = C.RED; }
      else if (end === 'timeout') { label = 'TIEMPO!'; col = C.RED; }
      else if (toss.misses > 0 && !toss.fall) { label = 'AFUERA! UNA MÁS'; col = C.ORANGE; }
      else if (toss.fall) { label = ''; col = C.CREAM; }
      else { label = 'TOCÁ PARA SOLTAR'; col = C.CREAM; }
      if (label) r.text(label, w / 2, 216, col, { align: 'center', outline: C.INK });
    },

    debug: () => ({
      ringX: toss.fall ? toss.fall.x : ringX(ctx.t, swing),
      stickX: swing.stickX,
      tol: swing.tol,
      periodMs: swing.periodMs,
      fallMs: toss.fallMs,
      falling: toss.fall !== null && !toss.outcome,
      misses: toss.misses,
      outcome: end,
      bonus01: toss.bonus01,
    }),
  };
}

function drawBackdrop(r: Renderer, w: number, h: number): void {
  r.rect(0, 0, w, COUNTER_Y, K.tile);
  for (let y = 0; y < COUNTER_Y; y += 16) r.rect(0, y, w, 1, K.tileShadow);
  for (let y = 0; y < COUNTER_Y; y += 16) for (let x = (y / 16) % 2 ? 8 : 0; x < w; x += 16) r.rect(x, y, 1, 16, K.tileShadow);
  // Mostrador de madera
  r.rect(0, COUNTER_Y, w, h - COUNTER_Y, K.wood);
  r.rect(0, COUNTER_Y, w, 1, C.INK);
  r.rect(0, COUNTER_Y + 8, w, 2, K.woodShade);
  r.dither(0, COUNTER_Y + 10, w, h - COUNTER_Y - 10, K.woodShade, 3);
}

function drawStick(r: Renderer, x: number, t: number): void {
  // Base (taquito) + palillo + banderin rojo
  r.rect(x - 9, BLOCK_Y, 18, COUNTER_Y - BLOCK_Y, K.woodShade);
  r.frame(x - 9, BLOCK_Y, 18, COUNTER_Y - BLOCK_Y + 1, C.INK);
  r.rect(x - 2, STICK_TIP, 5, BLOCK_Y - STICK_TIP, C.INK);
  r.rect(x - 1, STICK_TIP + 1, 3, BLOCK_Y - STICK_TIP - 1, RING.light);
  r.pset(x, STICK_TIP - 1, C.INK);
  const wave = Math.floor(t / 150) % 2;
  for (let j = 0; j < 10; j++) {
    const len = Math.round(13 * (1 - Math.abs(j - 4.5) / 5.5)) + (j > 2 && j < 7 ? wave : 0);
    r.rect(x + 3, STICK_TIP + 2 + j, len + 1, 1, C.INK);
    r.rect(x + 3, STICK_TIP + 2 + j, len, 1, j === 0 || j === 9 ? C.INK : C.RED);
  }
}

function drawShadow(r: Renderer, x: number, outerW: number): void {
  const sw = Math.round(outerW * 0.7);
  r.dither(Math.round(x - sw / 2), COUNTER_Y + 1, sw, 4, C.INK, 8);
}

function drawRing(r: Renderer, x: number, y: number, ow: number, oh: number, hw: number, hh: number, threaded: boolean, stickX: number): void {
  const X = Math.round(x - ow / 2), Y = Math.round(y - oh / 2);
  r.ellipse(X, Y, ow, oh, RING.base, C.INK);
  r.dither(X + 3, Y + 1, ow / 2, 3, RING.light, 10, X, Y);
  r.dither(X + ow / 2, Y + oh - 4, ow / 2 - 3, 3, RING.shade, 8, X, Y);
  // Agujero: muestra el fondo (y el palillo si quedo ensartado)
  const HX = Math.round(x - hw / 2), HY = Math.round(y - hh / 2);
  const behind = y < COUNTER_Y ? K.tile : K.wood;
  r.ellipse(HX, HY, hw, hh, behind, C.INK);
  if (threaded) {
    r.rect(stickX - 2, HY + 1, 5, hh - 2, C.INK);
    r.rect(stickX - 1, HY + 1, 3, hh - 2, RING.light);
  }
}

function drawSparkle(r: Renderer, x: number, y: number, t: number): void {
  const f = Math.floor(t / 100) % 2;
  for (const [dx, dy] of [[-22, -14], [22, -10], [-16, 10], [18, 12]]) {
    const s = f ? 3 : 2;
    r.rect(x + dx - s, y + dy, 2 * s + 1, 1, C.YELLOW_LIGHT);
    r.rect(x + dx, y + dy - s, 1, 2 * s + 1, C.YELLOW_LIGHT);
  }
}

const mod: MicrogameModule = { meta, create };
export default mod;
