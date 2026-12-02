import { describe, expect, it } from 'vitest';
import { FLAPS, SEQUENCE, Wrap, timeBonus } from '../../../src/games/envuelta/logic';

describe('envuelta: secuencia guiada', () => {
  it('izquierda (swipe derecha) -> derecha (swipe izquierda) -> inferior (swipe arriba)', () => {
    expect(FLAPS).toEqual(['left', 'right', 'bottom']);
    expect(SEQUENCE).toEqual(['right', 'left', 'up']);
  });

  it('cerrar las 3 en orden gana', () => {
    const w = new Wrap();
    expect(w.active).toBe('left');
    expect(w.swipe('right', 100)).toBe('advance');
    expect(w.active).toBe('right');
    expect(w.swipe('left', 200)).toBe('advance');
    expect(w.active).toBe('bottom');
    expect(w.swipe('up', 300)).toBe('done');
    expect(w.done).toBe(true);
    expect(w.active).toBeNull();
    expect(w.closedAt).toEqual([100, 200, 300]);
  });

  it('un swipe en otra direccion no avanza ni pierde', () => {
    const w = new Wrap();
    expect(w.swipe('left', 10)).toBe('wrong');
    expect(w.swipe('up', 20)).toBe('wrong');
    expect(w.swipe('down', 30)).toBe('wrong');
    expect(w.step).toBe(0);
    expect(w.wrongs).toBe(3);
    expect(w.lastWrongAt).toBe(30);
    expect(w.swipe('right', 40)).toBe('advance');
    expect(w.swipe('right', 50)).toBe('wrong'); // repetir la anterior tampoco sirve
    expect(w.step).toBe(1);
  });

  it('despues de envolver ignora swipes', () => {
    const w = new Wrap();
    for (const d of SEQUENCE) w.swipe(d, 0);
    expect(w.swipe('right', 1)).toBe('ignored');
  });

  it('bonus por tiempo sobrante', () => {
    expect(timeBonus(0, 3000)).toBe(1);
    expect(timeBonus(1500, 3000)).toBeCloseTo(0.5);
    expect(timeBonus(4000, 3000)).toBe(0);
  });
});
