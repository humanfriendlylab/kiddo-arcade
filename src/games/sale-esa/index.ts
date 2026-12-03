// Sale esa (M10).
// Arriba el ticket con el pedido; abajo las 3 burgers fijas de Kiddo (CHEESE,
// MELVIN, PARK) en lugares que no cambian. Tap a la correcta = sale el pedido.
// Graficos por id (assets/graphics/games/sale-esa/manifest.json): sale-esa/fondo,
// ticket, sello, lugar, punto, error; burgers del kit shared/burger-*.
// Queda en codigo lo dinamico: contador del ticket, contornos de resaltado,
// saltos y el ticket que entra / sale volando. Zonas tactiles en logic.ts.
import { gfx } from '../../assets/gfx';
import type { Renderer } from '../../engine/fb';
import type { InputFrame } from '../../engine/input';
import { C } from '../../engine/palette';
import type { Microgame, MicrogameCtx, MicrogameModule } from '../../engine/types';
import { BURGER_GFX } from '../_shared/burgers';
import { type Burger, hitSlot, makeOrders, newSale, ORDERS, serve, SLOTS, timeBonus } from './logic';
import './placeholders';

const SWAP_MS = 200; // ticket que sale / entra
const HOP_MS = 180; // salto de la burger elegida
const BURGER_BASE = 55; // fila de apoyo de la burger, desde el borde superior del lugar

type Stamp = 'sale' | 'sale-esa' | 'esa-no' | 'se-enfrio';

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
      const t = ctx.t;
      const timedOut = ctx.result === 'lose' && sale.outcome === null;
      r.img(gfx.get('sale-esa/fondo'), 0, 0);

      // Ticket: el actual baja; el anterior se va volando a la derecha (SALE!)
      const idx = Math.min(sale.served, sale.orders.length - 1);
      const want = sale.orders[idx];
      if (swapAt !== null && t - swapAt < SWAP_MS) {
        const p = (t - swapAt) / SWAP_MS;
        drawTicket(r, 30 + Math.round(p * 140), 56, sale.orders[sale.served - 1], 'sale', idx, sale.orders.length);
        drawTicket(r, 30, 56 - Math.round((1 - p) * 60), want, null, idx + 1, sale.orders.length);
      } else {
        let stamp: Stamp | null = null;
        if (sale.outcome === 'win') stamp = 'sale-esa';
        else if (sale.outcome === 'lose') stamp = 'esa-no';
        else if (timedOut) stamp = 'se-enfrio';
        const shownIdx = sale.outcome === 'win' ? sale.orders.length - 1 : idx;
        drawTicket(r, 30, 56, sale.orders[shownIdx], stamp, shownIdx + 1, sale.orders.length);
      }
      drawPips(r, ctx.stage.w / 2, 114,sale.served, sale.orders.length, sale.outcome === 'lose' || timedOut);

      // Burgers en sus lugares fijos
      const lugar = gfx.get('sale-esa/lugar');
      for (const s of SLOTS) {
        let lift = 0;
        if (lastPick && lastPick.burger === s.burger && lastPick.ok && t - lastPick.t < HOP_MS) {
          lift = Math.round(Math.sin((Math.PI * (t - lastPick.t)) / HOP_MS) * 8);
        }
        if (sale.outcome === 'win') lift = Math.floor((t - (resolvedAt ?? 0)) / 120) % 2 === 0 ? 3 : 0;
        const picked = lastPick?.burger === s.burger;
        // Papel y plaquita con el nombre (imagen), contorno de resaltado (codigo)
        r.img(lugar, s.cx, s.y + BURGER_BASE, { frame: gfx.frame('sale-esa/lugar', s.burger.toLowerCase()) });
        let ring: number | null = null;
        if (picked && lastPick!.ok && t - lastPick!.t < 250) ring = C.GREEN;
        if (sale.outcome === 'lose' && picked) ring = C.RED;
        if ((sale.outcome === 'lose' || timedOut) && s.burger === want && Math.floor(t / 150) % 2 === 0) ring = C.YELLOW;
        if (ring !== null) {
          r.frame(s.x, s.y, s.w, s.h, ring);
          r.frame(s.x + 1, s.y + 1, s.w - 2, s.h - 2, ring);
        }
        r.img(gfx.get(BURGER_GFX[s.burger]), s.cx, s.y + BURGER_BASE - lift);
        if (sale.outcome === 'lose' && picked) r.img(gfx.get('sale-esa/error'), s.cx, s.y + 34);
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

/** Ticket con su borde superior izquierdo en (x, y); la pinza asoma 4 px arriba. */
function drawTicket(r: Renderer, x: number, y: number, b: Burger, stamp: Stamp | null, n: number, total: number): void {
  const id = 'sale-esa/ticket';
  const ax = x + 50, ay = y - 4; // ancla del ticket: la pinza
  r.img(gfx.get(id), ax, ay, { frame: gfx.frame(id, b.toLowerCase()) });
  const [cx, cy] = gfx.point(id, 'contador');
  r.text(`${n}/${total}`, ax + cx, ay + cy, C.SLATE, { align: 'right' });
  if (stamp) {
    const [sx, sy] = gfx.point(id, 'sello');
    r.img(gfx.get('sale-esa/sello'), ax + sx, ay + sy, { frame: gfx.frame('sale-esa/sello', stamp) });
  }
}

function drawPips(r: Renderer, cx: number, y: number, served: number, total: number, failed: boolean): void {
  const gap = 12;
  const x0 = cx - ((total - 1) * gap) / 2;
  const pip = gfx.get('sale-esa/punto');
  for (let i = 0; i < total; i++) {
    const state = i < served ? 'listo' : failed && i === served ? 'error' : 'falta';
    r.img(pip, x0 + i * gap, y, { frame: gfx.frame('sale-esa/punto', state) });
  }
}

const mod: MicrogameModule = { meta, create };
export default mod;
