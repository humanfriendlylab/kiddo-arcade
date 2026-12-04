import { describe, expect, it } from 'vitest';
import { Rng } from '../../../src/engine/rng';
import {
  CHAR_BEATS, DROP_MS, FRY_STATES, Fryer, GOLD_BEATS, MIN_WINDOW_MS, WINDOW_BEATS,
  bubbles, fryState, judge, look, makePlan, resultLabel, smoke, timeoutOutcome,
} from '../../../src/games/en-su-punto/logic';
import mod from '../../../src/games/en-su-punto';

const MPB = { 0: 60000 / 140, 1: 60000 / 160, 2: 60000 / 192 } as const;
const SPEEDS = [0, 1, 2] as const;

describe('en-su-punto: freir las papas', () => {
  it('meta cumple el contrato', () => {
    expect(mod.meta).toMatchObject({ id: 'en-su-punto', verb: 'FREÍLAS!', gesture: 'swipe', beats: 8, timeoutResult: 'lose' });
  });

  it.each(SPEEDS)('vel %i: la ventana dorada dura 400 ms o mas (siempre)', (speed) => {
    for (let seed = 1; seed < 200; seed++) {
      const p = makePlan(new Rng(seed), speed, MPB[speed]);
      expect(p.goldEnd - p.goldAt).toBeGreaterThanOrEqual(MIN_WINDOW_MS);
      expect(p.goldEnd - p.goldAt).toBeCloseTo(Math.max(MIN_WINDOW_MS, WINDOW_BEATS[speed] * MPB[speed]), 6);
      expect(p.goldAt / MPB[speed]).toBeGreaterThanOrEqual(GOLD_BEATS[0]);
      expect(p.goldAt / MPB[speed]).toBeLessThanOrEqual(GOLD_BEATS[1]);
      expect(p.charAt - p.goldEnd).toBeCloseTo(CHAR_BEATS * MPB[speed], 6);
    }
  });

  it.each(SPEEDS)('vel %i: si se bajan en el primer beat y medio, el punto entero cae antes del timeout', (speed) => {
    const total = 8 * MPB[speed];
    for (let seed = 1; seed < 200; seed++) {
      const p = makePlan(new Rng(seed), speed, MPB[speed]);
      const lowerAt = 1.5 * MPB[speed];
      expect(lowerAt + DROP_MS + p.goldEnd).toBeLessThan(total);
      // bajandolas apenas arranca, si nunca las sacan se queman antes del final
      expect(DROP_MS + p.charAt).toBeLessThan(total);
    }
  });

  it('la coccion avanza solo con la canasta sumergida y se congela al sacarla', () => {
    const f = new Fryer(makePlan(new Rng(4), 0, MPB[0]));
    expect(f.cookMs(900)).toBe(0); // colgando: no cocina
    expect(f.swipe('down', 1000)).toBe('lower');
    expect(f.cookMs(1000 + DROP_MS)).toBe(0); // recien toca el aceite
    expect(f.cookMs(1000 + DROP_MS + 300)).toBeCloseTo(300, 6);
    expect(f.swipe('up', 1600)).toBe('lift');
    expect(f.cookMs(1600)).toBeCloseTo(600 - DROP_MS, 6);
    expect(f.cookMs(5000)).toBeCloseTo(600 - DROP_MS, 6);
  });

  it('gestos: abajo baja, arriba saca; lo demas avisa sin perder', () => {
    const f = new Fryer(makePlan(new Rng(5), 1, MPB[1]));
    expect(f.swipe('up', 10)).toBe('wrong'); // todavia no esta en el aceite
    expect(f.swipe('left', 20)).toBe('wrong');
    expect(f.basket).toBe('up');
    expect(f.swipe('down', 30)).toBe('lower');
    expect(f.swipe('down', 40)).toBe('wrong'); // ya esta abajo
    expect(f.swipe('right', 50)).toBe('wrong');
    expect(f.wrongs).toBe(4);
    expect(f.lastWrong).toEqual({ dir: 'right', t: 50 });
    expect(f.swipe('up', 60)).toBe('lift');
    expect(f.basket).toBe('out');
    expect(f.swipe('down', 70)).toBe('ignored');
  });

  it('5 estados en orden; el dorado puro se ve SOLO dentro de la ventana', () => {
    expect(FRY_STATES).toEqual(['cruda', 'inicial', 'intermedia', 'dorada', 'pasada']);
    for (const speed of SPEEDS) {
      const p = makePlan(new Rng(7), speed, MPB[speed]);
      let prev = 0;
      const seen = new Set<string>();
      for (let c = 0; c <= p.charAt; c += 5) {
        const s = fryState(c, p);
        seen.add(s);
        const k = FRY_STATES.indexOf(s);
        expect(k).toBeGreaterThanOrEqual(prev); // nunca vuelve atras
        prev = k;
        const lk = look(c, p);
        const pureGold = lk.frame === 3 && lk.mix === 0;
        expect(pureGold).toBe(c >= p.goldAt && c <= p.goldEnd);
        expect(judge(c, p).kind === 'golden').toBe(pureGold);
        if (lk.mix > 0) expect(lk.next).toBe(lk.frame + 1);
      }
      expect([...seen]).toEqual([...FRY_STATES]);
    }
  });

  it('la señal real: burbujeo fuerte al entrar que se calma al dorarse; humo solo si se pasan', () => {
    const p = makePlan(new Rng(9), 2, MPB[2]);
    expect(bubbles(0, p)).toBe(0); // fuera del aceite
    const start = bubbles(10, p);
    expect(start).toBeGreaterThan(0.9);
    let prev = start;
    for (let c = 20; c < p.goldAt; c += 10) {
      const b = bubbles(c, p);
      expect(b).toBeLessThanOrEqual(prev);
      prev = b;
    }
    expect(bubbles(p.goldAt, p)).toBeLessThan(start / 4);
    expect(bubbles(p.goldAt - 1, p)).toBeGreaterThan(bubbles(p.goldAt, p)); // se nota el cambio al llegar al punto
    expect(smoke(p.goldEnd, p)).toBe(0);
    expect(smoke(p.goldEnd + 50, p)).toBeGreaterThan(0);
    expect(smoke(p.charAt, p)).toBe(1);
  });

  it('juicio al sacarlas: crudas / en su punto (bonus al centro) / quemadas', () => {
    const p = makePlan(new Rng(3), 0, MPB[0]);
    expect(judge(p.goldAt - 1, p)).toEqual({ kind: 'raw', bonus01: 0 });
    expect(judge(p.goldAt, p).kind).toBe('golden');
    expect(judge((p.goldAt + p.goldEnd) / 2, p)).toEqual({ kind: 'golden', bonus01: 1 });
    expect(judge(p.goldEnd, p).kind).toBe('golden');
    expect(judge(p.goldEnd + 1, p)).toEqual({ kind: 'burnt', bonus01: 0 });
  });

  it('timeout: sin bajar = crudas; doradas sin sacar = tarde; pasadas = quemadas', () => {
    const p = makePlan(new Rng(2), 0, MPB[0]);
    const never = new Fryer(p);
    expect(timeoutOutcome(never, 3000)).toBe('raw');
    const f = new Fryer(p);
    f.swipe('down', 0);
    expect(timeoutOutcome(f, DROP_MS + p.goldAt / 2)).toBe('raw');
    expect(timeoutOutcome(f, DROP_MS + p.goldAt + 10)).toBe('late');
    expect(timeoutOutcome(f, DROP_MS + p.goldEnd + 10)).toBe('burnt');
  });

  it('microcopy por resultado', () => {
    expect(resultLabel('golden')).toBe('En su punto!');
    expect(resultLabel('raw')).toBe('Crudas');
    expect(resultLabel('raw', 'intermedia')).toBe('Pálidas');
    expect(resultLabel('burnt')).toBe('Quemadas');
    expect(resultLabel('late')).toBe('Tarde!');
  });
});
