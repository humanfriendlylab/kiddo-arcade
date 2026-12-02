// Sale esa (M10) - GREYBOX.
// Arriba el ticket con el pedido; abajo las 3 burgers fijas de Kiddo (CHEESE,
// MELVIN, PARK) en lugares que no cambian. Tap a la correcta = sale el pedido.
// Render procedural con la paleta real; el arte final reemplaza este archivo
// sin tocar logic.ts.
import { ellipseSpans, type Renderer } from '../../engine/fb';
import { HUD_FONT } from '../../engine/font';
import type { InputFrame } from '../../engine/input';
import { C } from '../../engine/palette';
import type { Microgame, MicrogameCtx, MicrogameModule } from '../../engine/types';
import { type Burger, hitSlot, makeOrders, newSale, ORDERS, serve, SLOTS, timeBonus } from './logic';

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

const SWAP_MS = 200; // ticket que sale / entra
const HOP_MS = 180; // salto de la burger elegida

export const meta = {
  id: 'sale-esa',
  title: 'Sale esa',
  verb: 'ELEGÍ!',
  gesture: 'tap',
  beats: 8,
  timeoutResult: 'lose',
} as const;

export function create(ctx: MicrogameCtx): Microgame {
  const sale = newSale(makeOrders(ctx.rng, ORDERS[ctx.speed]));
  let lastPick: { burger: Burger; t: number; ok: boolean } | null = null;
  let swapAt: number | null = null;
  let resolvedAt: number | null = null;

  return {
    update(input: InputFrame) {
      if (sale.outcome) return;
      for (const e of input.events) {
        if (e.type !== 'press') continue;
        const b = hitSlot(e.x, e.y);
        if (!b) continue;
        const res = serve(sale, b);
        lastPick = { burger: b, t: ctx.t, ok: res !== 'lose' };
        if (res === 'next') {
          swapAt = ctx.t;
          ctx.sfx('ok');
        } else if (res === 'win') {
          resolvedAt = ctx.t;
          ctx.sfx('win');
          ctx.resolve('win', timeBonus(ctx.t, ctx.totalMs));
        } else if (res === 'lose') {
          resolvedAt = ctx.t;
          ctx.sfx('lose');
          ctx.resolve('lose', 0);
        }
        return;
      }
    },

    render(r: Renderer) {
      const { w, h } = ctx.stage;
      const t = ctx.t;
      const timedOut = ctx.result === 'lose' && sale.outcome === null;
      drawBackdrop(r, w, h);

      // Ticket: el actual baja; el anterior se va volando a la derecha (SALE!)
      const idx = Math.min(sale.served, sale.orders.length - 1);
      const want = sale.orders[idx];
      if (swapAt !== null && t - swapAt < SWAP_MS) {
        const p = (t - swapAt) / SWAP_MS;
        drawTicket(r, 30 + Math.round(p * 140), 56, sale.orders[sale.served - 1], 'SALE!', C.GREEN, idx, sale.orders.length);
        drawTicket(r, 30, 56 - Math.round((1 - p) * 60), want, null, 0, idx + 1, sale.orders.length);
      } else {
        let stamp: string | null = null, sc = 0;
        if (sale.outcome === 'win') { stamp = 'SALE ESA!'; sc = C.GREEN; }
        else if (sale.outcome === 'lose') { stamp = 'ESA NO!'; sc = C.RED; }
        else if (timedOut) { stamp = 'SE ENFRIÓ!'; sc = C.RED; }
        const shownIdx = sale.outcome === 'win' ? sale.orders.length - 1 : idx;
        drawTicket(r, 30, 56, sale.orders[shownIdx], stamp, sc, shownIdx + 1, sale.orders.length);
      }
      drawPips(r, w / 2, 114, sale.served, sale.orders.length, sale.outcome === 'lose' || timedOut);

      // Burgers en sus lugares fijos
      for (const s of SLOTS) {
        let lift = 0;
        if (lastPick && lastPick.burger === s.burger && lastPick.ok && t - lastPick.t < HOP_MS) {
          lift = Math.round(Math.sin((Math.PI * (t - lastPick.t)) / HOP_MS) * 8);
        }
        if (sale.outcome === 'win') lift = Math.floor((t - (resolvedAt ?? 0)) / 120) % 2 === 0 ? 3 : 0;
        const picked = lastPick?.burger === s.burger;
        // Bandeja / lugar
        let ring: number | null = null;
        if (picked && lastPick!.ok && t - lastPick!.t < 250) ring = C.GREEN;
        if (sale.outcome === 'lose' && picked) ring = C.RED;
        if ((sale.outcome === 'lose' || timedOut) && s.burger === want && Math.floor(t / 150) % 2 === 0) ring = C.YELLOW;
        drawSlot(r, s.x, s.y, s.w, s.h, ring);
        drawBurger(r, s.cx, s.y + 56 - lift, s.burger);
        r.text(s.burger, s.cx, s.y + 63, C.INK, { align: 'center' });
        if (sale.outcome === 'lose' && picked) drawX(r, s.cx, s.y + 34);
      }
    },

    debug: () => ({
      orders: sale.orders,
      served: sale.served,
      want: sale.outcome ? null : sale.orders[sale.served],
      outcome: sale.outcome,
      lastPick: lastPick?.burger ?? null,
      slots: SLOTS.map((s) => ({ burger: s.burger, x: s.cx, y: s.y + s.h / 2 })),
    }),
  };
}

// ------------------------------------------------------------------ escenario
function drawBackdrop(r: Renderer, w: number, h: number): void {
  // Pared de azulejos y pasaplatos de acero
  r.rect(0, 0, w, 124, K.tile);
  for (let y = 0; y < 124; y += 16) r.rect(0, y, w, 1, K.tileShadow);
  for (let y = 0; y < 124; y += 16) for (let x = (y / 16) % 2 ? 8 : 0; x < w; x += 16) r.rect(x, y, 1, 16, K.tileShadow);
  r.rect(0, 50, w, 4, K.steelLight);
  r.rect(0, 54, w, 2, K.steelShadow);
  // Mostrador de madera
  r.rect(0, 124, w, h - 124, K.wood);
  r.rect(0, 124, w, 2, P.bunLight);
  r.rect(0, 126, w, 2, K.woodShadow);
  r.dither(0, 220, w, h - 220, K.woodShadow, 6);
}

function drawTicket(r: Renderer, x: number, y: number, b: Burger, stamp: string | null, stampC: number, n: number, total: number): void {
  const w = 100, h = 50;
  // pinza del pasaplatos
  r.rect(x + w / 2 - 6, y - 4, 12, 6, K.steel);
  r.frame(x + w / 2 - 6, y - 4, 12, 6, C.INK);
  r.rect(x, y, w, h, C.WHITE);
  r.frame(x, y, w, h, C.INK);
  // borde inferior serrucho
  for (let i = 0; i < w; i += 4) r.rect(x + i + 1, y + h, 2, 2, C.WHITE);
  r.text('KIDDO', x + 6, y + 5, C.ORANGE);
  r.text(`${n}/${total}`, x + w - 6, y + 5, C.SLATE, { align: 'right' });
  r.rect(x + 4, y + 14, w - 8, 1, C.GRAY);
  bigText(r, b, x + w / 2, y + 21, C.INK, 2);
  if (stamp) {
    const sw = r.measure(stamp) + 8;
    r.rect(x + w / 2 - sw / 2, y + h - 14, sw, 11, stampC);
    r.frame(x + w / 2 - sw / 2, y + h - 14, sw, 11, C.INK);
    r.text(stamp, x + w / 2, y + h - 12, stampC === C.GREEN ? C.INK : C.WHITE, { align: 'center' });
  }
}

function drawPips(r: Renderer, cx: number, y: number, served: number, total: number, failed: boolean): void {
  const gap = 12;
  const x0 = cx - ((total - 1) * gap) / 2;
  for (let i = 0; i < total; i++) {
    const fill = i < served ? C.GREEN : failed && i === served ? C.RED : C.CREAM;
    r.ellipse(x0 + i * gap - 4, y - 4, 8, 8, fill, C.INK);
  }
}

function drawSlot(r: Renderer, x: number, y: number, w: number, h: number, ring: number | null): void {
  // Papel de envolver bajo la burger
  r.rect(x + 3, y + 46, w - 6, 12, C.CREAM);
  r.frame(x + 3, y + 46, w - 6, 12, P.bunShadow);
  // Plaquita con el nombre
  r.rect(x + 2, y + 61, w - 4, 11, C.YELLOW_LIGHT);
  r.frame(x + 2, y + 61, w - 4, 11, C.INK);
  if (ring !== null) {
    r.frame(x, y, w, h, ring);
    r.frame(x + 1, y + 1, w - 2, h - 2, ring);
  }
}

function drawX(r: Renderer, cx: number, cy: number): void {
  for (let d = -1; d <= 1; d++) {
    r.line(cx - 14 + d, cy - 14, cx + 14 + d, cy + 14, C.RED);
    r.line(cx + 14 + d, cy - 14, cx - 14 + d, cy + 14, C.RED);
  }
}

// ------------------------------------------------------------------ burgers
// (Duplicado en en-que-bolsa: pasar a _shared/burgers cuando haya arte final.)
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
