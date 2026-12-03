import { describe, expect, it } from 'vitest';
import type { Dir } from '../../../src/engine/input';
import { FLAPS, FOLD_DIR, FOLD_MS, WIGGLE_MS, Wrap, flapFor, foldAngle, timeBonus, wiggleAngle } from '../../../src/games/envuelta/logic';
import mod from '../../../src/games/envuelta';

const DIRS: Dir[] = ['up', 'down', 'left', 'right'];

function permutations<T>(xs: T[]): T[][] {
  if (xs.length <= 1) return [xs];
  return xs.flatMap((x, i) => permutations([...xs.slice(0, i), ...xs.slice(i + 1)]).map((p) => [x, ...p]));
}

describe('envuelta: papel cuadrado con 4 solapas', () => {
  it('meta cumple el contrato', () => {
    expect(mod.meta).toMatchObject({ id: 'envuelta', verb: 'ENVOLVÉ!', gesture: 'swipe', beats: 8, timeoutResult: 'lose' });
  });

  it('cada swipe hacia adentro pliega la solapa opuesta', () => {
    expect(flapFor('up')).toBe('bottom');
    expect(flapFor('down')).toBe('top');
    expect(flapFor('left')).toBe('right');
    expect(flapFor('right')).toBe('left');
    for (const f of FLAPS) expect(flapFor(FOLD_DIR[f])).toBe(f);
  });

  it('las 4 en cualquier orden ganan; se apilan en el orden plegado', () => {
    const perms = permutations(DIRS);
    expect(perms).toHaveLength(24);
    for (const p of perms) {
      const w = new Wrap();
      p.forEach((d, i) => expect(w.swipe(d, i * 100)).toBe(i < 3 ? 'fold' : 'done'));
      expect(w.done).toBe(true);
      expect(w.order).toEqual(p.map(flapFor));
      expect(Object.values(w.foldedAt)).toHaveLength(4);
    }
  });

  it('repetir una solapa ya plegada avisa, no avanza ni pierde', () => {
    const w = new Wrap();
    expect(w.swipe('up', 10)).toBe('fold');
    expect(w.swipe('up', 20)).toBe('wrong');
    expect(w.order).toEqual(['bottom']);
    expect(w.wrongs).toBe(1);
    expect(w.lastWrong).toEqual({ flap: 'bottom', t: 20 });
    expect(w.foldedAt.bottom).toBe(10); // el primer pliegue no se reinicia
    expect(w.swipe('left', 30)).toBe('fold');
    expect(w.isFolded('right')).toBe(true);
  });

  it('despues de envolver ignora swipes', () => {
    const w = new Wrap();
    for (const d of DIRS) w.swipe(d, 0);
    expect(w.swipe('up', 1)).toBe('ignored');
    expect(w.wrongs).toBe(0);
  });

  it('el pliegue responde en el primer cuadro, avanza siempre y asienta en FOLD_MS', () => {
    expect(foldAngle(0)).toBe(0);
    expect(foldAngle(1000 / 60)).toBeGreaterThan(0.5); // se ve moverse en el mismo tick del gesto
    let prev = 0;
    for (let t = 1; t <= FOLD_MS; t += 5) {
      const a = foldAngle(t);
      expect(a).toBeGreaterThanOrEqual(prev);
      prev = a;
    }
    expect(foldAngle(FOLD_MS)).toBeCloseTo(Math.PI, 6);
    expect(foldAngle(FOLD_MS * 3)).toBeCloseTo(Math.PI, 6);
  });

  it('el aviso levanta un poco la solapa plegada y la vuelve a apoyar', () => {
    expect(wiggleAngle(-1)).toBe(Math.PI);
    expect(wiggleAngle(WIGGLE_MS / 2)).toBeLessThan(Math.PI - 0.4);
    expect(wiggleAngle(WIGGLE_MS)).toBe(Math.PI);
  });

  it('bonus por tiempo sobrante', () => {
    expect(timeBonus(0, 3000)).toBe(1);
    expect(timeBonus(1500, 3000)).toBeCloseTo(0.5);
    expect(timeBonus(4000, 3000)).toBe(0);
  });
});
