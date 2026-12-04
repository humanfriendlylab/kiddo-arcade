import type { Page } from '@playwright/test';

export type KState = {
  state: string; stateT: number; lives: number; score: number; round: number; speed: number; bpm: number;
  game: string | null; t: number; totalMs: number; result: string | null;
  debug: { windowStart: number; windowEnd: number; windowCenter: number; outcome: string | null } | null;
  log: { result: string; firstInputMs: number | null }[];
  tutorial?: unknown;
};

export const k = {
  open: async (page: Page, params: string) => {
    await page.goto(`/?test&${params}`);
    await page.waitForFunction(() => (window as any).__kiddo);
  },
  step: (page: Page, n = 1) => page.evaluate((n) => (window as any).__kiddo.step(n), n),
  state: (page: Page) => page.evaluate(() => (window as any).__kiddo.state()) as Promise<KState>,
  press: (page: Page, x: number, y: number) => page.evaluate(([x, y]) => (window as any).__kiddo.press(x, y), [x, y]),
  release: (page: Page, x: number, y: number) => page.evaluate(([x, y]) => (window as any).__kiddo.release(x, y), [x, y]),
  /** Avanza de a 1 tick hasta que se cumpla la condicion (max ticks). */
  until: async (page: Page, cond: (s: KState) => boolean, max = 2000) => {
    for (let i = 0; i < max; i++) {
      const s = await k.state(page);
      if (cond(s)) return s;
      await k.step(page, 1);
    }
    throw new Error('until: condicion no alcanzada');
  },
};
