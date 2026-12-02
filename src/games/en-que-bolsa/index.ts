// ¿En qué bolsa? (M09) - GREYBOX.
// Las 3 burgers se ven durante el revelado; despues caen las bolsas de papel
// Kiddo (nunca se mezclan) y el ticket pregunta por una. Render procedural con
// la paleta real; el arte final reemplaza este archivo sin tocar logic.ts.
import { ellipseSpans, type Renderer } from '../../engine/fb';
import { HUD_FONT } from '../../engine/font';
import type { InputFrame } from '../../engine/input';
import { C } from '../../engine/palette';
import type { Microgame, MicrogameCtx, MicrogameModule } from '../../engine/types';
import {
  answerIndex, BAG_BOTTOM, BAG_CX, BAG_TOP, BAG_W, BAG_X, bagAt, type Burger, makeRound, pickBag, revealEndMs, speedBonus,
} from './logic';

const B1 = 16; // banco carne-pan
const B2 = 32; // banco cocina
const P = {
  rawShadow: B1 + 6, goldLight: B1 + 7, meat: B1 + 8, meatShadow: B1 + 9,
  bunLight: B1 + 12, bun: B1 + 13, bunShadow: B1 + 14, cheese: B1 + 15,
};
const K = {
  steelLight: B2 + 4, steel: B2 + 5, steelShadow: B2 + 6,
  tile: B2 + 12, tileShadow: B2 + 13, wood: B2 + 14, woodShadow: B2 + 15,
};
// Papel madera de las bolsas (derivado de madera/pan, banco 2 y 1)
const BAG = { paper: P.bunShadow, light: P.bun, shadow: K.woodShadow };

const DROP_MS = 140; // caida de las bolsas al cerrarse
const BURGER_BOTTOM = 196;

export const meta = {
  id: 'en-que-bolsa',
  title: '¿En qué bolsa?',
  verb: 'RECORDÁ!',
  gesture: 'tap',
  beats: 8,
  timeoutResult: 'lose',
} as const;

export function create(ctx: MicrogameCtx): Microgame {
  const round = makeRound(ctx.rng);
  const revealEnd = revealEndMs(ctx.speed, ctx.msPerBeat);
  const answer = answerIndex(round);
  let chosen: number | null = null;
  let chosenAt: number | null = null;
  let outcome: 'win' | 'lose' | null = null;
  let ignored = 0;
  let lastIgnored: { bag: number; t: number } | null = null;

  return {
    update(input: InputFrame) {
      if (outcome) return;
      for (const e of input.events) {
        if (e.type !== 'press') continue;
        const bag = bagAt(e.x, e.y);
        if (bag === null) continue;
        const res = pickBag(round, bag, ctx.t, revealEnd);
        if (res === 'ignored') {
          ignored++;
          lastIgnored = { bag, t: ctx.t };
          continue;
        }
        chosen = bag;
        chosenAt = ctx.t;
        outcome = res;
        ctx.sfx(res);
        ctx.resolve(res, res === 'win' ? speedBonus(ctx.t, revealEnd, ctx.totalMs) : 0);
        return;
      }
    },

    render(r: Renderer) {
      const { w, h } = ctx.stage;
      const t = ctx.t;
      const timedOut = ctx.result === 'lose' && outcome === null;
      const closed = t >= revealEnd;
      drawBackdrop(r, w, h);

      // Ticket
      if (!closed) {
        drawTicket(r, 'MIRÁ BIEN...', null, null, 0);
        // reloj del revelado: barra que se vacia (solo cuenta desde el fin de la consigna)
        const p = t < ctx.msPerBeat ? 1 : Math.max(0, 1 - (t - ctx.msPerBeat) / (revealEnd - ctx.msPerBeat));
        r.rect(40, 92, 80, 5, C.GRAY);
        r.rect(40, 92, Math.round(80 * p), 5, C.SKY);
        r.frame(39, 91, 82, 7, C.INK);
      } else {
        let stamp: string | null = null, sc = 0;
        if (outcome === 'win') { stamp = 'AHÍ ESTÁ!'; sc = C.GREEN; }
        else if (outcome === 'lose') { stamp = 'ESA NO ERA!'; sc = C.RED; }
        else if (timedOut) { stamp = 'SE ENFRIÓ!'; sc = C.RED; }
        drawTicket(r, 'DÓNDE ESTÁ', round.asked, stamp, sc);
      }

      for (let i = 0; i < 3; i++) {
        const cx = BAG_CX[i];
        const b = round.layout[i];
        if (!closed) {
          // Revelado: burger sobre su papel, a la vista
          r.rect(BAG_X[i] + 3, BURGER_BOTTOM - 8, BAG_W - 6, 12, C.CREAM);
          r.frame(BAG_X[i] + 3, BURGER_BOTTOM - 8, BAG_W - 6, 12, P.bunShadow);
          const nudge = lastIgnored && lastIgnored.bag === i && t - lastIgnored.t < 120 ? 2 : 0;
          drawBurger(r, cx + nudge, BURGER_BOTTOM, b);
          continue;
        }
        const open = (outcome !== null && (i === chosen || i === answer)) || (timedOut && i === answer);
        let ring: number | null = null;
        if (open && i === answer && outcome !== 'win' && Math.floor(t / 150) % 2 === 0) ring = C.YELLOW;
        if (open && i === chosen) ring = outcome === 'win' ? C.GREEN : C.RED;
        if (ring !== null) {
          r.frame(BAG_X[i], BAG_TOP, BAG_W, BAG_BOTTOM - BAG_TOP, ring);
          r.frame(BAG_X[i] + 1, BAG_TOP + 1, BAG_W - 2, BAG_BOTTOM - BAG_TOP - 2, ring);
        }
        if (open) {
          const since = t - (chosenAt ?? ctx.totalMs);
          const rise = Math.round(Math.min(1, Math.max(0, since) / 160) * 30);
          drawBurger(r, cx, BURGER_BOTTOM - rise, b);
          drawOpenBag(r, cx);
          if (outcome === 'lose' && i === chosen) drawX(r, cx, BURGER_BOTTOM - 46);
        } else {
          const drop = Math.round((1 - Math.min(1, (t - revealEnd) / DROP_MS)) * 70);
          drawBag(r, cx, BURGER_BOTTOM + 4 - drop);
        }
      }
    },

    debug: () => ({
      layout: round.layout,
      asked: round.asked,
      answer,
      revealEnd,
      closed: ctx.t >= revealEnd,
      chosen,
      ignored,
      outcome,
      bags: BAG_CX.map((x) => ({ x, y: (BAG_TOP + BAG_BOTTOM) / 2 })),
    }),
  };
}

// ------------------------------------------------------------------ escenario
function drawBackdrop(r: Renderer, w: number, h: number): void {
  r.rect(0, 0, w, 116, K.tile);
  for (let y = 0; y < 116; y += 16) r.rect(0, y, w, 1, K.tileShadow);
  for (let y = 0; y < 116; y += 16) for (let x = (y / 16) % 2 ? 8 : 0; x < w; x += 16) r.rect(x, y, 1, 16, K.tileShadow);
  r.rect(0, 50, w, 4, K.steelLight);
  r.rect(0, 54, w, 2, K.steelShadow);
  // Mostrador de despacho (acero) para que las bolsas de papel contrasten
  r.rect(0, 116, w, h - 116, K.steel);
  r.rect(0, 116, w, 2, K.steelLight);
  r.rect(0, 118, w, 1, K.steelShadow);
  r.dither(0, 210, w, h - 210, K.steelShadow, 6);
}

function drawTicket(r: Renderer, line1: string, name: Burger | null, stamp: string | null, stampC: number): void {
  const x = 26, y = 58, w = 108, h = 48;
  r.rect(x + w / 2 - 6, y - 4, 12, 6, K.steel);
  r.frame(x + w / 2 - 6, y - 4, 12, 6, C.INK);
  r.rect(x, y, w, h, C.WHITE);
  r.frame(x, y, w, h, C.INK);
  for (let i = 0; i < w; i += 4) r.rect(x + i + 1, y + h, 2, 2, C.WHITE);
  r.text(line1, x + w / 2, y + 7, C.SLATE, { align: 'center' });
  if (name) {
    bigText(r, `${name}?`, x + w / 2, y + 18, C.INK, 2);
  }
  if (stamp) {
    const sw = r.measure(stamp) + 8;
    r.rect(x + w / 2 - sw / 2, y + h - 13, sw, 11, stampC);
    r.frame(x + w / 2 - sw / 2, y + h - 13, sw, 11, C.INK);
    r.text(stamp, x + w / 2, y + h - 11, stampC === C.GREEN ? C.INK : C.WHITE, { align: 'center' });
  }
}

/** Bolsa de papel Kiddo cerrada, apoyada en bottom. */
function drawBag(r: Renderer, cx: number, bottom: number): void {
  const bw = 44, bh = 60;
  const x = cx - bw / 2, y = bottom - bh;
  r.rect(x, y, bw, bh, BAG.paper);
  r.rect(x + bw - 6, y, 6, bh, BAG.shadow); // fuelle lateral
  r.rect(x, y, bw, 8, BAG.light); // doblez de arriba
  for (let i = 0; i < bw; i += 4) r.rect(x + i, y - 2, 2, 2, BAG.light); // borde serrucho
  r.rect(x, y + 8, bw, 1, BAG.shadow);
  r.frame(x, y, bw, bh, C.INK);
  // sello Kiddo: Kiddito naranja con contorno azul
  const lx = cx - 3, ly = y + 30;
  r.ellipse(lx - 11, ly - 11, 22, 22, C.CREAM, C.BLUE);
  r.ellipse(lx - 8, ly - 8, 16, 16, C.ORANGE, C.BLUE);
  r.rect(lx - 4, ly - 2, 3, 3, C.BLUE);
  r.rect(lx + 2, ly - 2, 3, 3, C.BLUE);
  r.text('KIDDO', cx - 3, y + bh - 10, C.BLUE, { align: 'center' });
}

/** Bolsa abierta: solo el frente bajo, la burger asoma por arriba. */
function drawOpenBag(r: Renderer, cx: number): void {
  const bw = 44, bh = 26;
  const x = cx - bw / 2, y = BURGER_BOTTOM + 4 - bh;
  r.rect(x, y, bw, bh, BAG.paper);
  r.rect(x + bw - 6, y, 6, bh, BAG.shadow);
  for (let i = 0; i < bw; i += 4) r.rect(x + i, y - 2, 2, 2, BAG.paper);
  r.frame(x, y, bw, bh, C.INK);
  r.text('KIDDO', cx - 3, y + bh - 10, C.BLUE, { align: 'center' });
}

function drawX(r: Renderer, cx: number, cy: number): void {
  for (let d = -1; d <= 1; d++) {
    r.line(cx - 12 + d, cy - 12, cx + 12 + d, cy + 12, C.RED);
    r.line(cx + 12 + d, cy - 12, cx - 12 + d, cy + 12, C.RED);
  }
}

// ------------------------------------------------------------------ burgers
// (Copia de sale-esa: pasar a _shared/burgers cuando haya arte final.)
function pill(r: Renderer, x: number, y: number, w: number, h: number, fill: number, ol: number = C.INK): void {
  r.rect(x + 1, y, w - 2, h, fill);
  r.rect(x, y + 1, w, h - 2, fill);
  r.rect(x + 1, y, w - 2, 1, ol);
  r.rect(x + 1, y + h - 1, w - 2, 1, ol);
  r.rect(x, y + 1, 1, h - 2, ol);
  r.rect(x + w - 1, y + 1, 1, h - 2, ol);
}

function dome(r: Renderer, x: number, y: number, w: number, h: number): void {
  const s = ellipseSpans(w, h * 2);
  for (let j = 0; j < h; j++) {
    const a = s[j * 2], b = s[j * 2 + 1];
    r.rect(x + a, y + j, b - a, 1, P.bun);
    const pa = j > 0 ? s[(j - 1) * 2] : b;
    const ea = Math.max(a + 1, Math.min(pa, b));
    r.rect(x + a, y + j, ea - a, 1, C.INK);
    r.rect(x + w - ea, y + j, ea - a, 1, C.INK);
  }
  r.rect(x, y + h - 1, w, 1, C.INK);
  r.dither(x + 6, y + 2, w * 0.45, 4, P.bunLight, 8, x, y);
  for (const [sx, sy] of [[10, 4], [18, 2], [26, 4], [32, 7], [14, 8], [22, 6]]) r.rect(x + sx, y + sy, 2, 1, C.CREAM);
}

/** Burger de costado, centrada en cx, apoyada en bottom. 44 px de ancho. */
function drawBurger(r: Renderer, cx: number, bottom: number, b: Burger): void {
  const L = cx - 22, W = 44;
  let y = bottom;
  // pan inferior
  y -= 8; pill(r, L + 1, y, W - 2, 8, P.bun); r.rect(L + 2, y + 5, W - 4, 2, P.bunShadow);
  // carne
  y -= 6; pill(r, L, y, W, 7, P.meat); r.dither(L + 3, y + 1, W - 6, 2, P.goldLight, 6, L, y);
  if (b === 'CHEESE') {
    // queso amarillo con chorreadas
    y -= 4;
    r.rect(L - 1, y, W + 2, 4, P.cheese);
    r.rect(L - 1, y, W + 2, 1, C.INK);
    for (const dx of [5, 16, 29, 38]) { r.rect(L + dx, y + 4, 3, 3, P.cheese); r.pset(L + dx + 1, y + 7, P.cheese); }
    r.rect(L - 1, y + 1, 1, 3, C.INK); r.rect(L + W, y + 1, 1, 3, C.INK);
  } else if (b === 'MELVIN') {
    // panceta ahumada (ondas rojo-marron) + cebolla crispy dorada
    y -= 5;
    for (let i = 0; i < W; i++) {
      const o = Math.round(Math.sin(i / 3) * 1);
      r.rect(L + i, y + o + 1, 1, 4, (i >> 2) % 2 ? C.RED : P.rawShadow);
    }
    r.rect(L, y + 1, 1, 4, C.INK); r.rect(L + W - 1, y + 1, 1, 4, C.INK);
    y -= 5;
    for (let i = 0; i < W - 2; i++) {
      const top = (i * 7) % 3;
      r.rect(L + 1 + i, y + top, 1, 5 - top, i % 3 === 0 ? P.goldLight : i % 3 === 1 ? C.YELLOW : P.bunShadow);
    }
  } else {
    // PARK: Kiddo Sauce, tomate, cebolla y lechuga
    y -= 2; r.rect(L + 1, y, W - 2, 2, C.ORANGE);
    for (const dx of [8, 24, 34]) r.rect(L + dx, y + 2, 2, 2, C.ORANGE);
    y -= 5; pill(r, L + 2, y, W - 4, 5, C.RED); r.rect(L + 6, y + 1, 3, 1, C.CREAM); r.rect(L + 26, y + 1, 3, 1, C.CREAM);
    y -= 2; r.rect(L + 3, y, W - 6, 2, C.CREAM); r.rect(L + 3, y + 1, W - 6, 1, C.GRAY);
    y -= 4;
    for (let i = -1; i < W + 1; i++) {
      const o = (i >> 1) % 2;
      r.rect(L + i, y + o, 1, 4 - o, C.GREEN);
      r.pset(L + i, y + 4, o ? C.GREEN : P.rawShadow);
    }
    r.rect(L - 1, y, W + 2, 1, C.INK);
  }
  // pan superior
  dome(r, L + 1, y - 14, W - 2, 14);
}

/** Texto bitmap escalado (el Renderer solo dibuja la fuente a 1x). */
function bigText(r: Renderer, str: string, cx: number, y: number, c: number, s: number): void {
  const f = HUD_FONT;
  let w = 0;
  for (const ch of str) w += ((ch === ' ' ? f.spaceWidth : f.glyph(ch)?.w ?? f.spaceWidth) + f.spacing) * s;
  w -= f.spacing * s;
  let x = Math.round(cx - w / 2);
  for (const ch of str) {
    const g = f.glyph(ch);
    if (ch === ' ' || !g) { x += (f.spaceWidth + f.spacing) * s; continue; }
    for (let j = 0; j < g.h; j++) for (let i = 0; i < g.w; i++) if (g.bits[j * g.w + i]) r.rect(x + i * s, y + j * s, s, s, c);
    x += (g.w + f.spacing) * s;
  }
}

const mod: MicrogameModule = { meta, create };
export default mod;
