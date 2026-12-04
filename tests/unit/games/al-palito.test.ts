import { describe, expect, it } from 'vitest';
import { Rng } from '../../../src/engine/rng';
import type { Speed } from '../../../src/engine/types';
import manifest from '../../../assets/graphics/games/al-palito/manifest.json';
import {
  AIM_AMP, BOTTLE, BOTTLE_OFFSET, CAM, CAP_BAND, COUNTER_BACK_Z, EXTRA_RING_POINTS, HAND, HOMBRO_Y, LAND_Y, MAX_RINGS, PERIOD_BEATS, PICO_Y,
  STACK_PX, S_BOTTLE,
  RingToss, TOL, aimAt, arcY, handXAt, judge, landP, makeSetup, poseAt, project, scaleAt, worstWindowMs, type Setup,
} from '../../../src/games/al-palito/logic';

const MPB: Record<Speed, number> = { 0: 60000 / 140, 1: 60000 / 160, 2: 60000 / 192 };
const SPEEDS: Speed[] = [0, 1, 2];
const setup = (over: Partial<Setup> = {}): Setup => ({
  amp: AIM_AMP, periodMs: 1000, phase: 0, bottleX: 0, tol: 20,
  flightMs: 400, settleMs: 180, bounceMs: 240, slideMs: 120, reloadMs: 200, ...over,
});

describe('al-palito: proyeccion pseudo-3D', () => {
  it('s = f/(f+z): en la mano escala 1, mas lejos mas chico y mas cerca del horizonte', () => {
    expect(scaleAt(0)).toBe(1);
    expect(scaleAt(BOTTLE.z)).toBeCloseTo(CAM.f / (CAM.f + BOTTLE.z));
    const near = project({ x: 40, y: 0, z: 0 }), far = project({ x: 40, y: 0, z: 200 });
    expect(far.s).toBeLessThan(near.s);
    expect(Math.abs(far.x - CAM.cx)).toBeLessThan(Math.abs(near.x - CAM.cx)); // converge al punto de fuga
    expect(far.y).toBeLessThan(near.y);
    expect(far.y).toBeGreaterThan(CAM.horizon);
  });

  it('la botella al fondo: base, pico y hombro caen donde se dibuja el sprite', () => {
    const base = project({ x: 0, y: 0, z: BOTTLE.z });
    expect(base.y).toBeCloseTo(160, 0);
    expect(project({ x: 0, y: PICO_Y, z: BOTTLE.z }).y).toBeCloseTo(base.y - BOTTLE.picoPx);
    expect(project({ x: 0, y: HOMBRO_Y, z: BOTTLE.z }).y).toBeCloseTo(base.y - BOTTLE.hombroPx);
    expect(HOMBRO_Y).toBeLessThan(PICO_Y);
    expect(LAND_Y).toBeGreaterThan(PICO_Y);
  });

  it('los "points" del manifiesto (pico, hombro) coinciden con la logica', () => {
    const b = manifest.assets.find((a) => a.id === 'al-palito/botella')!;
    const [, ay] = b.anchor;
    expect(ay - b.points!.pico![1]).toBe(BOTTLE.picoPx);
    expect(ay - b.points!.hombro![1]).toBe(BOTTLE.hombroPx);
    expect(b.points?.pico?.[0]).toBe(b.anchor[0]);
  });

  it('el aro en la mano queda abajo, en primer plano', () => {
    const h = project({ x: 0, y: HAND.y, z: HAND.z });
    expect(h.s).toBe(1);
    expect(h.y).toBeGreaterThan(180);
    expect(h.y).toBeLessThan(215);
  });
});

describe('al-palito: dificultad', () => {
  it('tolerancia 24/21/19, periodo 3,5/3,25/3,25 beats, 3 aros', () => {
    expect(TOL).toEqual({ 0: 24, 1: 21, 2: 19 });
    expect(PERIOD_BEATS).toEqual({ 0: 3.5, 1: 3.25, 2: 3.25 });
    expect(MAX_RINGS).toBe(3);
  });

  it.each(SPEEDS)('vel %i: la pasada mas rapida por el pico deja al menos 90 ms para tocar', (s) => {
    const st = makeSetup(new Rng(1), s, MPB[s]);
    expect(worstWindowMs(st)).toBeGreaterThanOrEqual(90);
  });

  it('la dificultad sube con la velocidad (ventana mas corta)', () => {
    const w = SPEEDS.map((s) => worstWindowMs(makeSetup(new Rng(1), s, MPB[s])));
    expect(w[0]).toBeGreaterThan(w[1]);
    expect(w[1]).toBeGreaterThan(w[2]);
  });

  it.each(SPEEDS)('vel %i: setup determinista por semilla; botella corrida del centro y alcanzable', (s) => {
    for (let seed = 1; seed < 40; seed++) {
      const a = makeSetup(new Rng(seed), s, MPB[s]);
      expect(a).toEqual(makeSetup(new Rng(seed), s, MPB[s]));
      expect(a.tol).toBe(TOL[s]);
      expect(a.periodMs).toBeCloseTo(PERIOD_BEATS[s] * MPB[s]);
      const off = Math.abs(a.bottleX);
      expect(off).toBeGreaterThanOrEqual(BOTTLE_OFFSET[0]);
      expect(off).toBeLessThanOrEqual(BOTTLE_OFFSET[1]);
    }
  });

  it('la botella siempre queda bien adentro del recorrido de la punteria', () => {
    expect(BOTTLE_OFFSET[1] + 12).toBeLessThan(AIM_AMP);
  });

  it('la punteria oscila de izquierda a derecha con su periodo; la mano la acompaña poco', () => {
    const s = setup({ phase: 0.7 });
    expect(aimAt(250, s)).toBeCloseTo(aimAt(1250, s));
    const xs = Array.from({ length: 1000 }, (_, i) => aimAt(i, s));
    expect(Math.max(...xs)).toBeCloseTo(AIM_AMP, 1);
    expect(Math.min(...xs)).toBeCloseTo(-AIM_AMP, 1);
    expect(Math.abs(handXAt(0, setup({ phase: Math.PI / 2 })))).toBeCloseTo(HAND.sway);
  });
});

describe('al-palito: juicio', () => {
  it('dentro de la tolerancia entra; despues rebota en la tapa; mas lejos pasa de largo', () => {
    const s = { bottleX: 10, tol: 8 };
    expect(judge(10, s)).toEqual({ kind: 'in', dx: 0, bonus01: 1 });
    expect(judge(18, s).kind).toBe('in');
    expect(judge(6, s).bonus01).toBeCloseTo(0.5);
    expect(judge(18.1, s).kind).toBe('cap');
    expect(judge(10 - 8 - CAP_BAND, s).kind).toBe('cap');
    expect(judge(10 + 8 + CAP_BAND + 0.1, s)).toEqual({ kind: 'out', dx: 8 + CAP_BAND + 0.1, bonus01: 0 });
  });
});

describe('al-palito: trayectoria', () => {
  const th = (kind: 'in' | 'cap' | 'out', aim: number, s: Setup) => {
    const toss = new RingToss({ ...s, phase: Math.asin(aim / s.amp) });
    const t = toss.throw(0)!;
    expect(t.kind).toBe(kind);
    return t;
  };

  it('arco: sale de la mano, sube por encima del pico y baja hasta el pico en p = 1', () => {
    expect(arcY(0)).toBe(HAND.y);
    expect(arcY(1)).toBeCloseTo(LAND_Y);
    expect(arcY(0.6)).toBeGreaterThan(LAND_Y + 30);
    expect(arcY(landP())).toBeCloseTo(0);
    expect(landP()).toBeGreaterThan(1);
    expect(BOTTLE.z * landP()).toBeLessThan(COUNTER_BACK_Z); // cae sobre el mostrador
  });

  it('acierto: termina centrado en el pico y baja hasta el hombro', () => {
    const s = setup({ bottleX: 0, tol: 20 });
    const t = th('in', 15, s);
    const p0 = poseAt(t, 0, s);
    expect(p0.pos).toEqual({ x: t.hx, y: HAND.y, z: HAND.z });
    expect(poseAt(t, s.flightMs / 2, s).pos.z).toBeCloseTo(BOTTLE.z / 2);
    const contact = poseAt(t, s.flightMs, s);
    expect(contact.pos.x).toBeCloseTo(0);
    expect(contact.pos.y).toBeCloseTo(LAND_Y);
    expect(contact.phase).toBe('threaded');
    const rest = poseAt(t, s.flightMs + s.settleMs, s);
    expect(rest.phase).toBe('rest');
    expect(rest.pos.y).toBeCloseTo(HOMBRO_Y);
    expect(rest.pos.z).toBe(BOTTLE.z);
  });

  it('la profundidad avanza lineal (velocidad constante): en pantalla se ve frenar al alejarse', () => {
    const s = setup();
    const t = th('in', 0, s);
    const y = (k: number) => project(poseAt(t, k * s.flightMs, s).pos).s;
    expect(y(0) - y(0.25)).toBeGreaterThan(y(0.75) - y(1));
  });

  it('rebote en la tapa: sale hacia el lado del error y queda en el mostrador adelante de la botella', () => {
    const s = setup({ bottleX: 0, tol: 20 });
    const t = th('cap', -26, s);
    const end = poseAt(t, s.flightMs + s.bounceMs, s);
    expect(end.phase).toBe('rest');
    expect(end.pos.y).toBe(0);
    expect(end.pos.x).toBeLessThan(-26);
    expect(end.pos.z).toBeLessThan(BOTTLE.z);
  });

  it('pasa de largo: cruza el plano de la botella y cae al mostrador detras', () => {
    const s = setup({ bottleX: 0, tol: 20 });
    const t = th('out', 50, s);
    expect(t.contactAt).toBeCloseTo(landP() * s.flightMs);
    const end = poseAt(t, t.restAt, s);
    expect(end.phase).toBe('rest');
    expect(end.pos.y).toBe(0);
    expect(end.pos.z).toBeGreaterThan(BOTTLE.z);
    expect(end.pos.z).toBeLessThan(COUNTER_BACK_Z);
  });
});

describe('al-palito: intentos', () => {
  it('acierto: suma al llegar al pico y se sigue tirando con los aros que quedan', () => {
    const s = setup({ phase: 0, bottleX: 0 }); // t=0: punteria 0 (periodo 1000)
    const toss = new RingToss(s);
    expect(toss.spare()).toBe(2);
    const a = toss.throw(0)!;
    expect(a.kind).toBe('in');
    expect(a.stack).toBe(0);
    expect(toss.throw(10)).toBeNull(); // ya esta volando
    expect(toss.update(399)).toBeNull();
    expect(toss.update(400)).toBe('hit');
    expect(toss.hits).toBe(1);
    expect(toss.outcome).toBeNull(); // quedan aros: no termina
    expect(toss.bonus01).toBeCloseTo(1);
    expect(toss.hasRing()).toBe(true);
    expect(toss.spare()).toBe(1);
    expect(toss.ready(400 + s.reloadMs - 1)).toBe(false);
    const b = toss.throw(1000)!; // de nuevo en 0
    expect(b.stack).toBe(1);
    expect(toss.update(b.contactAt)).toBe('hit');
    expect(toss.extraPoints()).toBe(EXTRA_RING_POINTS);
    const c = toss.throw(2000)!;
    expect(c.stack).toBe(2);
    expect(toss.update(c.contactAt)).toBe('hit');
    expect(toss.outcome).toBe('hit'); // sin aros: se decide
    expect(toss.hits).toBe(3);
    expect(toss.extraPoints()).toBe(2 * EXTRA_RING_POINTS);
    expect(toss.hasRing()).toBe(false);
  });

  it('cada aro embocado se apoya sobre el anterior', () => {
    const s = setup({ phase: 0, bottleX: 0 });
    const toss = new RingToss(s);
    const a = toss.throw(0)!;
    toss.update(a.contactAt);
    const b = toss.throw(1000)!;
    const ra = poseAt(a, a.restAt + 1, s).pos.y, rb = poseAt(b, b.restAt + 1, s).pos.y;
    expect(ra).toBeCloseTo(HOMBRO_Y);
    expect(rb - ra).toBeCloseTo(STACK_PX / S_BOTTLE);
    expect(HOMBRO_Y + ((MAX_RINGS - 1) * STACK_PX) / S_BOTTLE).toBeLessThan(PICO_Y); // la pila entra en el cuello
  });

  it('acierto y despues fallos: gana igual con un aro adentro', () => {
    const s = setup({ phase: 0, bottleX: 0 });
    const toss = new RingToss(s);
    const a = toss.throw(0)!;
    expect(toss.update(a.contactAt)).toBe('hit');
    const b = toss.throw(1250)!; // punteria 64: pasa de largo
    expect(b.kind).toBe('out');
    expect(toss.update(b.contactAt)).toBe('miss');
    const c = toss.throw(2250)!;
    expect(toss.update(c.contactAt)).toBe('miss');
    expect(toss.outcome).toBe('hit');
    expect(toss.extraPoints()).toBe(0);
  });

  it('tres fallos pierde; despues de cada uno el guante recarga un aro de la canasta', () => {
    const s = setup({ phase: Math.PI / 2, bottleX: 0 }); // t=0: punteria 64, pasa de largo
    const toss = new RingToss(s);
    const a = toss.throw(0)!;
    expect(a.kind).toBe('out');
    expect(toss.update(a.contactAt - 1)).toBeNull();
    expect(toss.update(a.contactAt)).toBe('miss');
    expect(toss.misses).toBe(1);
    expect(toss.spare()).toBe(1);
    expect(toss.hasRing()).toBe(true);
    expect(toss.ready(a.contactAt + s.reloadMs - 1)).toBe(false);
    expect(toss.throw(a.contactAt + 10)).toBeNull(); // todavia sube
    const b = toss.throw(1000)!; // periodo 1000: de nuevo en 64
    expect(toss.update(b.contactAt)).toBe('miss');
    expect(toss.outcome).toBeNull();
    const c = toss.throw(2000)!;
    expect(toss.update(c.contactAt)).toBe('miss');
    expect(toss.outcome).toBe('lose');
    expect(toss.throw(3000)).toBeNull();
  });

  it('timeout: sin aciertos pierde; con un acierto (o uno entrando en el aire) gana', () => {
    expect(new RingToss(setup()).timeout(0)).toBe('lose');
    const b = new RingToss(setup({ phase: 0 }));
    b.throw(0);
    expect(b.timeout(100)).toBe('hit');
    const c = new RingToss(setup({ phase: Math.PI / 2 }));
    c.throw(0);
    expect(c.timeout(100)).toBe('lose');
    const d = new RingToss(setup({ phase: 0 }));
    d.update(d.throw(0)!.contactAt);
    expect(d.timeout(900)).toBe('hit');
  });
});
