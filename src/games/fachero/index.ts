// Fachero (M12) - GREYBOX.
// Kiddito grande en el centro, sin lentes, con un aro punteado donde van.
// Los lentes esperan abajo en su estuche: press sobre ellos -> arrastrar ->
// soltar. Dentro de la tolerancia encajan (FACHERO!); afuera quedan donde se
// soltaron. Render procedural con la paleta real (Kiddito con elipses).
import type { Renderer } from '../../engine/fb';
import { HUD_FONT } from '../../engine/font';
import type { InputFrame } from '../../engine/input';
import { C } from '../../engine/palette';
import type { Microgame, MicrogameCtx, MicrogameModule } from '../../engine/types';
import {
  canGrab, clampStage, GLASSES_START, judgeDrop, KIDDITO, LENS_D, LENS_DX, type Pt, swayX, target, TOL,
} from './logic';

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

  const tgt = () => target(ctx.speed, ctx.t, ctx.msPerBeat);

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
      const { w, h } = ctx.stage;
      const t = ctx.t;
      const timedOut = ctx.result === 'lose' && !placed;
      drawRoom(r, w, h);

      const bounce = placed && Math.floor((t - placedAt) / 120) % 2 === 0 ? -3 : 0;
      const kx = Math.round(KIDDITO.x + swayX(ctx.speed, t, ctx.msPerBeat));
      const ky = KIDDITO.y + bounce;
      const tp = { x: kx, y: ky + (tgt().y - KIDDITO.y) };
      drawKiddito(r, kx, ky, placed ? 'happy' : timedOut ? 'lost' : 'bare');

      if (!placed) {
        // Aro punteado donde van los lentes; se pone verde si soltando encaja
        const near = dragging && Math.hypot(g.x - tp.x, g.y - tp.y) <= tol;
        drawDottedGlasses(r, tp.x, tp.y, near, t);
      }

      // Estuche abajo
      r.rect(GLASSES_START.x - 30, GLASSES_START.y - 8, 60, 20, C.BLUE_MID);
      r.frame(GLASSES_START.x - 30, GLASSES_START.y - 8, 60, 20, C.INK);
      r.rect(GLASSES_START.x - 28, GLASSES_START.y - 6, 56, 3, C.BLUE);

      if (placed) {
        drawGlasses(r, tp.x, tp.y, false);
        drawSparkles(r, tp.x, tp.y, t - placedAt);
      } else {
        drawGlasses(r, g.x, g.y, dragging);
      }

      // Mensajes
      if (placed) bigText(r, 'FACHERO!', w / 2, 54, C.YELLOW, 2, C.INK);
      else if (timedOut) bigText(r, 'NO VE NADA!', w / 2, 54, C.RED, 2, C.INK);
      else if (miss && t - miss.t < MISS_MS) {
        r.text(miss.dist < tol * 2.5 ? 'CASI!' : 'AHÍ NO!', w / 2, 228, C.WHITE, { align: 'center', outline: C.INK });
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

// ------------------------------------------------------------------ escenario
function drawRoom(r: Renderer, w: number, h: number): void {
  r.rect(0, 0, w, 172, C.SKY_LIGHT);
  for (let x = 0; x < w; x += 20) r.rect(x, 0, 8, 172, C.SKY);
  r.dither(0, 0, w, 172, C.SKY_LIGHT, 6);
  r.rect(0, 172, w, h - 172, C.CREAM);
  r.rect(0, 172, w, 2, C.BLUE_MID);
  r.dither(0, 174, w, h - 174, C.GRAY, 4);
  // sombra de Kiddito
  r.ellipse(KIDDITO.x - 34, 164, 68, 10, C.GRAY);
}

type Face = 'bare' | 'happy' | 'lost';

/** Kiddito: bola naranja con contorno azul, gorra, guantes y zapatillas blancas. */
function drawKiddito(r: Renderer, kx: number, ky: number, face: Face): void {
  // zapatillas
  r.ellipse(kx - 28, ky + 30, 24, 12, C.WHITE, C.BLUE);
  r.ellipse(kx + 4, ky + 30, 24, 12, C.WHITE, C.BLUE);
  r.rect(kx - 24, ky + 38, 18, 1, C.GRAY);
  r.rect(kx + 8, ky + 38, 18, 1, C.GRAY);
  // cuerpo (contorno azul de 2 px)
  r.ellipse(kx - 39, ky - 37, 78, 74, C.BLUE);
  r.ellipse(kx - 37, ky - 35, 74, 70, C.ORANGE_DARK);
  r.ellipse(kx - 37, ky - 37, 70, 66, C.ORANGE);
  // guantes
  r.ellipse(kx - 52, ky - 2 + (face === 'happy' ? -10 : 0), 18, 16, C.WHITE, C.BLUE);
  r.ellipse(kx + 34, ky - 2 + (face === 'happy' ? -10 : 0), 18, 16, C.WHITE, C.BLUE);
  // gorra: copa azul + visera
  const cy = ky - 50;
  r.ellipse(kx - 28, cy, 56, 30, C.BLUE, C.INK);
  r.rect(kx - 30, cy + 15, 60, 6, C.BLUE_MID);
  r.frame(kx - 30, cy + 15, 60, 6, C.INK);
  r.ellipse(kx - 32, cy + 18, 64, 8, C.BLUE_MID, C.INK);
  r.rect(kx - 2, cy - 1, 4, 3, C.ORANGE);
  r.text('K', kx, cy + 6, C.WHITE, { align: 'center' });
  // ojos (sin lentes: entrecerrados, no ve nada)
  const ey = ky - 12;
  if (face === 'bare' || face === 'lost') {
    for (const s of [-1, 1]) {
      const ex = kx + s * LENS_DX;
      r.rect(ex - 3, ey, 6, 2, C.INK);
    }
    // gotita de "no veo nada"
    if (face === 'lost') { r.rect(kx + 22, ey - 6, 2, 4, C.SKY); r.rect(kx + 21, ey - 3, 4, 3, C.SKY); }
  }
  // boca
  if (face === 'lost') {
    for (let i = -5; i <= 5; i++) r.pset(kx + i, ky + 10 + Math.round(Math.abs(i) < 3 ? 0 : 1), C.INK);
  } else {
    const k = face === 'happy' ? 6 : 14;
    for (let i = -7; i <= 7; i++) r.pset(kx + i, ky + 6 + Math.round((49 - i * i) / k), C.INK);
    if (face === 'happy') r.rect(kx - 4, ky + 8, 9, 2, C.RED);
  }
}

/** Lentes redondos azules centrados en (gx, gy). */
function drawGlasses(r: Renderer, gx: number, gy: number, lifted: boolean): void {
  gx = Math.round(gx); gy = Math.round(gy);
  const R = LENS_D / 2;
  if (lifted) {
    // sombra: los lentes estan levantados (feedback de agarre)
    for (const s of [-1, 1]) r.ellipse(gx + s * LENS_DX - R + 3, gy - R + 5, LENS_D, LENS_D, C.SLATE);
  }
  r.rect(gx - 4, gy - 3, 8, 2, C.BLUE); // puente
  for (const s of [-1, 1]) {
    const lx = gx + s * LENS_DX;
    r.ellipse(lx - R, gy - R, LENS_D, LENS_D, C.BLUE);
    r.ellipse(lx - R + 2, gy - R + 2, LENS_D - 4, LENS_D - 4, C.SKY_LIGHT);
    r.dither(lx - R + 2, gy - R + 2, LENS_D - 4, LENS_D - 4, C.SKY, 5);
    r.rect(lx - 5, gy - 5, 3, 2, C.WHITE); // brillo
    r.rect(lx + s * (R + 1) - (s > 0 ? 1 : 0), gy - 3, 3, 2, C.BLUE); // patillas
  }
}

function drawDottedGlasses(r: Renderer, gx: number, gy: number, near: boolean, t: number): void {
  const R = LENS_D / 2 + 1;
  const spin = Math.floor(t / 160) % 2;
  const c0 = near ? C.GREEN : C.WHITE, c1 = near ? C.WHITE : C.BLUE;
  for (const s of [-1, 1]) {
    const lx = gx + s * LENS_DX;
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2;
      r.rect(Math.round(lx + Math.cos(a) * R) - 1, Math.round(gy + Math.sin(a) * R) - 1, 2, 2, (i + spin) % 2 ? c0 : c1);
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

/** Texto bitmap escalado con contorno (el Renderer solo dibuja la fuente a 1x). */
function bigText(r: Renderer, str: string, cx: number, y: number, c: number, s: number, outline?: number): void {
  const f = HUD_FONT;
  let w = 0;
  for (const ch of str) w += ((ch === ' ' ? f.spaceWidth : f.glyph(ch)?.w ?? f.spaceWidth) + f.spacing) * s;
  w -= f.spacing * s;
  const pass = (o: number, col: number) => {
    let x = Math.round(cx - w / 2);
    for (const ch of str) {
      const g = f.glyph(ch);
      if (ch === ' ' || !g) { x += (f.spaceWidth + f.spacing) * s; continue; }
      for (let j = 0; j < g.h; j++)
        for (let i = 0; i < g.w; i++) if (g.bits[j * g.w + i]) r.rect(x + i * s - o, y + j * s - o, s + 2 * o, s + 2 * o, col);
      x += (g.w + f.spacing) * s;
    }
  };
  if (outline !== undefined) pass(1, outline);
  pass(0, c);
}

const mod: MicrogameModule = { meta, create };
export default mod;
