import { describe, expect, it } from 'vitest';
import { Rng } from '../../../src/engine/rng';
import { BURGERS, hitSlot, makeOrders, newSale, ORDERS, serve, SLOTS, timeBonus } from '../../../src/games/sale-esa/logic';

describe('sale-esa', () => {
  it('pedidos por velocidad: 2 / 3 / 3', () => {
    expect(ORDERS).toEqual({ 0: 2, 1: 3, 2: 3 });
  });

  it('los pedidos son deterministas, validos y nunca repiten 3 veces seguidas', () => {
    expect(makeOrders(new Rng(5), 3)).toEqual(makeOrders(new Rng(5), 3));
    let repeats = 0;
    for (let seed = 0; seed < 500; seed++) {
      const o = makeOrders(new Rng(seed), 3);
      expect(o).toHaveLength(3);
      for (const b of o) expect(BURGERS).toContain(b);
      expect(o[0] === o[1] && o[1] === o[2]).toBe(false);
      if (o[0] === o[1] || o[1] === o[2]) repeats++;
    }
    expect(repeats).toBeGreaterThan(0); // el nombre si puede repetirse
  });

  it('N pedidos correctos ganan', () => {
    const s = newSale(['MELVIN', 'MELVIN', 'PARK']);
    expect(serve(s, 'MELVIN')).toBe('next');
    expect(serve(s, 'MELVIN')).toBe('next');
    expect(serve(s, 'PARK')).toBe('win');
    expect(s.outcome).toBe('win');
    expect(serve(s, 'CHEESE')).toBe('ignored');
  });

  it('una eleccion incorrecta pierde al instante', () => {
    const s = newSale(['CHEESE', 'PARK']);
    expect(serve(s, 'CHEESE')).toBe('next');
    expect(serve(s, 'MELVIN')).toBe('lose');
    expect(s.outcome).toBe('lose');
    expect(s.served).toBe(1);
    expect(serve(s, 'PARK')).toBe('ignored');
  });

  it('lugares fijos, dentro del escenario, tactiles >= 20 px y sin solaparse', () => {
    expect(SLOTS.map((s) => s.burger)).toEqual(['CHEESE', 'MELVIN', 'PARK']);
    for (const s of SLOTS) {
      expect(s.w).toBeGreaterThanOrEqual(20);
      expect(s.h).toBeGreaterThanOrEqual(20);
      expect(s.x).toBeGreaterThanOrEqual(0);
      expect(s.x + s.w).toBeLessThanOrEqual(160);
      expect(s.y).toBeGreaterThan(49); // fuera de la consigna
      expect(hitSlot(s.cx, s.y + s.h / 2)).toBe(s.burger);
    }
    expect(hitSlot(80, 80)).toBeNull();
    expect(hitSlot(SLOTS[0].x + SLOTS[0].w + 1, SLOTS[0].y + 10)).toBeNull(); // hueco entre lugares
  });

  it('bonus por tiempo sobrante', () => {
    expect(timeBonus(0, 3000)).toBe(1);
    expect(timeBonus(1500, 3000)).toBeCloseTo(0.5);
    expect(timeBonus(4000, 3000)).toBe(0);
  });
});
