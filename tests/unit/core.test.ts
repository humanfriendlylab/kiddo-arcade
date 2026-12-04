import { describe, expect, it } from 'vitest';
import { Rng } from '../../src/engine/rng';
import { computeLayout } from '../../src/engine/present';
import { ellipseSpans } from '../../src/engine/fb';
import { GestureRecognizer, type RawEvent } from '../../src/engine/input';
import { supportedChars } from '../../src/engine/font';
import { to555 } from '../../src/engine/palette';
import { Session, SPEED_BPM, SPEEDUP_EVERY } from '../../src/shell/session';
import { judge, makeWindow, WINDOW_BEATS, doneness } from '../../src/games/vuelta-justa/logic';
import { T } from '../../src/i18n/es';

describe('rng', () => {
  it('es determinista por semilla y fork', () => {
    const a = new Rng(42), b = new Rng(42);
    expect([a.next(), a.next()]).toEqual([b.next(), b.next()]);
    expect(new Rng(1).fork(3).next()).toBe(new Rng(1).fork(3).next());
    expect(new Rng(1).fork(3).next()).not.toBe(new Rng(1).fork(4).next());
  });
});

describe('presentacion: escala entera', () => {
  const cases: [number, number][] = [[1170, 2532], [750, 1334], [1080, 2400], [1081, 2265], [1290, 2796], [720, 1600], [2560, 1600]];
  it.each(cases)('%ix%i -> escala entera y framebuffer cubre la pantalla', (w, h) => {
    const l = computeLayout(w, h, 180, 272);
    expect(Number.isInteger(l.s)).toBe(true);
    expect(l.fbW).toBeGreaterThanOrEqual(180);
    expect(l.fbW * l.s).toBeGreaterThanOrEqual(w);
    expect(l.fbH * l.s).toBeGreaterThanOrEqual(h);
    expect(l.ox).toBeLessThanOrEqual(0);
    expect(l.fbW * l.s - w).toBeLessThan(l.s);
  });
});

describe('elipse', () => {
  it('es simetrica horizontal y verticalmente', () => {
    for (const [w, h] of [[76, 40], [9, 7], [10, 10], [31, 12]]) {
      const s = ellipseSpans(w, h);
      for (let j = 0; j < h; j++) {
        expect(s[j * 2]).toBe(w - s[j * 2 + 1]);
        expect(s[j * 2]).toBe(s[(h - 1 - j) * 2]);
      }
    }
  });
});

describe('gestos', () => {
  const g = () => new GestureRecognizer({ tapSlop: 4, swipeMin: 12, tapMaxMs: 350, swipeMaxMs: 450 });
  const ev = (phase: RawEvent['phase'], x: number, y: number): RawEvent => ({ phase, x, y });
  it('press inmediato y tap al soltar sin moverse', () => {
    const r = g();
    expect(r.process([ev('down', 10, 10)], 16).events.map((e) => e.type)).toEqual(['press']);
    expect(r.process([ev('up', 11, 10)], 16).events.map((e) => e.type)).toEqual(['release', 'tap']);
  });
  it('swipe hacia arriba se emite una sola vez durante el arrastre', () => {
    const r = g();
    r.process([ev('down', 50, 100)], 16);
    const f = r.process([ev('move', 50, 92), ev('move', 51, 80), ev('move', 51, 60)], 16);
    const sw = f.events.filter((e) => e.type === 'swipe');
    expect(sw).toHaveLength(1);
    expect(sw[0]).toMatchObject({ dir: 'up' });
    expect(r.process([ev('up', 51, 50)], 16).events.some((e) => e.type === 'tap')).toBe(false);
  });
  it('mantener acumula heldMs', () => {
    const r = g();
    r.process([ev('down', 5, 5)], 16);
    for (let i = 0; i < 30; i++) r.process([], 1000 / 60);
    const f = r.process([ev('up', 5, 5)], 1000 / 60);
    const rel = f.events.find((e) => e.type === 'release') as { heldMs: number };
    expect(rel.heldMs).toBeGreaterThan(450);
    expect(f.events.some((e) => e.type === 'tap')).toBe(false);
  });
});

describe('sesion', () => {
  it('8 beats por velocidad = 3,43 / 3,0 / 2,5 s', () => {
    expect((8 * 60000) / SPEED_BPM[0]).toBeCloseTo(3429, 0);
    expect((8 * 60000) / SPEED_BPM[1]).toBe(3000);
    expect((8 * 60000) / SPEED_BPM[2]).toBe(2500);
  });
  it('puntos extra del microjuego se suman al triunfo (aros de mas en Al palito)', () => {
    expect(new Session(new Rng(1), ['a']).record('win', 0, 100).points).toBe(200);
    expect(new Session(new Rng(1), ['a']).record('lose', 0, 100).points).toBe(0);
  });
  it('3 vidas, puntaje y aceleracion cada SPEEDUP_EVERY rondas', () => {
    const s = new Session(new Rng(1), ['a', 'b']);
    expect(s.record('win', 1).points).toBe(150);
    expect(s.record('win', 0).points).toBe(100);
    for (let i = 2; i < SPEEDUP_EVERY - 1; i++) s.record('win', 0);
    const o = s.record('lose');
    expect(s.round).toBe(SPEEDUP_EVERY);
    expect(o.speedUp).toBe(true);
    expect(s.speed).toBe(1);
    s.record('lose');
    expect(s.record('lose').gameOver).toBe(true);
    expect(s.lives).toBe(0);
  });
  it('no repite el mismo microjuego dos veces seguidas', () => {
    const s = new Session(new Rng(9), ['a', 'b', 'c', 'd']);
    let prev = '';
    for (let i = 0; i < 200; i++) {
      const g = s.nextGame();
      expect(g).not.toBe(prev);
      prev = g;
    }
  });
});

describe('Vuelta Justa', () => {
  const mpb = 60000 / 140;
  it('ventana en beats, despues de la consigna y antes del final', () => {
    for (const sp of [0, 1, 2] as const) {
      for (let seed = 0; seed < 50; seed++) {
        const mpbS = 60000 / SPEED_BPM[sp];
        const w = makeWindow(new Rng(seed), sp, mpbS);
        expect(w.end - w.start).toBeCloseTo(WINDOW_BEATS[sp] * mpbS);
        expect(w.end).toBeLessThan(8 * mpbS);
        expect(w.start).toBeGreaterThan(2 * mpbS); // despues de la consigna (1 beat) + reaccion
      }
    }
  });
  it('temprano = cruda, ventana = dorada con bonus, tarde = quemada', () => {
    const w = makeWindow(new Rng(3), 0, mpb);
    expect(judge(w.start - 1, w).kind).toBe('raw');
    expect(judge(w.center, w)).toEqual({ kind: 'golden', bonus01: 1 });
    expect(judge(w.end + 1, w).kind).toBe('burnt');
    expect(doneness(0, w)).toBe('raw');
  });
});

describe('textos', () => {
  it('la fuente HUD puede dibujar todo el microcopy', () => {
    const ok = supportedChars();
    for (const s of Object.values(T)) for (const ch of s) expect(ok.has(ch), `falta '${ch}' en "${s}"`).toBe(true);
  });
  it('colores RGB555', () => {
    expect(to555('#FF7A0D')).toEqual([255, 123, 16]);
  });
});
