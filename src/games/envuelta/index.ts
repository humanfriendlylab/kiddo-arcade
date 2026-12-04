// Envuelta y lista (M04). Reglas en ./logic.ts.
// Papel cuadrado Kiddo apoyado en diagonal con la burger al centro: cada esquina
// es una solapa que se pliega sobre su linea de doblez (un lado del cuadrado de
// la burger). El pliegue es un mapeo propio de la textura del papel, fila por
// fila: la solapa gira sobre el doblez (escala cos θ), se riza un poco (la punta
// se adelanta), crece con la altura (perspectiva) y pasados los 90° muestra el
// dorso. La textura es la misma imagen del papel, asi que es continua.
// Sombras: el papel sobre la mesada, la burger sobre el papel y cada solapa
// levantada sobre lo que tiene abajo; luz desde arriba a la izquierda.
// Graficos por id: envuelta/fondo, papel (frente/dorso), burger, sello.
import { display } from '../../assets/fonts';
import { gfx, type Gfx } from '../../assets/gfx';
import { blendABGR, type Renderer } from '../../engine/fb';
import type { Dir, InputFrame } from '../../engine/input';
import { C } from '../../engine/palette';
import type { Microgame, MicrogameCtx, MicrogameModule } from '../../engine/types';
import { FLAPS, FOLD_MS, foldAngle, timeBonus, wiggleAngle, WIGGLE_MS, Wrap, type Flap } from './logic';
import './placeholders';

// --- Encuadre (escenario 160x240). Ningun valor sale del tamaño de una imagen.
const CX = 80, CY = 140; // centro del paquete
const H = 36; // medio lado del cuadrado de pliegue (donde va la burger)
const D = 2 * H; // media diagonal del papel: plegadas, las 4 puntas llegan al centro
const FOCAL = 240; // perspectiva: lo que sube se agranda F/(F-z)
const CURL = 0.7; // rizo del papel al plegar (rad de adelanto de la punta)
const OVER = 0.07; // plegada, la punta pasa un poco el centro: las solapas se superponen
const BUMP = 8; // alto del bulto de la burger bajo el papel plegado
const DU = 0.5; // paso de filas del mapeo (px de papel)
const SEAL_MS = 150;
const SHAKE_MS = 140;
const LIGHT = norm3(-0.45, -0.55, 1);
const SHADOW_DIR: V = [0.5, 0.65]; // corrimiento de la sombra por px de altura

type V = [number, number];
const AXES: Record<Flap, { n: V; t: V }> = {
  top: { n: [0, -1], t: [1, 0] },
  bottom: { n: [0, 1], t: [1, 0] },
  left: { n: [-1, 0], t: [0, 1] },
  right: { n: [1, 0], t: [0, 1] },
};

export const meta = {
  id: 'envuelta',
  title: 'Envuelta y lista',
  verb: 'ENVOLVÉ!',
  gesture: 'swipe',
  beats: 8,
  timeoutResult: 'lose',
} as const;

type Outcome = 'wrapped' | 'timeout';

export function create(ctx: MicrogameCtx): Microgame {
  const wrap = new Wrap();
  let outcome: Outcome | null = null;
  const shadowBuf = new Uint8Array(ctx.stage.w * ctx.stage.h);

  /** Angulo actual de una solapa (0 abierta .. PI plegada). */
  const angle = (f: Flap, t: number): number => {
    const at = wrap.foldedAt[f];
    if (at === undefined) return 0;
    const a = foldAngle(t - at);
    const lw = wrap.lastWrong;
    if (a >= Math.PI && lw && lw.flap === f && t - lw.t < WIGGLE_MS) return wiggleAngle(t - lw.t);
    return a;
  };

  return {
    update(input: InputFrame) {
      if (outcome) return;
      for (const e of input.events) {
        if (e.type !== 'swipe') continue;
        const res = wrap.swipe(e.dir, ctx.t);
        if (res === 'wrong') ctx.sfx('wrong');
        else if (res === 'fold') ctx.sfx('fold');
        else if (res === 'done') {
          ctx.sfx('fold');
          outcome = 'wrapped';
          ctx.sfx('win');
          ctx.resolve('win', timeBonus(ctx.t, ctx.totalMs));
          return;
        }
      }
      if (ctx.t >= ctx.totalMs) {
        outcome = 'timeout';
        ctx.sfx('lose');
        ctx.resolve('lose', 0);
      }
    },

    render(r: Renderer) {
      const t = ctx.t;
      const res = ctx.result;
      const paper = gfx.get('envuelta/papel');
      r.img(gfx.get('envuelta/fondo'), 0, 0, { frame: res === 'win' ? 1 : res === 'lose' ? 2 : 0 });

      // Sacudida corta: gesto repetido (aviso) o la ultima solapa que asienta.
      const lw = wrap.lastWrong;
      const lastAt = wrap.done ? wrap.foldedAt[wrap.order[3]]! : null;
      const landing = lastAt !== null && t - lastAt >= FOLD_MS && t - lastAt < FOLD_MS + SHAKE_MS;
      const shaking = (lw && t - lw.t < SHAKE_MS && !outcome) || landing;
      const ox = shaking ? (Math.floor(t / 34) % 2 ? 1 : -1) : 0;
      r.ox += ox;

      const open = (f: Flap) => angle(f, t) === 0;
      const flat = flatPoly(open);

      // 1) sombra del papel sobre la mesada
      shadePoly(r, flat.map((v, i) => v + (i % 2 ? 3 : 2)), 70);
      // 2) papel plano: cuadrado central + solapas todavia abiertas (cara de adentro)
      r.pushMask({ poly: flat });
      r.img(paper, CX, CY, { frame: 0 });
      r.popMask();
      // 3) burger con su sombra y, mientras esta a la vista, vapor
      shadePoly(r, ellipsePoly(CX + 3, CY + 4, 28, 27), 60);
      r.img(gfx.get('envuelta/burger'), CX, CY);
      if (!wrap.done && !res) drawSteam(r, t);
      // 4) solapas en movimiento o plegadas, en el orden en que se plegaron
      for (const f of wrap.order) {
        const th = angle(f, t);
        const rows = flapRows(th);
        drawFlapShadow(r, f, rows, th, shadowBuf, ctx.stage.w, ctx.stage.h);
        drawFlap(r, paper, f, rows, th);
      }
      // 5) sello cuando asienta la ultima
      if (lastAt !== null && t - lastAt >= FOLD_MS) drawSeal(r, t - lastAt - FOLD_MS, t);
      // 6) flechas hacia adentro en las solapas abiertas (al beat)
      if (!res) {
        const bob = [0, 1, 2, 1][Math.floor((ctx.beat * 4) % 4)];
        for (const f of FLAPS) if (open(f)) drawArrow(r, f, bob);
      }
      r.ox -= ox;

      // Resultado: el fondo ya cambio de color; palabra corta arriba.
      if (res) {
        const word = outcome === 'wrapped' ? 'Lista!' : 'Se enfrió';
        r.text(word, CX, 14, res === 'win' ? C.WHITE : C.CREAM, { align: 'center', outline: C.INK, font: display.at(24), maxW: 140 });
      }
    },

    debug: () => ({
      folded: [...wrap.order],
      count: wrap.order.length,
      foldedAt: { ...wrap.foldedAt },
      wrongs: wrap.wrongs,
      outcome,
    }),
  };
}

// ------------------------------------------------------------------ geometria

/** Papel que sigue apoyado: cuadrado central + las puntas de las solapas abiertas (sentido horario). */
function flatPoly(open: (f: Flap) => boolean): number[] {
  const p: number[] = [CX - H, CY - H];
  if (open('top')) p.push(CX, CY - D);
  p.push(CX + H, CY - H);
  if (open('right')) p.push(CX + D, CY);
  p.push(CX + H, CY + H);
  if (open('bottom')) p.push(CX, CY + D);
  p.push(CX - H, CY + H);
  if (open('left')) p.push(CX - D, CY);
  return p;
}

interface Row {
  u: number; // distancia al doblez en el papel plano
  sn: number; // desplazamiento sobre la normal (u si esta abierta, -u si esta plegada)
  z: number; // altura total (rizo + bulto de la burger)
  zc: number; // altura propia de la solapa (para la sombra)
}

/** Filas de una solapa a un angulo dado: integra el rizo (la punta se adelanta) y suma el bulto de la burger al plegarse. */
function flapRows(theta: number): Row[] {
  const rows: Row[] = [];
  const w = (1 - Math.cos(theta)) / 2; // 0 abierta .. 1 plegada
  const stretch = 1 + OVER * w;
  let sn = 0, z = 0;
  for (let u = 0; u <= H + 1e-6; u += DU) {
    rows.push({ u, sn, z: z + BUMP * smooth(u / 15) * w, zc: z });
    const local = Math.min(Math.PI, theta + CURL * Math.sin(theta) * (u / H));
    sn += Math.cos(local) * DU * stretch;
    z += Math.sin(local) * DU;
  }
  return rows;
}

/** Pixeles (sobre un eje) cuyo centro cae en el desplazamiento [lo, hi] desde el centro, con signo s. */
function pixRange(c: number, s: number, lo: number, hi: number): [number, number] {
  let a = c - 0.5 + s * lo, b = c - 0.5 + s * hi;
  if (a > b) [a, b] = [b, a];
  let p0 = Math.ceil(a), p1 = Math.floor(b);
  if (p1 < p0) p0 = p1 = Math.round((a + b) / 2);
  return [p0, p1];
}

/** Dibuja una solapa ya separada del papel, fila por fila, ordenando por altura (lo mas alto tapa). */
function drawFlap(r: Renderer, paper: Gfx, f: Flap, rows: Row[], theta: number): void {
  const { n, t } = AXES[f];
  const vertical = n[0] === 0; // el doblez es horizontal: las filas son lineas horizontales
  const cn = vertical ? CY : CX, ct = vertical ? CX : CY;
  const s = vertical ? n[1] : n[0];
  const ink = r.color(C.INK);
  const white = r.color(C.WHITE);
  const order = rows.slice(0, -1).map((_, i) => i).sort((a, b) => rows[a].z + rows[a + 1].z - rows[b].z - rows[b + 1].z);
  for (const i of order) {
    const A = rows[i], B = rows[i + 1];
    const kA = FOCAL / (FOCAL - A.z), kB = FOCAL / (FOCAL - B.z);
    const k = (kA + kB) / 2;
    const [l0, l1] = pixRange(cn, s, Math.min((H + A.sn) * kA, (H + B.sn) * kB), Math.max((H + A.sn) * kA, (H + B.sn) * kB));
    // cara visible y luz (normal en el plano normal-altura)
    const dn = B.sn - A.sn, dz = B.z - A.z, len = Math.hypot(dn, dz) || 1;
    const front = dn >= 0;
    const nn = (front ? -dz : dz) / len, nz = (front ? dn : -dn) / len;
    const b = (nn * n[0] * LIGHT[0] + nn * n[1] * LIGHT[1] + nz * LIGHT[2]) / LIGHT[2];
    let shade = b > 1.08 ? -1 : b > 0.92 ? 0 : b > 0.7 ? 1 : b > 0.45 ? 2 : 3;
    if (i < 2 && theta > 0.05 && theta < 3) shade = Math.max(shade, 2); // sombra en el doblez
    const frame = front ? 0 : 1;
    const um = (A.u + B.u) / 2;
    const half = (H - um) * k;
    const [q0, q1] = pixRange(ct, 1, -half, half);
    for (let L = l0; L <= l1; L++)
      for (let q = q0; q <= q1; q++) {
        const a = (q + 0.5 - ct) / k;
        // punto del papel plano -> pixel de la textura
        const px = CX + n[0] * (H + um) + t[0] * a, py = CY + n[1] * (H + um) + t[1] * a;
        let v = texel(paper, frame, Math.floor(px - CX + paper.ax), Math.floor(py - CY + paper.ay));
        if (v >>> 24 < 128) continue;
        const edge = q === q0 || q === q1 || i === 0;
        if (edge) v = ink;
        else if (shade > 0) v = blendABGR(v, ink, [0, 36, 72, 110][shade]);
        else if (shade < 0) v = blendABGR(v, white, 64);
        const x = vertical ? q : L, y = vertical ? L : q;
        r.psetRGBA(x, y, (v | 0xff000000) >>> 0);
      }
  }
}

/** Sombra de una solapa levantada sobre lo que tiene abajo (proyectada con la luz). Plegada, queda una sombra de contacto de 1 px. */
function drawFlapShadow(r: Renderer, f: Flap, rows: Row[], theta: number, buf: Uint8Array, w: number, h: number): void {
  const { n, t } = AXES[f];
  const w01 = (1 - Math.cos(theta)) / 2;
  buf.fill(0);
  let any = false;
  for (let i = 0; i < rows.length - 1; i++) {
    const A = rows[i];
    const hgt = A.zc + 1.4 * w01;
    const um = A.u + DU / 2, half = H - um;
    const bx = CX + n[0] * (H + A.sn) + SHADOW_DIR[0] * hgt, by = CY + n[1] * (H + A.sn) + SHADOW_DIR[1] * hgt;
    const steps = Math.ceil(half * 2) + 1;
    for (let j = 0; j <= steps; j++) {
      const a = -half + (2 * half * j) / steps;
      for (const d of [0, DU]) {
        const x = Math.floor(bx + t[0] * a + n[0] * d * Math.sign(rows[i + 1].sn - A.sn || 1));
        const y = Math.floor(by + t[1] * a + n[1] * d * Math.sign(rows[i + 1].sn - A.sn || 1));
        if (x >= 0 && y >= 0 && x < w && y < h) { buf[y * w + x] = 1; any = true; }
      }
    }
  }
  if (!any) return;
  const col = ((80 << 24) | (r.color(C.INK) & 0xffffff)) >>> 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (buf[y * w + x]) r.psetRGBA(x, y, col);
}

function texel(g: Gfx, frame: number, tx: number, ty: number): number {
  if (tx < 0 || ty < 0 || tx >= g.frameW || ty >= g.frameH) return 0;
  return g.img.px[ty * g.img.w + Math.min(frame, g.frames - 1) * g.frameW + tx];
}

// ------------------------------------------------------------------ efectos

/** Poligono relleno con negro translucido (sombras). */
function shadePoly(r: Renderer, poly: number[], alpha: number): void {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let i = 0; i < poly.length; i += 2) {
    x0 = Math.min(x0, poly[i]); x1 = Math.max(x1, poly[i]);
    y0 = Math.min(y0, poly[i + 1]); y1 = Math.max(y1, poly[i + 1]);
  }
  r.pushMask({ poly });
  r.rectRGBA(x0, y0, x1 - x0 + 1, y1 - y0 + 1, ((alpha << 24) | (r.color(C.INK) & 0xffffff)) >>> 0);
  r.popMask();
}

function ellipsePoly(cx: number, cy: number, rx: number, ry: number): number[] {
  const p: number[] = [];
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2;
    p.push(cx + Math.cos(a) * rx, cy + Math.sin(a) * ry);
  }
  return p;
}

/** Vapor de la burger caliente mientras esta a la vista. */
function drawSteam(r: Renderer, t: number): void {
  for (let i = 0; i < 3; i++) {
    const p = ((t + i * 330) % 1000) / 1000;
    const x = CX - 12 + i * 12 + Math.round(Math.sin(p * 6 + i) * 2);
    const y = CY - 8 - Math.round(p * 26);
    const a = Math.round(150 * (1 - p));
    const col = ((a << 24) | (r.color(C.WHITE) & 0xffffff)) >>> 0;
    r.psetRGBA(x, y, col);
    r.psetRGBA(x, y - 1, col);
    if (p < 0.6) r.psetRGBA(x + 1, y - 1, col);
  }
}

/** Sello que cae sobre las puntas y se estampa; despues, dos destellos al beat. */
function drawSeal(r: Renderer, dt: number, t: number): void {
  const p = Math.min(1, dt / SEAL_MS);
  const s = 1 + 0.9 * (1 - p) * (1 - p);
  const g = gfx.get('envuelta/sello');
  if (p < 1) r.imgX(g, CX, CY - Math.round(10 * (1 - p)), { sx: s, sy: s });
  else r.img(g, CX, CY);
  if (p >= 1 && Math.floor(t / 120) % 2 === 0) {
    for (const [dx, dy] of [[-22, -20], [21, -18], [-20, 21], [22, 19]] as V[]) {
      r.rect(CX + dx - 2, CY + dy, 5, 1, C.YELLOW_LIGHT);
      r.rect(CX + dx, CY + dy - 2, 1, 5, C.YELLOW_LIGHT);
    }
  }
}

/** Chevron chico sobre la solapa abierta, apuntando hacia la burger. */
function drawArrow(r: Renderer, f: Flap, bob: number): void {
  const { n } = AXES[f];
  const dist = D - 15 - bob;
  const x = CX + n[0] * dist, y = CY + n[1] * dist;
  const dir: Dir = f === 'top' ? 'down' : f === 'bottom' ? 'up' : f === 'left' ? 'right' : 'left';
  // forma base apuntando hacia arriba: punta de 4 filas + cuerpo de 3
  const cells: V[] = [];
  for (let j = 0; j < 4; j++) for (let i = -j; i <= j; i++) cells.push([i, j - 3]);
  for (let j = 1; j <= 3; j++) for (let i = -1; i <= 1; i++) cells.push([i, j]);
  const tf = ([i, j]: V): V => (dir === 'up' ? [i, j] : dir === 'down' ? [i, -j] : dir === 'left' ? [j, i] : [-j, i]);
  const pts = cells.map(tf);
  for (const [i, j] of pts) r.rect(x + i - 1, y + j - 1, 3, 3, C.WHITE);
  for (const [i, j] of pts) r.pset(x + i, y + j, C.BLUE);
}

// ------------------------------------------------------------------ util
function smooth(x: number): number {
  const c = Math.max(0, Math.min(1, x));
  return c * c * (3 - 2 * c);
}
function norm3(x: number, y: number, z: number): [number, number, number] {
  const l = Math.hypot(x, y, z);
  return [x / l, y / l, z / l];
}

const mod: MicrogameModule = { meta, create };
export default mod;
