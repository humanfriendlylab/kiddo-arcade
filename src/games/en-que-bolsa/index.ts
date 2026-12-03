// ¿En qué bolsa? (M09).
// Las 3 burgers se ven durante el revelado; despues caen las bolsas de papel
// Kiddo (nunca se mezclan) y el ticket pregunta por una.
// Graficos por id (assets/graphics/games/en-que-bolsa/manifest.json):
// en-que-bolsa/fondo, ticket, sello, papel, bolsa, bolsa-abierta, error; burgers
// del kit shared/burger-*. Queda en codigo lo dinamico: barra del revelado,
// contornos de resaltado, caida de las bolsas y burger que sube. Zonas tactiles en logic.ts.
import { gfx } from '../../assets/gfx';
import type { Renderer } from '../../engine/fb';
import type { InputFrame } from '../../engine/input';
import { C } from '../../engine/palette';
import type { Microgame, MicrogameCtx, MicrogameModule } from '../../engine/types';
import { BURGER_GFX } from '../_shared/burgers';
import {
  answerIndex, BAG_BOTTOM, BAG_CX, BAG_TOP, BAG_W, BAG_X, bagAt, makeRound, pickBag, revealEndMs, speedBonus,
} from './logic';
import './placeholders';

const DROP_MS = 140; // caida de las bolsas al cerrarse
const BURGER_BOTTOM = 196;
const BAG_BASE = BURGER_BOTTOM + 3; // fila de apoyo de las bolsas
const TICKET_X = 80, TICKET_Y = 54; // ancla del ticket (la pinza)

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
      const t = ctx.t;
      const timedOut = ctx.result === 'lose' && outcome === null;
      const closed = t >= revealEnd;
      r.img(gfx.get('en-que-bolsa/fondo'), 0, 0);

      // Ticket: 'mira-bien' durante el revelado; despues pregunta por una burger
      const tk = 'en-que-bolsa/ticket';
      if (!closed) {
        r.img(gfx.get(tk), TICKET_X, TICKET_Y, { frame: gfx.frame(tk, 'mira-bien') });
        // reloj del revelado: barra que se vacia (solo cuenta desde el fin de la consigna)
        const p = t < ctx.msPerBeat ? 1 : Math.max(0, 1 - (t - ctx.msPerBeat) / (revealEnd - ctx.msPerBeat));
        const [bx, by] = gfx.point(tk, 'barra');
        const x = TICKET_X + bx, y = TICKET_Y + by;
        r.rect(x, y, 80, 5, C.GRAY);
        r.rect(x, y, Math.round(80 * p), 5, C.SKY);
        r.frame(x - 1, y - 1, 82, 7, C.INK);
      } else {
        r.img(gfx.get(tk), TICKET_X, TICKET_Y, { frame: gfx.frame(tk, round.asked.toLowerCase()) });
        let stamp: string | null = null;
        if (outcome === 'win') stamp = 'ahi-esta';
        else if (outcome === 'lose') stamp = 'esa-no-era';
        else if (timedOut) stamp = 'se-enfrio';
        if (stamp) {
          const [sx, sy] = gfx.point(tk, 'sello');
          r.img(gfx.get('en-que-bolsa/sello'), TICKET_X + sx, TICKET_Y + sy, { frame: gfx.frame('en-que-bolsa/sello', stamp) });
        }
      }

      for (let i = 0; i < 3; i++) {
        const cx = BAG_CX[i];
        const burger = gfx.get(BURGER_GFX[round.layout[i]]);
        if (!closed) {
          // Revelado: burger sobre su papel, a la vista
          r.img(gfx.get('en-que-bolsa/papel'), cx, BURGER_BOTTOM - 1);
          const nudge = lastIgnored && lastIgnored.bag === i && t - lastIgnored.t < 120 ? 2 : 0;
          r.img(burger, cx + nudge, BURGER_BOTTOM - 1);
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
          r.img(burger, cx, BURGER_BOTTOM - 1 - rise);
          r.img(gfx.get('en-que-bolsa/bolsa-abierta'), cx, BAG_BASE);
          if (outcome === 'lose' && i === chosen) r.img(gfx.get('en-que-bolsa/error'), cx, BURGER_BOTTOM - 46);
        } else {
          const drop = Math.round((1 - Math.min(1, (t - revealEnd) / DROP_MS)) * 70);
          r.img(gfx.get('en-que-bolsa/bolsa'), cx, BAG_BASE - drop);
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

const mod: MicrogameModule = { meta, create };
export default mod;
