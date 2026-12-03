import { describe, expect, it } from 'vitest';
import manifestJson from '../../../assets/graphics/games/sale-esa/manifest.json';
import type { GfxManifest } from '../../../src/assets/gfx';
import { paint, PAINTERS } from '../../../src/assets/placeholders';
import { Rng } from '../../../src/engine/rng';
import { BURGERS, hitSlot, makeOrders, newSale, ORDERS, serve, SLOTS, timeBonus } from '../../../src/games/sale-esa/logic';
import '../../../src/games/sale-esa/placeholders';

describe('sale-esa: graficos', () => {
  const m = manifestJson as unknown as GfxManifest;
  const spec = (n: string) => m.assets.find((a) => a.id === `sale-esa/${n}`)!;
  const lower = BURGERS.map((b) => b.toLowerCase());

  it('cada recurso tiene archivo propio del juego y pintor provisorio que llena cada cuadro', () => {
    expect(m.assets.map((a) => a.id).sort()).toEqual(['error', 'fondo', 'lugar', 'punto', 'sello', 'ticket'].map((n) => `sale-esa/${n}`));
    for (const s of m.assets) {
      expect(s.file).toBe(`games/${s.id}.png`);
      expect(s.game).toBe('sale-esa');
      const img = paint(s, PAINTERS.get(s.id)!);
      const n = s.frames ?? 1;
      expect(s.frameNames?.length ?? 1).toBe(n);
      for (let f = 0; f < n; f++) {
        let px = 0;
        for (let y = 0; y < s.size[1]; y++) for (let x = 0; x < s.size[0]; x++) if (img.px[y * img.w + f * s.size[0] + x] >>> 24) px++;
        expect(px, `${s.id} cuadro ${f}`).toBeGreaterThan(0);
        if (s.alpha === 'opaque') expect(px).toBe(s.size[0] * s.size[1]);
      }
    }
    expect(spec('fondo').size).toEqual([160, 240]);
    expect(spec('fondo').alpha).toBe('opaque');
  });

  it('los nombres de cuadro que pide el render existen', () => {
    expect(spec('ticket').frameNames).toEqual(lower);
    expect(spec('lugar').frameNames).toEqual(lower);
    expect(spec('sello').frameNames).toEqual(['sale', 'sale-esa', 'esa-no', 'se-enfrio']);
    expect(spec('punto').frameNames).toEqual(['falta', 'listo', 'error']);
    expect(Object.keys(spec('ticket').points ?? {}).sort()).toEqual(['contador', 'sello']);
  });

  it('los lugares (imagen) entran en las zonas tactiles de logic.ts', () => {
    const [w, h] = spec('lugar').size, [ax, ay] = spec('lugar').anchor!;
    for (const s of SLOTS) {
      const x0 = s.cx - ax, y0 = s.y + 55 - ay; // BURGER_BASE en index.ts
      expect(x0).toBeGreaterThanOrEqual(s.x + 2); // sin pisar el contorno de 2 px
      expect(x0 + w).toBeLessThanOrEqual(s.x + s.w - 2);
      expect(y0 + h).toBeLessThanOrEqual(s.y + s.h - 2);
    }
  });
});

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
