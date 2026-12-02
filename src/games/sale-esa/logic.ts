// Sale esa (M10) - logica pura.
// Un ticket pide una de las 3 burgers fijas de Kiddo; el jugador toca la que
// corresponde. N pedidos seguidos ganan; una eleccion incorrecta pierde al
// instante; el timeout pierde (lo aplica el shell con meta.timeoutResult).
import type { Rng } from '../../engine/rng';
import type { Speed } from '../../engine/types';

export const BURGERS = ['CHEESE', 'MELVIN', 'PARK'] as const;
export type Burger = (typeof BURGERS)[number];

/** Pedidos a despachar por velocidad. */
export const ORDERS: Record<Speed, number> = { 0: 2, 1: 3, 2: 3 };

/** Lugares fijos de las burgers en el mostrador (no cambian nunca). */
export const SLOT_W = 50;
export const SLOT_TOP = 136;
export const SLOT_BOTTOM = 214;
export interface Slot { burger: Burger; x: number; y: number; w: number; h: number; cx: number }
export const SLOTS: readonly Slot[] = BURGERS.map((burger, i) => {
  const x = 4 + i * (SLOT_W + 3);
  return { burger, x, y: SLOT_TOP, w: SLOT_W, h: SLOT_BOTTOM - SLOT_TOP, cx: x + SLOT_W / 2 };
});

/** Que burger se toco (o null si el toque cayo fuera de los lugares). */
export function hitSlot(x: number, y: number): Burger | null {
  for (const s of SLOTS) if (x >= s.x && x < s.x + s.w && y >= s.y && y < s.y + s.h) return s.burger;
  return null;
}

/** Secuencia de pedidos al azar: puede repetirse el nombre, pero nunca 3 veces seguidas. */
export function makeOrders(rng: Rng, n: number): Burger[] {
  const out: Burger[] = [];
  while (out.length < n) {
    const b = rng.pick(BURGERS);
    const k = out.length;
    if (k >= 2 && out[k - 1] === b && out[k - 2] === b) continue;
    out.push(b);
  }
  return out;
}

export type ServeResult = 'next' | 'win' | 'lose' | 'ignored';

export interface SaleState {
  orders: Burger[];
  served: number;
  outcome: 'win' | 'lose' | null;
}

export function newSale(orders: Burger[]): SaleState {
  return { orders, served: 0, outcome: null };
}

/** El jugador entrega una burger. Muta el estado y devuelve que paso. */
export function serve(s: SaleState, b: Burger): ServeResult {
  if (s.outcome) return 'ignored';
  if (b !== s.orders[s.served]) {
    s.outcome = 'lose';
    return 'lose';
  }
  s.served++;
  if (s.served >= s.orders.length) {
    s.outcome = 'win';
    return 'win';
  }
  return 'next';
}

/** Bonus por tiempo sobrante (0..1). */
export function timeBonus(t: number, totalMs: number): number {
  return Math.max(0, Math.min(1, 1 - t / totalMs));
}
