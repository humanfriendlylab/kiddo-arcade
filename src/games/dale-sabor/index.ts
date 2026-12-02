// Dale sabor (M11) - GREYBOX de Fase 1.
// Tres conos de papas y un salero que se arrastra de lado a lado. El salero
// solo larga sal mientras se mueve; cada cono tiene su barra de cobertura con
// la banda valida marcada.
import type { Renderer } from '../../engine/fb';
import { C } from '../../engine/palette';
import type { InputFrame } from '../../engine/input';
import type { Microgame, MicrogameCtx, MicrogameModule } from '../../engine/types';
import { BANDS, ZONES, clampX, evenness, sprinkle, status, zoneLevel } from './logic';

const B1 = 16;
const B2 = 32;
const K = {
  steelLight: B2 + 4, steel: B2 + 5, steelShadow: B2 + 6,
  tile: B2 + 12, tileShadow: B2 + 13,
};
const FRY = { light: B1 + 12, fill: B1 + 13, shade: B1 + 14 };

const SALT_Y = 60; // borde superior del salero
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
      const { w, h } = ctx.stage;
      const t = ctx.t;
      drawKitchen(r, w, h);

      ZONES.forEach(([a, b], i) => drawCone(r, (a + b) / 2, cov[i], band, t, outcome === 'over' && i === overZone));

      // Granos cayendo (se borran al aterrizar)
      for (const g of grains) {
        const y = FALL_FROM + (t - g.t0) * FALL_PX_PER_MS;
        if (y > LAND_Y + (g.k % 5) * 3) continue;
        r.rect(g.x, y, 1, 2, C.WHITE);
        if (g.k % 4 === 0) r.pset(g.x + 1, y, C.GRAY);
      }

      const moving = t - movedAt < 50;
      drawShaker(r, sx, SALT_Y + (moving ? (Math.floor(t / 33) % 2 ? -2 : 1) : 0), down && !outcome, moving);
      if (!down && !outcome) drawSideHint(r, sx, SALT_Y + 12, t);

      ZONES.forEach(([a, b], i) => drawBar(r, (a + b) / 2, 185, cov[i], band));

      let label = 'MOVÉ EL SALERO!', col: number = C.CREAM;
      if (outcome === 'done') { label = 'LISTO!'; col = C.YELLOW; }
      else if (outcome === 'over') { label = 'SE PASÓ!'; col = C.RED; }
      else if (outcome === 'short') { label = 'LE FALTA SAL'; col = C.RED; }
      else if (travel > 0) { label = 'MÁS!'; col = C.YELLOW; }
      r.text(label, w / 2, 206, col, { align: 'center', outline: C.INK });
    },

    debug: () => ({ coverage: [...cov], band, outcome, overZone, travel, x: sx }),
  };
}

function drawKitchen(r: Renderer, w: number, h: number): void {
  r.rect(0, 0, w, 100, K.tile);
  for (let y = 0; y < 100; y += 16) r.rect(0, y, w, 1, K.tileShadow);
  for (let y = 0; y < 100; y += 16) for (let x = (y / 16) % 2 ? 8 : 0; x < w; x += 16) r.rect(x, y, 1, 16, K.tileShadow);
  r.rect(0, 100, w, h - 100, C.CREAM);
  r.dither(0, 100, w, h - 100, C.GRAY, 4);
  r.rect(0, 100, w, 2, K.steelLight);
  r.rect(0, 102, w, 1, K.steelShadow);
  r.rect(0, 196, w, h - 196, K.steelShadow);
  r.rect(0, 196, w, 1, C.INK);
}

/** Cono de papel Kiddo con papas que asoman; la sal se ve como puntos blancos. */
function drawCone(r: Renderer, cx: number, c: number, band: readonly [number, number], t: number, burst: boolean): void {
  const top = 136, bottom = 180, half = 18;
  // papas
  const salt = Math.min(16, Math.round((c / band[1]) * 13));
  for (let i = 0; i < 7; i++) {
    const fx = Math.round(cx - 15 + i * 4.3);
    const fy = 110 + ((i * 5) % 4) * 3 + (i % 2) * 2;
    const fh = top - fy + 4;
    r.rect(fx - 1, fy - 1, 6, fh + 1, C.INK);
    r.rect(fx, fy, 4, fh, FRY.fill);
    r.rect(fx, fy, 1, fh, FRY.light);
    r.rect(fx + 3, fy + 1, 1, fh - 1, FRY.shade);
    if (salt > 0) r.dither(fx, fy, 4, fh, C.WHITE, salt, (cx | 0) + i * 3, 0);
  }
  if (burst) {
    // monton de sal de mas encima del cono
    const f = Math.floor(t / 100) % 2;
    r.ellipse(cx - 14, 104 - f, 28, 10, C.WHITE, C.GRAY);
  }
  // cono (trapecio invertido que termina en punta)
  for (let y = top; y <= bottom; y++) {
    const p = (y - top) / (bottom - top);
    const hw = Math.max(1, Math.round(half * (1 - p * 0.85)));
    // papel azul Kiddo con sombra a la derecha y una costura en diagonal
    r.rect(cx - hw, y, hw * 2, 1, C.BLUE);
    r.rect(cx + Math.round(hw * 0.4), y, Math.ceil(hw * 0.6), 1, C.BLUE_MID);
    r.pset(cx - hw + Math.round(hw * 1.2 * p) + 2, y, C.SKY);
    r.pset(cx - hw, y, C.INK);
    r.pset(cx + hw - 1, y, C.INK);
  }
  // logo: circulo naranja
  r.ellipse(cx - 5, top + 8, 10, 10, C.ORANGE, C.INK);
  r.rect(cx - half - 1, top - 1, half * 2 + 2, 3, C.CREAM);
  r.frame(cx - half - 2, top - 2, half * 2 + 4, 5, C.INK);
  r.rect(cx - 3, bottom, 6, 1, C.INK);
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

/** Salero dado vuelta: cuerpo de vidrio arriba, tapa con agujeros abajo. */
function drawShaker(r: Renderer, cx: number, y: number, held: boolean, moving: boolean): void {
  const x = Math.round(cx - 7);
  // cuerpo de vidrio con sal
  r.rect(x, y, 14, 20, C.WHITE);
  r.dither(x + 1, y + 1, 12, 10, C.GRAY, 8, x, y);
  r.rect(x + 2, y + 3, 2, 14, C.SKY_LIGHT); // brillo del vidrio
  r.frame(x - 1, y - 1, 16, 22, C.INK);
  // etiqueta naranja (se ilumina con el dedo apoyado)
  r.rect(x + 1, y + 9, 12, 5, held ? C.YELLOW : C.ORANGE);
  // tapa de acero con agujeros hacia abajo
  r.rect(x + 1, y + 21, 12, 7, held ? K.steelLight : K.steel);
  r.frame(x, y + 20, 14, 9, C.INK);
  for (let i = 0; i < 3; i++) r.pset(x + 3 + i * 4, y + 27, C.INK);
  // chorrito justo debajo mientras se mueve
  if (moving) for (let i = 0; i < 3; i++) r.rect(x + 3 + i * 4, y + 30 + (i % 2), 1, 2, C.WHITE);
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
