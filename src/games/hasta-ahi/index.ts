// Hasta ahi (M07) - GREYBOX.
// Vaso bajo el pico de una maquina de bebida. Mantener apretado = sale el
// chorro; soltar = corta y evalua contra la banda marcada en el vaso.
import type { Renderer } from '../../engine/fb';
import { C } from '../../engine/palette';
import type { InputFrame } from '../../engine/input';
import type { Microgame, MicrogameCtx, MicrogameModule } from '../../engine/types';
import { BRIM, FillOutcome, Glass, TARGET } from './logic';

const B2 = 32; // banco cocina
const K = {
  steelLight: B2 + 4, steel: B2 + 5, steelShadow: B2 + 6,
  plate: B2 + 7, plateDark: B2 + 8, smoke: B2 + 11,
  tile: B2 + 12, tileShadow: B2 + 13,
};

// Geometria del vaso (interior): el nivel 0..100 % ocupa GH px.
const GX = 54, GW = 52, GTOP = 124, GH = 72;
const GBOT = GTOP + GH; // primera fila debajo del liquido
const CX = 80;
const NOZZLE_Y = 116; // punta del pico
const TRAY_Y = 202;

export const meta = {
  id: 'hasta-ahi',
  title: 'Hasta ahí',
  verb: 'LLENÁ!',
  gesture: 'hold-release',
  beats: 8,
  timeoutResult: 'lose',
} as const;

const levelY = (level: number) => GBOT - Math.round((GH * Math.min(BRIM, level)) / 100);

export function create(ctx: MicrogameCtx): Microgame {
  const glass = new Glass(ctx.speed, ctx.msPerBeat);
  let endT: number | null = null;

  const finish = (o: FillOutcome) => {
    endT = ctx.t;
    ctx.sfx(o === 'ok' ? 'win' : 'lose');
    ctx.resolve(o === 'ok' ? 'win' : 'lose', glass.bonus01);
  };

  return {
    update(input: InputFrame) {
      if (glass.outcome) return;
      for (const e of input.events) {
        if (e.type === 'press') {
          if (e.x < 0 || e.y < 0 || e.x >= ctx.stage.w || e.y >= ctx.stage.h) continue;
          glass.press(ctx.t);
          ctx.sfx('press');
        } else if (e.type === 'release') {
          const o = glass.release(ctx.t);
          if (o) return finish(o);
        }
      }
      const o = glass.tick(ctx.t);
      if (o) return finish(o);
      if (ctx.t >= ctx.totalMs) finish(glass.timeout());
    },

    render(r: Renderer) {
      const { w, h } = ctx.stage;
      const level = glass.outcome ? glass.level : glass.holding ? glass.levelAt(ctx.t) : 0;
      const [lo, hi] = glass.band;
      const inBand = level >= lo && level <= hi;
      const pouring = glass.holding;
      drawBackdrop(r, w, h);
      drawMachine(r, pouring, ctx.t);
      drawGlass(r, level, lo, hi, inBand && pouring, ctx.t);
      if (pouring) drawStream(r, levelY(level), ctx.t);
      if (glass.outcome === 'spill') drawSpill(r, ctx.t - (endT ?? ctx.t));
      if (glass.outcome === 'ok') drawShine(r, levelY(level), ctx.t - (endT ?? ctx.t));

      let label: string, col: number;
      switch (glass.outcome) {
        case 'ok': label = 'A PUNTO!'; col = C.YELLOW; break;
        case 'spill': label = 'SE REBALSÓ'; col = C.RED; break;
        case 'short': label = 'QUEDÓ CORTO'; col = C.RED; break;
        case 'over': label = 'TE PASASTE'; col = C.RED; break;
        case 'timeout': label = 'TIEMPO!'; col = C.RED; break;
        default:
          if (!pouring) { label = 'MANTENÉ PARA LLENAR'; col = C.CREAM; }
          else if (inBand) { label = 'SOLTÁ!'; col = C.YELLOW; }
          else if (level > hi) { label = 'SOLTÁ YA!'; col = C.RED; }
          else { label = 'LLENANDO...'; col = C.CREAM; }
      }
      r.text(label, w / 2, 218, col, { align: 'center', outline: C.INK });
    },

    debug: () => ({
      level: glass.outcome ? glass.level : glass.levelAt(ctx.t),
      holding: glass.holding,
      bandMin: glass.band[0],
      bandMax: glass.band[1],
      target: TARGET,
      outcome: glass.outcome,
      bonus01: glass.bonus01,
    }),
  };
}

function drawBackdrop(r: Renderer, w: number, h: number): void {
  r.rect(0, 0, w, TRAY_Y, K.tile);
  for (let y = 0; y < TRAY_Y; y += 16) r.rect(0, y, w, 1, K.tileShadow);
  for (let y = 0; y < TRAY_Y; y += 16) for (let x = (y / 16) % 2 ? 8 : 0; x < w; x += 16) r.rect(x, y, 1, 16, K.tileShadow);
  // Mesada de acero con rejilla de goteo
  r.rect(0, TRAY_Y, w, h - TRAY_Y, K.steel);
  r.rect(0, TRAY_Y, w, 1, K.steelLight);
  r.rect(36, TRAY_Y - 4, 88, 6, K.plate);
  r.frame(36, TRAY_Y - 4, 88, 6, C.INK);
  for (let x = 40; x < 120; x += 4) r.rect(x, TRAY_Y - 3, 2, 3, K.plateDark);
}

function drawMachine(r: Renderer, pouring: boolean, t: number): void {
  // Cuerpo de la maquina
  r.rect(40, 0, 80, 104, K.steelLight);
  r.rect(40, 96, 80, 8, K.steel);
  r.frame(39, -1, 82, 106, C.INK);
  r.rect(44, 4, 3, 90, C.WHITE);
  // Panel naranja con onda (marca de bebida)
  r.rect(54, 56, 52, 28, C.ORANGE);
  r.frame(54, 56, 52, 28, C.INK);
  for (let x = 0; x < 44; x++) r.pset(58 + x, 70 + Math.round(Math.sin(x / 4) * 3), C.CREAM);
  // Boton que se ilumina al apretar
  const lit = pouring && Math.floor(t / 120) % 2 === 0;
  r.rect(98, 88, 14, 8, pouring ? (lit ? C.YELLOW_LIGHT : C.YELLOW) : C.RED);
  r.frame(97, 87, 16, 10, C.INK);
  // Pico dispensador
  r.rect(72, 104, 16, 6, K.steelShadow);
  r.frame(71, 103, 18, 8, C.INK);
  r.rect(76, 110, 8, NOZZLE_Y - 110, K.steelShadow);
  r.frame(75, 109, 10, NOZZLE_Y - 108, C.INK);
}

function drawGlass(r: Renderer, level: number, lo: number, hi: number, hot: boolean, t: number): void {
  // Vaso: interior vidrioso, contorno, base gruesa
  r.rect(GX, GTOP, GW, GH, C.SKY_LIGHT);
  r.rect(GX + 3, GTOP + 2, 3, GH - 4, C.WHITE);
  const ly = levelY(level);
  if (level > 0) {
    // Liquido naranja con sombra abajo, espuma en la superficie y burbujas
    r.rect(GX, ly, GW, GBOT - ly, C.ORANGE);
    r.dither(GX, ly + Math.floor((GBOT - ly) / 2), GW, Math.ceil((GBOT - ly) / 2), C.ORANGE_DARK, 6);
    r.rect(GX, ly, GW, 2, C.YELLOW_LIGHT);
    for (let i = 0; i < 6; i++) {
      const by = GBOT - 2 - ((Math.floor(t / 40) + i * 11) % Math.max(1, GBOT - ly - 2));
      if (by > ly + 2) r.pset(GX + 6 + ((i * 17) % (GW - 10)), by, C.YELLOW);
    }
  }
  // Banda objetivo: lineas cortadas sobre el vaso + corchetes a ambos lados
  const yHi = levelY(hi), yLo = levelY(lo), yT = levelY(TARGET);
  const bandCol = hot ? (Math.floor(t / 90) % 2 ? C.GREEN : C.WHITE) : C.YELLOW;
  for (let x = GX; x < GX + GW; x += 4) {
    r.rect(x, yHi, 2, 1, level >= hi ? C.WHITE : bandCol);
    r.rect(x, yLo, 2, 1, level >= lo ? C.WHITE : bandCol);
  }
  if (level < lo) r.dither(GX, yHi, GW, yLo - yHi, C.YELLOW, 5, GX, GTOP);
  for (const bx of [GX - 7, GX + GW + 3]) {
    r.rect(bx, yHi - 1, 4, yLo - yHi + 3, C.INK);
    r.rect(bx + 1, yHi, 2, yLo - yHi + 1, bandCol);
  }
  // Flechitas al 85 %
  for (let i = 0; i < 3; i++) {
    r.rect(GX - 12 + i, yT - 2 + i, 1, 5 - 2 * i, C.INK);
    r.rect(GX + GW + 11 - i, yT - 2 + i, 1, 5 - 2 * i, C.INK);
  }
  // Contorno y base
  r.rect(GX - 1, GTOP - 2, 1, GH + 2, C.INK);
  r.rect(GX + GW, GTOP - 2, 1, GH + 2, C.INK);
  r.rect(GX - 2, GTOP - 3, 3, 1, C.INK);
  r.rect(GX + GW - 1, GTOP - 3, 3, 1, C.INK);
  r.rect(GX - 1, GBOT, GW + 2, 5, C.GRAY);
  r.frame(GX - 2, GBOT, GW + 4, 6, C.INK);
}

function drawStream(r: Renderer, surfaceY: number, t: number): void {
  r.rect(CX - 2, NOZZLE_Y, 4, surfaceY - NOZZLE_Y, C.ORANGE);
  r.rect(CX - 1, NOZZLE_Y, 1, surfaceY - NOZZLE_Y, C.YELLOW_LIGHT);
  // salpicadura en la superficie
  const f = Math.floor(t / 70) % 3;
  r.pset(CX - 5 - f, surfaceY - 2 - f, C.YELLOW_LIGHT);
  r.pset(CX + 4 + f, surfaceY - 1 - (2 - f), C.YELLOW_LIGHT);
  r.pset(CX - 3, surfaceY - 3 - (f % 2), C.ORANGE);
  r.pset(CX + 3, surfaceY - 4 + (f % 2), C.ORANGE);
}

function drawSpill(r: Renderer, dt: number): void {
  // El liquido cae por los costados hasta la rejilla y forma un charco
  const len = Math.min(TRAY_Y - GTOP, Math.round(dt / 4));
  for (const x of [GX - 3, GX + GW]) {
    r.rect(x, GTOP - 3, 3, len, C.ORANGE);
    r.rect(x + 1, GTOP - 3, 1, len, C.YELLOW_LIGHT);
  }
  r.rect(GX - 2, GTOP - 4, GW + 4, 3, C.ORANGE);
  r.rect(GX + 4, GTOP - 6, 10, 2, C.ORANGE);
  r.rect(GX + 30, GTOP - 7, 12, 3, C.ORANGE);
  if (len >= TRAY_Y - GTOP) {
    const pw = Math.min(140, 70 + Math.round(dt / 10));
    r.ellipse(CX - pw / 2, TRAY_Y - 2, pw, 8, C.ORANGE, C.ORANGE_DARK);
  }
}

function drawShine(r: Renderer, surfaceY: number, dt: number): void {
  // Destellos alrededor del vaso lleno a punto
  const f = Math.floor(dt / 100) % 2;
  const pts: [number, number][] = [[GX - 14, surfaceY - 10], [GX + GW + 12, surfaceY - 14], [GX + GW + 8, GBOT - 20], [GX - 10, GBOT - 30]];
  pts.forEach(([x, y], i) => {
    const s = (i + f) % 2 ? 2 : 3;
    r.rect(x - s, y, 2 * s + 1, 1, C.YELLOW_LIGHT);
    r.rect(x, y - s, 1, 2 * s + 1, C.YELLOW_LIGHT);
  });
}

const mod: MicrogameModule = { meta, create };
export default mod;
