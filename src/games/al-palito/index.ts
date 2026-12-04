// Al palito (M13): embocar el aro de cebolla en el pico de la botella de Kiddo Sauce.
// Pseudo-3D sin motor 3D (reglas y camara en ./logic.ts):
// - escala por profundidad s = f/(f+z) y aplanado del aro segun el angulo de vista;
// - trayectoria en arco interpolada (z lineal, y parabolica): se ve frenar al alejarse;
// - orden de capas por profundidad (algoritmo del pintor) y oclusion: el aro que
//   entra se dibuja en dos mitades, la de atras detras de la botella;
// - sombra en el mostrador que acompaña al aro (por codigo).
// Graficos por id: al-palito/fondo, botella, aro, guante. El arte tiene tamaño fijo:
// la tolerancia vive solo en logic.ts.
import type { Renderer } from '../../engine/fb';
import { ellipseSpans } from '../../engine/fb';
import { C } from '../../engine/palette';
import type { InputFrame } from '../../engine/input';
import type { Microgame, MicrogameCtx, MicrogameModule } from '../../engine/types';
import { gfx } from '../../assets/gfx';
import { display } from '../../assets/fonts';
import {
  BOTTLE, CAM, EXTRA_RING_POINTS, HAND, PICO_Y, RingToss, aimAt, handXAt, makeSetup, poseAt, project, type Throw, type Vec3,
} from './logic';
import './placeholders';

const FR = { entero: 0, atras: 1, adelante: 2 } as const;
const GL = { sostiene: 0, suelta: 1 } as const;
/** Radio del aro en el mundo (para la sombra). */
const RING_R = 24;
const HAND_Y = project({ x: 0, y: HAND.y, z: HAND.z }).y;

export const meta = {
  id: 'al-palito',
  title: 'Al palito',
  verb: 'EMBOCÁ!',
  gesture: 'tap',
  beats: 8,
  timeoutResult: 'lose',
} as const;

type End = 'win' | 'misses' | 'timeout';

/** Seno del angulo con que la camara ve un plano horizontal en (y, z). */
const viewSin = (y: number, z: number) => {
  const a = Math.atan2(CAM.eye - y, CAM.f + z);
  return Math.max(0.05, Math.sin(a));
};
const VIEW0 = viewSin(HAND.y, HAND.z);
/** Aplanado del aro respecto de como se ve en la mano (suavizado para que siga leyendose). */
const flatten = (y: number, z: number) => Math.min(1.05, Math.max(0.6, Math.sqrt(viewSin(y, z) / VIEW0)));

export function create(ctx: MicrogameCtx): Microgame {
  const S = makeSetup(ctx.rng, ctx.speed, ctx.msPerBeat);
  const toss = new RingToss(S);
  const mpb = ctx.msPerBeat;
  let end: End | null = null;

  const finish = (e: End) => {
    end = e;
    ctx.sfx(e === 'win' ? 'win' : 'lose');
    ctx.resolve(e === 'win' ? 'win' : 'lose', e === 'win' ? toss.bonus01 : 0, e === 'win' ? toss.extraPoints() : 0);
  };

  return {
    update(input: InputFrame) {
      if (end) return;
      const t = ctx.t;
      // cada aro que entra suma; se sigue tirando hasta que no queden aros o se acabe el reloj
      const ev = toss.update(t);
      if (ev === 'hit') ctx.sfx('emboca');
      if (ev === 'miss' && !toss.outcome) ctx.sfx('miss');
      if (toss.outcome) return finish(toss.outcome === 'hit' ? 'win' : 'misses');
      for (const e of input.events) {
        if (e.type !== 'press') continue;
        if (e.x < 0 || e.y < 0 || e.x >= ctx.stage.w || e.y >= ctx.stage.h) continue;
        if (toss.throw(t)) ctx.sfx('drop');
      }
      if (t >= ctx.totalMs) finish(toss.timeout(t) === 'hit' ? 'win' : 'timeout');
    },

    render(r: Renderer) {
      const t = ctx.t;
      const aro = gfx.get('al-palito/aro');
      const bottle = gfx.get('al-palito/botella');
      r.img(gfx.get('al-palito/fondo'), 0, 0, { frame: end === 'win' ? 1 : end ? 2 : 0 });

      const base = project({ x: S.bottleX, y: 0, z: BOTTLE.z });
      const last = toss.throws[toss.throws.length - 1] as Throw | undefined;
      // impacto: sacudida de 1 px de la botella (y del aro) cuando el aro la toca
      const since = last ? t - last.contactAt : Infinity;
      const shake = last?.kind !== 'out' && since >= 0 && since < 130 ? (Math.floor(t / 33) % 2 ? 1 : -1) : 0;

      /** Dibuja un aro en el mundo (escala por profundidad + aplanado + giro). */
      const ring = (p: Vec3, frame: number, spin = 0, squash = 1, dx = 0) => {
        const sp = project(p);
        r.imgX(aro, sp.x + dx, sp.y, { frame, sx: sp.s, sy: sp.s * flatten(p.y, p.z) * squash, rot: spin });
      };

      // --- sombras sobre el mostrador (por codigo): se achican y aclaran con la altura
      shadow(r, base.x, base.y, 26, 5, 9);
      for (const th of toss.throws) {
        const { pos } = poseAt(th, t, S);
        const g = project({ x: pos.x, y: 0, z: pos.z });
        const w = 2 * RING_R * g.s * (0.9 - Math.min(0.35, pos.y / 400));
        const lvl = pos.y < 1 ? 10 : Math.round(8 - Math.min(5, pos.y / 30));
        shadow(r, g.x, g.y + 1, w, Math.max(2, w * 0.58 * flatten(0, pos.z)), lvl, 0.5);
      }

      // --- guia de punteria (sutil, sobre el mostrador)
      const ready = toss.ready(t) && !end;
      if (ready) guide(r, t, S);

      // --- objetos ordenados por profundidad (el mas lejano primero)
      const items: { z: number; draw: () => void }[] = [];
      let wob = 0, sq = 1;
      if (last && since >= 0) {
        if (last.kind === 'cap') wob = Math.sin(since / 40) * 0.16 * Math.max(0, 1 - since / (0.6 * mpb));
        if (last.kind === 'in') {
          const s2 = t - last.restAt;
          if (s2 >= 0 && s2 < 140) sq = 0.92;
        }
      }
      items.push({ z: BOTTLE.z, draw: () => r.imgX(bottle, base.x + shake, base.y, { rot: wob, sy: sq, sx: sq < 1 ? 1.07 : 1 }) });
      for (const th of toss.throws) {
        const pose = poseAt(th, t, S);
        const { pos, phase, k } = pose;
        const dt = t - th.t0;
        if (th.kind === 'in' && phase !== 'air') {
          // oclusion: mitad de atras detras de la botella, mitad de adelante delante
          // los de arriba de la pila se dibujan despues (tapan al de abajo)
          const o = th.stack * 0.001;
          items.push({ z: BOTTLE.z + 0.01 - o, draw: () => ring(pos, FR.atras, 0, 1, shake) });
          items.push({ z: BOTTLE.z - 0.01 - o, draw: () => ring(pos, FR.adelante, 0, 1, shake) });
          continue;
        }
        let spin = 0, squash = 1;
        if (phase === 'air') {
          // el aro gira sobre si mismo (bambolea) y se inclina hacia donde va
          const w = Math.sin(dt / 55);
          squash = 0.86 + 0.14 * w;
          spin = Math.max(-0.25, Math.min(0.25, (th.aim - th.hx) / 260)) + 0.06 * Math.sin(dt / 70);
        } else if (phase === 'tumble') {
          // da vueltas en el aire y cae plano
          squash = 0.3 + 0.7 * Math.abs(Math.cos(k * Math.PI * (th.kind === 'cap' ? 2 : 1)));
          spin = (Math.sign(th.dx) || 1) * Math.sin(k * Math.PI) * 0.5;
        }
        items.push({ z: pos.z, draw: () => {
          if (phase === 'air') trail(r, th, t, S);
          ring(pos, FR.entero, spin, squash);
        } });
      }
      items.sort((a, b) => b.z - a.z);
      for (const it of items) it.draw();

      // --- efectos de contacto
      if (last && since >= 0) {
        const pico = project({ x: last.kind === 'in' ? S.bottleX : last.aim, y: PICO_Y, z: BOTTLE.z });
        if (last.kind === 'cap' && since < 160) star(r, pico.x, pico.y - 1, since < 80 ? 4 : 3, C.WHITE);
        if (last.kind === 'in' && since < 100) star(r, pico.x, pico.y - 2, 2, C.WHITE);
        if (last.kind === 'in' && t >= last.restAt) sparkles(r, base.x, base.y - BOTTLE.hombroPx, t, t - last.restAt);
        if (last.kind === 'out' && since < 140) puff(r, poseAt(last, t, S).pos, since);
      }

      // --- aro de repuesto en la canasta del fondo (puntos del manifiesto): inclinado
      // como el labio de adelante, que tapa lo que queda debajo de esa linea
      const spare = toss.spare();
      if (spare > 0) {
        const [cx, cy] = gfx.point('al-palito/fondo', 'canasta');
        const [ax, ay] = gfx.point('al-palito/fondo', 'labio-izq');
        const [bx, by] = gfx.point('al-palito/fondo', 'labio-der');
        const m = (by - ay) / (bx - ax || 1);
        const L = ax - 40, R = bx + 40;
        r.pushMask({ poly: [L, 0, R, 0, R, ay + m * (R - ax), L, ay + m * (L - ax)] });
        // con dos de repuesto, el de atras asoma un poco mas arriba y corrido
        for (let i = spare - 1; i >= 0; i--) r.imgX(aro, cx + i * 7, cy - i * 3, { sx: 0.75, sy: 0.6, rot: Math.atan(m) });
        r.popMask();
      }

      // --- +puntos de cada aro de mas que entra (sube y se desvanece)
      for (const th of toss.throws) {
        if (th.kind !== 'in' || th.stack < 1) continue;
        const age = t - th.contactAt;
        if (age < 0 || age > 700) continue;
        const top = project({ x: S.bottleX, y: PICO_Y, z: BOTTLE.z });
        r.text(`+${EXTRA_RING_POINTS}`, top.x, top.y - 22 - Math.round(age / 40), age < 90 ? C.WHITE : C.YELLOW, { align: 'center', outline: C.INK, font: display.at(16), maxW: 140 });
      }

      // --- guante de Kiddito con el aro en primer plano
      const g = gfx.get('al-palito/guante');
      if (toss.hasRing() && !end) {
        const rising = Math.max(0, Math.min(1, 1 - (toss.readyAt - t) / S.reloadMs));
        const up = toss.throws.length === 0 ? 1 : rising;
        const hx = CAM.cx + handXAt(t, S);
        const bob = ready && (ctx.beat % 1) < 0.18 ? 1 : 0;
        const y = HAND_Y + Math.round((1 - up) ** 2 * 80) + bob; // sube rapido y asienta
        r.img(aro, hx, y);
        r.img(g, hx, y, { frame: GL.sostiene });
      } else if (last) {
        // empuje hacia adelante al soltar y despues baja fuera de cuadro
        const dt = t - last.t0;
        const push = dt < 90 ? Math.sin((Math.PI * dt) / 90) : 0;
        const drop = dt < 90 ? 0 : Math.min(1, (dt - 90) / (0.6 * mpb)) ** 2;
        if (drop < 1) {
          const hx = CAM.cx + last.hx + (last.aim - last.hx) * 0.15 * push;
          r.imgX(g, hx, HAND_Y - 8 * push + 90 * drop, { frame: GL.suelta, sx: 1 - 0.08 * push, sy: 1 - 0.08 * push });
        }
      } else if (end) {
        // timeout sin lanzar: el aro sigue en la mano
        r.img(aro, CAM.cx + handXAt(t, S), HAND_Y);
        r.img(g, CAM.cx + handXAt(t, S), HAND_Y, { frame: GL.sostiene });
      }

      // --- resultado (refuerzo; el fondo y el aro ya lo cuentan)
      if (end) {
        const word = end === 'win' ? (['Adentro!', 'Doble!', 'Triple!'][toss.hits - 1] ?? 'Adentro!') : end === 'misses' ? 'Afuera!' : 'Tiempo!';
        r.text(word, ctx.stage.w / 2, 30, end === 'win' ? C.WHITE : C.CREAM, { align: 'center', outline: C.INK, font: display.at(20), maxW: 140 });
      }
    },

    debug: () => ({
      aim: aimAt(ctx.t, S),
      bottleX: S.bottleX,
      tol: S.tol,
      periodMs: S.periodMs,
      flightMs: S.flightMs,
      ready: toss.ready(ctx.t),
      flying: toss.flying !== null,
      kind: toss.throws.length ? toss.throws[toss.throws.length - 1].kind : null,
      throws: toss.throws.length,
      misses: toss.misses,
      hits: toss.hits,
      extra: toss.extraPoints(),
      outcome: end,
      bonus01: toss.bonus01,
    }),
  };
}

/** Sombra eliptica con trama (sirve sobre cualquier color del mostrador). hole: fraccion hueca (sombra de un aro). */
function shadow(r: Renderer, cx: number, cy: number, w: number, h: number, level: number, hole = 0): void {
  const W = Math.max(2, Math.round(w)), H = Math.max(1, Math.round(h));
  const X = Math.round(cx - W / 2), Y = Math.round(cy - H / 2);
  const sp = ellipseSpans(W, H);
  const hw = Math.round(W * hole), hh = Math.round(H * hole);
  const hs = hw > 1 && hh > 0 ? ellipseSpans(hw, hh) : null;
  const hx = Math.round((W - hw) / 2), hy = Math.round((H - hh) / 2);
  for (let j = 0; j < H; j++) {
    const a = sp[j * 2], b = sp[j * 2 + 1];
    const k = j - hy;
    if (hs && k >= 0 && k < hh) {
      r.dither(X + a, Y + j, hx + hs[k * 2] - a, 1, C.INK, level, 0, 0);
      r.dither(X + hx + hs[k * 2 + 1], Y + j, b - hx - hs[k * 2 + 1], 1, C.INK, level, 0, 0);
    } else r.dither(X + a, Y + j, b - a, 1, C.INK, level, 0, 0);
  }
}

/**
 * Guia de punteria sutil: trazos sobre el mostrador por donde va a pasar la sombra
 * del aro si se lanza ahora (convergen en perspectiva y avanzan hacia el fondo).
 * Se dibuja debajo de los objetos: cuando apunta bien, la botella tapa el final.
 */
function guide(r: Renderer, t: number, S: ReturnType<typeof makeSetup>): void {
  const aim = aimAt(t, S), hx = handXAt(t, S);
  const step = 0.11, march = ((t / 380) % 1) * step;
  for (let u = 0.3 + march; u < 1.02; u += step) {
    const a = project({ x: hx + (aim - hx) * u, y: 0, z: BOTTLE.z * u });
    const b = project({ x: hx + (aim - hx) * (u + 0.045), y: 0, z: BOTTLE.z * (u + 0.045) });
    const wide = a.s > 0.62;
    for (let k = 0; k <= 3; k++) {
      const x = Math.round(a.x + (b.x - a.x) * (k / 3)), y = Math.round(a.y + (b.y - a.y) * (k / 3));
      r.rect(x - (wide ? 1 : 0), y, wide ? 2 : 1, 1, C.WHITE);
    }
  }
}

/** Estela: dos rayitas a los costados del aro, hacia donde vino. */
function trail(r: Renderer, th: Throw, t: number, S: ReturnType<typeof makeSetup>): void {
  for (let i = 1; i <= 3; i++) {
    const back = t - i * 22;
    if (back <= th.t0) break;
    const p = poseAt(th, back, S).pos;
    const sp = project(p);
    const half = RING_R * sp.s;
    r.pset(sp.x - half, sp.y, C.WHITE);
    r.pset(sp.x + half - 1, sp.y, C.WHITE);
  }
}

function star(r: Renderer, x: number, y: number, s: number, c: number): void {
  r.rect(x - s, y, 2 * s + 1, 1, c);
  r.rect(x, y - s, 1, 2 * s + 1, c);
  r.pset(x - 1, y - 1, c); r.pset(x + 1, y - 1, c); r.pset(x - 1, y + 1, c); r.pset(x + 1, y + 1, c);
}

function sparkles(r: Renderer, x: number, y: number, t: number, since: number): void {
  if (since > 900) return;
  const f = Math.floor(t / 90) % 2;
  const spread = 10 + Math.min(10, since / 25);
  for (const [dx, dy] of [[-1, -0.8], [1, -0.6], [-0.9, 0.5], [0.8, 0.7], [0, -1.2]]) {
    star(r, Math.round(x + dx * spread), Math.round(y + dy * spread), f ? 2 : 1, C.YELLOW_LIGHT);
  }
}

function puff(r: Renderer, p: Vec3, since: number): void {
  const sp = project({ x: p.x, y: 0, z: p.z });
  const k = since / 140, d = 6 + 8 * k;
  for (const s of [-1, 1]) {
    r.pset(sp.x + s * d, sp.y - 1 - 3 * k, C.WHITE);
    r.pset(sp.x + s * (d - 3), sp.y - 2 - 4 * k, C.CREAM);
  }
}

const mod: MicrogameModule = { meta, create };
export default mod;
