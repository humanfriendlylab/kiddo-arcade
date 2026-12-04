// Cortá las papas. Logica en ./logic.ts (cortes sin tope, meta al final del tiempo).
// Graficos por id (assets/graphics/games/corta-papas/manifest.json): fondo, tabla,
// papa (tira de cortes), baston, cuchillo, guante, bandeja. Efectos por codigo:
// sacudida, astillas, lineas de impacto, vuelo de bastones, comanda con la meta.
import type { Renderer } from '../../engine/fb';
import { C } from '../../engine/palette';
import type { InputFrame } from '../../engine/input';
import type { Microgame, MicrogameCtx, MicrogameModule } from '../../engine/types';
import { gfx } from '../../assets/gfx';
import { display } from '../../assets/fonts';
import { CUT_X, CUTS_PER_POTATO, Cutter, STICKS_PER_POTATO, nextCutX, stickOffset, stickSpan, type Verdict } from './logic';
import './placeholders';

const B2 = 32;
// Composicion (px del escenario 160x240)
const PX = 26, PY = 156; // ancla de la papa: borde izquierdo, linea media
const BOARD = { x: 4, y: 118 };
const TRAY = { x: 128, y: 108 }; // ancla de la bandeja (centro abajo)
const TRAY_IN = { x: 128, y: 86 }; // donde caen los bastones (arriba de la pila)
const TICKET = { x: 6, y: 70 };
// Tiempos (ms)
const DOWN_MS = 50; // cuadro de golpe del cuchillo
const MOVE_MS = 60; // el cuchillo se corre a la proxima linea
const SHAKE_MS = 34;
const POP_MS = 50; // el baston recien cortado se separa
const ENTER_MS = 140; // la papa nueva entra desde la izquierda
const FLY_MS = 240, FLY_STAGGER = 18; // bastones a la bandeja
const ENTER_DX = 96;

export const meta = {
  id: 'corta-papas',
  title: 'Cortá las papas',
  verb: 'CORTALAS!',
  gesture: 'tap-repeat',
  beats: 8,
  timeoutResult: 'lose',
} as const;

export function create(ctx: MicrogameCtx): Microgame {
  const cutter = new Cutter(ctx.speed);
  let verdict: Verdict | null = null;

  /** Corrimiento de entrada de la papa numero p (0 = la primera) en el momento t. */
  const enterOffset = (p: number, t: number): number => {
    if (p === 0) return 0;
    const k = Math.max(0, Math.min(1, (t - cutter.doneT[p - 1]) / ENTER_MS));
    return -Math.round(ENTER_DX * (1 - k) * (1 - k));
  };

  return {
    update(input: InputFrame) {
      if (verdict) return;
      for (const e of input.events) {
        if (e.type !== 'press') continue;
        if (e.x < 0 || e.y < 0 || e.x >= ctx.stage.w || e.y >= ctx.stage.h) continue;
        const done = cutter.chop(ctx.t);
        ctx.sfx('chop');
        if (done) ctx.sfx('ok');
      }
      if (ctx.t >= ctx.totalMs) {
        verdict = cutter.judge();
        ctx.sfx(verdict.result);
        ctx.resolve(verdict.result, verdict.bonus01);
      }
    },

    render(r: Renderer) {
      const t = ctx.t;
      const res = ctx.result;
      r.img(gfx.get('corta-papas/fondo'), 0, 0, { frame: res === 'win' ? 1 : res === 'lose' ? 2 : 0 });
      drawTicket(r, cutter, t);

      // --- bandeja: cuenta las papas que ya aterrizaron
      const landAt = (d: number) => d + FLY_MS + FLY_STAGGER * (STICKS_PER_POTATO - 1);
      const landed = cutter.doneT.filter((d) => t >= landAt(d));
      const lastLand = landed.length ? landAt(landed[landed.length - 1]) : -1e9;
      r.img(gfx.get('corta-papas/bandeja'), TRAY.x, TRAY.y + (t - lastLand < 70 ? 1 : 0), { frame: Math.min(6, landed.length) });

      // --- tabla y papa (tiemblan 1 px con cada corte)
      const lastCut = cutter.cutT.length ? cutter.cutT[cutter.cutT.length - 1] : null;
      const dt = lastCut === null ? Infinity : t - lastCut;
      const sh = dt < SHAKE_MS ? (cutter.cuts % 2 ? 1 : -1) : 0;
      r.img(gfx.get('corta-papas/tabla'), BOARD.x + sh, BOARD.y);
      const px = PX + enterOffset(cutter.completed, t) + sh;
      const py = PY + (dt < SHAKE_MS ? 1 : 0);
      const n = cutter.onPotato;
      const stick = gfx.get('corta-papas/baston');
      for (let i = 0; i < n; i++) {
        const [a, b] = stickSpan(i);
        let off = stickOffset(i, n);
        if (i === n - 1 && dt < POP_MS) off = Math.round(off * (0.4 + (0.6 * dt) / POP_MS));
        r.img(stick, px + (a + b) / 2 + off, py, { frame: i % 3 });
      }
      r.img(gfx.get('corta-papas/papa'), px, py, { frame: n });
      r.img(gfx.get('corta-papas/guante'), px, py);

      // --- bastones de las papas recien terminadas volando a la bandeja
      for (let j = cutter.doneT.length - 1; j >= 0; j--) {
        const d = cutter.doneT[j];
        if (t >= landAt(d)) break;
        const from = PX + enterOffset(j, d);
        for (let i = 0; i < STICKS_PER_POTATO; i++) {
          const k = Math.max(0, Math.min(1, (t - d - i * FLY_STAGGER) / FLY_MS));
          if (k >= 1) continue;
          const [a, b] = stickSpan(i);
          const x0 = from + (a + b) / 2 + stickOffset(i, CUTS_PER_POTATO), y0 = PY;
          const x1 = TRAY_IN.x - 12 + i * 6, y1 = TRAY_IN.y;
          const e = k * k * (3 - 2 * k);
          const x = x0 + (x1 - x0) * e, y = y0 + (y1 - y0) * e - Math.sin(Math.PI * k) * 26;
          const s = 1 - 0.55 * e;
          r.imgX(stick, x, y, { frame: i % 3, sx: s, sy: s, rot: (i % 2 ? 1 : -1) * 0.9 * e });
        }
      }

      // --- cuchillo: baja en el mismo tick del toque; se corre a la proxima linea
      const cutXAt = (idx: number, atT: number) => PX + enterOffset(Math.floor(idx / CUTS_PER_POTATO), atT) + CUT_X[idx % CUTS_PER_POTATO];
      const nextX = px - sh + nextCutX(n);
      let kx = nextX, kFrame = 0;
      if (lastCut !== null && !res) {
        const lastX = cutXAt(cutter.cuts - 1, lastCut);
        if (dt < DOWN_MS) {
          kx = lastX;
          kFrame = 1;
        } else {
          const k = Math.min(1, (dt - DOWN_MS) / MOVE_MS);
          kx = Math.round(lastX + (nextX - lastX) * (1 - (1 - k) * (1 - k)));
        }
      }
      if (lastCut !== null && dt < 140) drawChips(r, cutXAt(cutter.cuts - 1, lastCut), PY - 20, dt);
      const bob = !res && kFrame === 0 && Math.floor(t / (ctx.msPerBeat / 2)) % 2 ? -1 : 0;
      r.img(gfx.get('corta-papas/cuchillo'), kx, PY + bob, { frame: kFrame });

      // --- resultado
      if (res) {
        const word = res === 'win' ? 'Listas!' : 'Faltaron';
        r.text(word, 80, 30, res === 'win' ? C.WHITE : C.CREAM, { align: 'center', outline: C.INK, font: display.at(24), maxW: 140 });
      }
    },

    debug: () => ({
      cuts: cutter.cuts,
      completed: cutter.completed,
      onPotato: cutter.onPotato,
      goal: cutter.goal,
      goalMet: cutter.goalMet,
      outcome: verdict?.result ?? null,
      bonus01: verdict?.bonus01 ?? null,
    }),
  };
}

/** Astillas y lineas de impacto en la punta del corte (como en la referencia). */
function drawChips(r: Renderer, x: number, y: number, dt: number): void {
  if (dt < 90) {
    // lineas de accion: arrancan pegadas al corte y se alejan
    const a = dt < 45 ? 4 : 8, l = dt < 45 ? 8 : 5;
    for (const [dx, dy] of [[0.7, -0.7], [1, 0], [0.25, -1]]) {
      for (const [ox, oy] of [[0, 0], [1, 0], [0, 1]]) {
        r.line(x + 6 + ox + dx * a, y + oy + dy * a, x + 6 + ox + dx * (a + l), y + oy + dy * (a + l), ox || oy ? C.ORANGE : C.YELLOW);
      }
    }
  }
  const s = dt / 1000;
  for (let i = 0; i < 5; i++) {
    const vx = (i - 2) * 40, vy = -80 - (i % 3) * 25;
    const cx = x + vx * s, cy = y + vy * s + 500 * s * s;
    r.rect(cx - 1, cy - 1, 4, 4, C.INK);
    r.rect(cx, cy, 2, 2, i % 2 ? C.WHITE : C.YELLOW_LIGHT);
  }
}

/** Comanda pegada en la pared: un icono por papa pedida; se tilda al completarla. */
function drawTicket(r: Renderer, cutter: Cutter, t: number): void {
  const g = cutter.goal, done = cutter.completed;
  const { x, y } = TICKET;
  const w = 8 + g * 14, h = 26;
  const metAt = cutter.goalMet ? cutter.doneT[g - 1] : null;
  const flash = metAt !== null && t - metAt < 360 && Math.floor((t - metAt) / 60) % 2 === 0;
  r.rect(x + 1, y + 1, w, h, C.SLATE); // sombra
  r.rect(x, y, w, h, flash ? C.YELLOW_LIGHT : C.WHITE);
  r.frame(x, y, w, h, metAt !== null ? C.GREEN : C.INK);
  for (let i = 0; i < w - 2; i += 4) r.rect(x + 1 + i, y + h - 2, 2, 1, C.GRAY); // borde picado
  r.rect(x + w / 2 - 5, y - 3, 10, 5, B2 + 5); // ganchito de acero
  r.frame(x + w / 2 - 5, y - 3, 10, 5, C.INK);
  for (let i = 0; i < g; i++) {
    const ix = x + 5 + i * 14, iy = y + 6;
    const fresh = i === done - 1 && t - cutter.doneT[i] < 120;
    if (i < done) drawFries(r, ix, iy - (fresh ? 2 : 0));
    else drawPotatoIcon(r, ix, iy);
  }
  if (done > g) {
    const bx = x + w - 4, by = y - 4;
    r.ellipse(bx - 2, by - 2, 16, 11, C.GREEN, C.INK);
    r.text(`+${done - g}`, bx + 6, by, C.WHITE, { align: 'center', outline: C.INK });
  }
}

function drawPotatoIcon(r: Renderer, x: number, y: number): void {
  r.ellipse(x, y + 4, 11, 8, C.GRAY, C.SLATE);
  r.pset(x + 3, y + 6, C.SLATE);
  r.pset(x + 7, y + 8, C.SLATE);
}

function drawFries(r: Renderer, x: number, y: number): void {
  for (let i = 0; i < 4; i++) {
    r.rect(x + 1 + i * 2, y + 1 + (i % 2), 2, 7, C.INK);
    r.rect(x + 1 + i * 2, y + 2 + (i % 2), 1, 5, C.YELLOW);
  }
  r.rect(x, y + 7, 10, 7, C.RED);
  r.frame(x, y + 7, 10, 7, C.INK);
  r.rect(x + 3, y + 9, 4, 3, C.CREAM);
}

const mod: MicrogameModule = { meta, create };
export default mod;
