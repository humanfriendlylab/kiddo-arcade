// Fachero (M12).
// Kiddito grande en el centro, sin lentes, con un aro punteado donde van.
// Los lentes esperan abajo en su estuche: press sobre ellos -> arrastrar ->
// soltar. Dentro de la tolerancia encajan (FACHERO!); afuera quedan donde se
// soltaron.
// Graficos por id (assets/graphics/games/fachero/manifest.json): fachero/fondo,
// kiddito, lentes, estuche. Por codigo: aro punteado guia, brillitos, textos.
// El objetivo sale del punto 'ojos' de fachero/kiddito (manifiesto), no del dibujo.
import type { Renderer } from '../../engine/fb';
import type { InputFrame } from '../../engine/input';
import { C } from '../../engine/palette';
import type { Microgame, MicrogameCtx, MicrogameModule } from '../../engine/types';
import { gfx, type GraphicStore } from '../../assets/gfx';
import { display } from '../../assets/fonts';
import {
  canGrab, clampStage, GLASSES_START, judgeDrop, type Pt, KIDDITO, swayX, target, TOL,
} from './logic';
import './placeholders';

/** Radio del aro punteado guia alrededor de cada lente (points lente-izq/lente-der). */
const GUIDE_R = 11;

/**
 * Ojos de Kiddito relativos a su ancla: punto 'ojos' de fachero/kiddito en el
 * manifiesto. Se lee en cada tick, asi un cambio del manifiesto (recarga en
 * caliente) mueve el objetivo sin tocar codigo.
 */
export function eyesOffset(store: GraphicStore = gfx): Pt {
  const [x, y] = store.point('fachero/kiddito', 'ojos');
  return { x, y };
}

const MISS_MS = 500;

export const meta = {
  id: 'fachero',
  title: 'Fachero',
  verb: 'PONELE LOS LENTES!',
  gesture: 'drag-drop',
  beats: 8,
  timeoutResult: 'lose',
} as const;

export function create(ctx: MicrogameCtx): Microgame {
  const tol = TOL[ctx.speed];
  let g: Pt = { ...GLASSES_START };
  let off: Pt = { x: 0, y: 0 };
  let dragging = false;
  let placed = false;
  let placedAt = 0;
  let misses = 0;
  let miss: { t: number; dist: number } | null = null;
  let lastDist: number | null = null;

  const tgt = () => target(ctx.speed, ctx.t, ctx.msPerBeat, eyesOffset());

  return {
    update(input: InputFrame) {
      if (placed) return;
      const { w, h } = ctx.stage;
      for (const e of input.events) {
        if (e.type === 'press') {
          if (canGrab(g, e.x, e.y)) {
            dragging = true;
            off = { x: g.x - e.x, y: g.y - e.y };
            ctx.sfx('grab');
          }
        } else if (e.type === 'move' && dragging) {
          g = clampStage({ x: e.x + off.x, y: e.y + off.y }, w, h);
        } else if (e.type === 'release' && dragging) {
          g = clampStage({ x: e.x + off.x, y: e.y + off.y }, w, h);
          dragging = false;
          const j = judgeDrop(g, tgt(), tol);
          lastDist = j.dist;
          if (j.fits) {
            placed = true;
            placedAt = ctx.t;
            ctx.sfx('win');
            ctx.resolve('win', j.bonus01);
            return;
          }
          misses++;
          miss = { t: ctx.t, dist: j.dist };
          ctx.sfx('miss');
        }
      }
    },

    render(r: Renderer) {
      const { w } = ctx.stage;
      const t = ctx.t;
      const timedOut = ctx.result === 'lose' && !placed;
      r.img(gfx.get('fachero/fondo'), 0, 0);

      const bounce = placed && Math.floor((t - placedAt) / 120) % 2 === 0 ? -3 : 0;
      const kx = Math.round(KIDDITO.x + swayX(ctx.speed, t, ctx.msPerBeat));
      const ky = KIDDITO.y + bounce;
      const eyes = eyesOffset();
      const tp = { x: kx + eyes.x, y: ky + eyes.y };
      const face = placed ? 'feliz' : timedOut ? 'perdido' : 'sin-lentes';
      r.img(gfx.get('fachero/kiddito'), kx, ky, { frame: gfx.frame('fachero/kiddito', face) });

      if (!placed) {
        // Aro punteado donde van los lentes; se pone verde si soltando encaja
        const near = dragging && Math.hypot(g.x - tp.x, g.y - tp.y) <= tol;
        drawDottedGlasses(r, tp.x, tp.y, near, t);
      }

      // Estuche abajo
      r.img(gfx.get('fachero/estuche'), GLASSES_START.x, GLASSES_START.y);

      const lentes = gfx.get('fachero/lentes');
      if (placed) {
        r.img(lentes, tp.x, tp.y, { frame: gfx.frame('fachero/lentes', 'normal') });
        drawSparkles(r, tp.x, tp.y, t - placedAt);
      } else {
        r.img(lentes, g.x, g.y, { frame: gfx.frame('fachero/lentes', dragging ? 'levantados' : 'normal') });
      }

      // Mensajes
      if (placed) r.text('Fachero!', w / 2, 50, C.YELLOW, { align: 'center', outline: C.INK, font: display.at(24), maxW: 140 });
      else if (timedOut) r.text('No ve nada!', w / 2, 50, C.RED, { align: 'center', outline: C.INK, font: display.at(24), maxW: 140 });
      else if (miss && t - miss.t < MISS_MS) {
        r.text(miss.dist < tol * 2.5 ? 'Casi!' : 'Ahí no!', w / 2, 222, C.WHITE, { align: 'center', outline: C.INK, font: display.at(16), maxW: 140 });
      }
    },

    debug: () => ({
      glasses: placed ? tgt() : { ...g },
      target: tgt(),
      tol,
      dragging,
      placed,
      misses,
      lastDist,
      outcome: placed ? 'win' : null,
    }),
  };
}

/** Aro punteado (animado) alrededor de cada lente, centrado en (gx, gy). */
function drawDottedGlasses(r: Renderer, gx: number, gy: number, near: boolean, t: number): void {
  const spin = Math.floor(t / 160) % 2;
  const c0 = near ? C.GREEN : C.WHITE, c1 = near ? C.WHITE : C.BLUE;
  for (const name of ['lente-izq', 'lente-der']) {
    const [dx, dy] = gfx.point('fachero/lentes', name);
    const lx = gx + dx, ly = gy + dy;
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2;
      r.rect(Math.round(lx + Math.cos(a) * GUIDE_R) - 1, Math.round(ly + Math.sin(a) * GUIDE_R) - 1, 2, 2, (i + spin) % 2 ? c0 : c1);
    }
  }
}

function drawSparkles(r: Renderer, cx: number, cy: number, dt: number): void {
  const f = Math.floor(dt / 90);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + f * 0.25;
    const rr = 28 + (f % 3) * 3;
    const x = Math.round(cx + Math.cos(a) * rr), y = Math.round(cy + Math.sin(a) * rr * 0.7);
    const c = i % 2 ? C.YELLOW : C.WHITE;
    r.rect(x - 2, y, 5, 1, c);
    r.rect(x, y - 2, 1, 5, c);
  }
}

const mod: MicrogameModule = { meta, create };
export default mod;
