// Dale sabor (M11).
// Tres conos de papas y un salero que se arrastra de lado a lado. El salero
// solo larga sal mientras se mueve; cada cono tiene su barra de cobertura con
// la banda valida marcada.
// Graficos por id (assets/graphics/games/dale-sabor/manifest.json): dale-sabor/
// fondo, cono, salero, sal-desbordada. Por codigo: sal sobre las papas (dither
// dentro del cuadro 'zona-sal' del cono), granos que caen, barras, flechitas, textos.
// Cada cono se dibuja centrado en su zona de ZONES (logic.ts) y mide ZONE_W.
import type { Renderer } from '../../engine/fb';
import { C } from '../../engine/palette';
import type { InputFrame } from '../../engine/input';
import type { Microgame, MicrogameCtx, MicrogameModule } from '../../engine/types';
import { gfx } from '../../assets/gfx';
import { display } from '../../assets/fonts';
import { BANDS, ZONES, ZONE_W, clampX, evenness, sprinkle, status, zoneLevel } from './logic';
import './placeholders';

/** Centro de cada cono en x: el medio de su zona de juego. */
export const coneX = (i: number): number => (ZONES[i][0] + ZONES[i][1]) / 2;
const CONE_Y = 136; // boca de los conos (ancla de dale-sabor/cono)
const PILE_Y = 114; // base de la sal desbordada, sobre las papas
const SALT_Y = 60; // borde superior del salero
const SPOUT_Y = SALT_Y + 27; // tapa del salero (ancla de dale-sabor/salero)
const FALL_FROM = 90;
const LAND_Y = 108;
const FALL_PX_PER_MS = 0.14;
const MAX_PARTICLES = 140;

export const meta = {
  id: 'dale-sabor',
  title: 'Dale sabor',
  verb: 'SAZONÁ!',
  gesture: 'drag-x',
  beats: 8,
  timeoutResult: 'lose',
} as const;

type Outcome = 'done' | 'over' | 'short';
interface Grain { x: number; t0: number; k: number }

/** Hash entero barato para dispersar granos sin tocar ctx.rng. */
const hash = (n: number) => {
  let h = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b);
  h ^= h >>> 13;
  return (Math.imul(h, 0xc2b2ae35) >>> 0) / 4294967296;
};

export function create(ctx: MicrogameCtx): Microgame {
  const band = BANDS[ctx.speed];
  const cov = [0, 0, 0];
  let sx = 80; // posicion del salero
  let down = false;
  let movedAt = -1e9; // ultimo tick con emision (para sacudir el salero)
  let outcome: Outcome | null = null;
  let overZone = -1;
  let travel = 0; // px recorridos (telemetria)
  let grainN = 0;
  const grains: Grain[] = [];

  const emit = (xa: number, xb: number) => {
    const d = Math.abs(xb - xa);
    if (d <= 0) return;
    sprinkle(cov, xa, xb);
    travel += d;
    movedAt = ctx.t;
    const n = Math.max(1, Math.round(d / 3));
    for (let i = 0; i < n; i++) {
      const k = grainN++;
      const x = xa + ((xb - xa) * (i + 0.5)) / n + (hash(k) - 0.5) * 8;
      grains.push({ x, t0: ctx.t - hash(k + 7777) * 40, k });
    }
    if (grains.length > MAX_PARTICLES) grains.splice(0, grains.length - MAX_PARTICLES);
  };

  const check = (): boolean => {
    const s = status(cov, band);
    if (s === 'over') {
      outcome = 'over';
      overZone = cov.findIndex((c) => zoneLevel(c, band) === 'over');
      ctx.sfx('lose');
      ctx.resolve('lose', 0);
      return true;
    }
    if (s === 'done') {
      outcome = 'done';
      ctx.sfx('win');
      ctx.resolve('win', evenness(cov, band));
      return true;
    }
    return false;
  };

  return {
    update(input: InputFrame) {
      if (outcome) return;
      for (const e of input.events) {
        if (e.type === 'press') {
          if (e.x < 0 || e.y < 0 || e.x >= ctx.stage.w || e.y >= ctx.stage.h) continue;
          // El salero salta bajo el dedo sin largar sal: solo emite al moverse.
          down = true;
          sx = clampX(e.x);
        } else if ((e.type === 'move' || e.type === 'release') && down) {
          const nx = clampX(e.x);
          emit(sx, nx);
          sx = nx;
          if (e.type === 'release') down = false;
          if (check()) return;
        }
      }
      if (ctx.t >= ctx.totalMs) {
        outcome = 'short';
        ctx.sfx('lose');
        ctx.resolve('lose', 0);
      }
    },

    render(r: Renderer) {
      const { w } = ctx.stage;
      const t = ctx.t;
      r.img(gfx.get('dale-sabor/fondo'), 0, 0);

      ZONES.forEach((_, i) => drawCone(r, coneX(i), ctx.stage.h, cov[i], band, t, outcome === 'over' && i === overZone));

      // Granos cayendo (se borran al aterrizar)
      for (const g of grains) {
        const y = FALL_FROM + (t - g.t0) * FALL_PX_PER_MS;
        if (y > LAND_Y + (g.k % 5) * 3) continue;
        r.rect(g.x, y, 1, 2, C.WHITE);
        if (g.k % 4 === 0) r.pset(g.x + 1, y, C.GRAY);
      }

      const moving = t - movedAt < 50;
      const held = down && !outcome;
      const shake = moving ? (Math.floor(t / 33) % 2 ? -2 : 1) : 0;
      r.img(gfx.get('dale-sabor/salero'), sx, SPOUT_Y + shake, {
        frame: gfx.frame('dale-sabor/salero', moving ? 'agitando' : held ? 'agarrado' : 'quieto'),
      });
      if (!down && !outcome) drawSideHint(r, sx, SALT_Y + 12, t);

      ZONES.forEach((_, i) => drawBar(r, coneX(i), 185, cov[i], band));

      let label = 'Mové el salero!', col: number = C.CREAM;
      if (outcome === 'done') { label = 'Listo!'; col = C.YELLOW; }
      else if (outcome === 'over') { label = 'Se pasó!'; col = C.RED; }
      else if (outcome === 'short') { label = 'Le falta sal'; col = C.RED; }
      else if (travel > 0) { label = 'Más!'; col = C.YELLOW; }
      r.text(label, w / 2, 202, col, { align: 'center', outline: C.INK, font: display.at(16), maxW: 140 });
    },

    debug: () => ({ coverage: [...cov], band, outcome, overZone, travel, x: sx }),
  };
}

/**
 * Cono con papas (recurso) + la sal por codigo: puntitos blancos dentro del
 * cuadro 'zona-sal', mas densos cuanta mas cobertura. Si se paso, la montañita
 * de sal desbordada tiembla encima.
 */
function drawCone(r: Renderer, cx: number, stageH: number, c: number, band: readonly [number, number], t: number, burst: boolean): void {
  const cone = gfx.get('dale-sabor/cono');
  r.img(cone, cx, CONE_Y, { frame: gfx.frame('dale-sabor/cono', 'cono') });
  const salt = Math.min(16, Math.round((c / band[1]) * 13));
  if (salt > 0) {
    r.pushMask({ image: cone, frame: gfx.frame('dale-sabor/cono', 'zona-sal'), x: cx, y: CONE_Y });
    r.dither(cx - ZONE_W / 2, 0, ZONE_W, stageH, C.WHITE, salt, cx, 0);
    r.popMask();
  }
  if (burst) r.img(gfx.get('dale-sabor/sal-desbordada'), cx, PILE_Y - (Math.floor(t / 100) % 2));
}

/** Barra de cobertura con la banda valida marcada. */
function drawBar(r: Renderer, cx: number, y: number, c: number, band: readonly [number, number]): void {
  const bw = 42, bh = 8, x = Math.round(cx - bw / 2);
  const px = (v: number) => x + 1 + Math.round(((bw - 2) * Math.min(100, v)) / 100);
  r.rect(x, y, bw, bh, C.INK);
  r.rect(px(band[0]), y + 1, px(band[1]) - px(band[0]), bh - 2, C.SLATE);
  const lvl = zoneLevel(c, band);
  const fill = lvl === 'over' ? C.RED : lvl === 'ok' ? C.GREEN : C.SKY;
  if (c > 0) r.rect(x + 1, y + 1, Math.max(1, px(c) - x - 1), bh - 2, fill);
  r.rect(px(band[0]), y - 3, 1, bh + 6, C.WHITE);
  r.rect(px(band[1]) - 1, y - 3, 1, bh + 6, C.RED);
  r.frame(x - 1, y - 1, bw + 2, bh + 2, C.CREAM);
}

/** Flechitas izquierda/derecha que invitan a arrastrar. */
function drawSideHint(r: Renderer, cx: number, y: number, t: number): void {
  const off = Math.floor(t / 160) % 3;
  for (let i = 0; i < 4; i++) {
    r.pset(cx - 13 - off + i, y - i, C.WHITE); r.pset(cx - 13 - off + i, y + i, C.WHITE);
    r.pset(cx + 12 + off - i, y - i, C.WHITE); r.pset(cx + 12 + off - i, y + i, C.WHITE);
    r.pset(cx - 13 - off + i, y - i + 1, C.INK); r.pset(cx + 12 + off - i, y - i + 1, C.INK);
  }
}

const mod: MicrogameModule = { meta, create };
export default mod;
