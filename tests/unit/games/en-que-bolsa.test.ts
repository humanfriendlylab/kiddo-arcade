import { describe, expect, it } from 'vitest';
import manifestJson from '../../../assets/graphics/games/en-que-bolsa/manifest.json';
import type { GfxManifest } from '../../../src/assets/gfx';
import { paint, PAINTERS } from '../../../src/assets/placeholders';
import { Rng } from '../../../src/engine/rng';
import {
  answerIndex, BAG_CX, BAG_TOP, bagAt, BURGERS, makeRound, pickBag, REVEAL_BEATS, revealEndMs, type Round, speedBonus,
} from '../../../src/games/en-que-bolsa/logic';
import '../../../src/games/en-que-bolsa/placeholders';

describe('en-que-bolsa: graficos', () => {
  const m = manifestJson as unknown as GfxManifest;
  const spec = (n: string) => m.assets.find((a) => a.id === `en-que-bolsa/${n}`)!;

  it('cada recurso tiene archivo propio del juego y pintor provisorio que llena cada cuadro', () => {
    expect(m.assets.map((a) => a.id).sort()).toEqual(
      ['bolsa', 'bolsa-abierta', 'error', 'fondo', 'papel', 'sello', 'ticket'].map((n) => `en-que-bolsa/${n}`),
    );
    for (const s of m.assets) {
      expect(s.file).toBe(`games/${s.id}.png`);
      expect(s.game).toBe('en-que-bolsa');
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
    expect(spec('ticket').frameNames).toEqual(['mira-bien', ...BURGERS.map((b) => b.toLowerCase())]);
    expect(spec('sello').frameNames).toEqual(['ahi-esta', 'esa-no-era', 'se-enfrio']);
    expect(Object.keys(spec('ticket').points ?? {}).sort()).toEqual(['barra', 'sello']);
  });

  it('bolsa cerrada y abierta comparten la base y no se salen de la zona tactil', () => {
    for (const n of ['bolsa', 'bolsa-abierta']) {
      const [w, h] = spec(n).size, [ax, ay] = spec(n).anchor!;
      expect(ay).toBe(h - 1);
      for (const cx of BAG_CX) {
        const i = BAG_CX.indexOf(cx), x0 = cx - ax;
        expect(bagAt(x0, 199)).toBe(i);
        expect(bagAt(x0 + w - 1, 199)).toBe(i);
      }
      expect(199 - ay).toBeGreaterThanOrEqual(BAG_TOP); // BAG_BASE en index.ts
    }
  });
});

describe('en-que-bolsa', () => {
  it('revelado 2 / 1,75 / 1,5 beats, empieza al terminar la consigna (beat 1)', () => {
    expect(REVEAL_BEATS).toEqual({ 0: 2, 1: 1.75, 2: 1.5 });
    expect(revealEndMs(0, 60000 / 140)).toBeCloseTo(3 * (60000 / 140));
    expect(revealEndMs(1, 60000 / 160)).toBeCloseTo(2.75 * 375);
    expect(revealEndMs(2, 60000 / 192)).toBeCloseTo(2.5 * 312.5);
  });

  it('ronda determinista: permutacion de las 3 burgers y una pedida', () => {
    expect(makeRound(new Rng(3))).toEqual(makeRound(new Rng(3)));
    const seenFirst = new Set<string>();
    const seenAsked = new Set<string>();
    for (let seed = 0; seed < 200; seed++) {
      const r = makeRound(new Rng(seed));
      expect([...r.layout].sort()).toEqual([...BURGERS].sort());
      expect(r.layout[answerIndex(r)]).toBe(r.asked);
      seenFirst.add(r.layout[0]);
      seenAsked.add(r.asked);
    }
    expect(seenFirst.size).toBe(3);
    expect(seenAsked.size).toBe(3);
  });

  it('taps durante el revelado se ignoran; despues, correcta gana e incorrecta pierde', () => {
    const round: Round = { layout: ['PARK', 'CHEESE', 'MELVIN'], asked: 'MELVIN' };
    expect(pickBag(round, 2, 999, 1000)).toBe('ignored');
    expect(pickBag(round, 0, 999, 1000)).toBe('ignored');
    expect(pickBag(round, 2, 1000, 1000)).toBe('win');
    expect(pickBag(round, 0, 1200, 1000)).toBe('lose');
    expect(pickBag(round, 1, 1200, 1000)).toBe('lose');
  });

  it('bolsas tactiles fuera de la consigna', () => {
    expect(BAG_TOP).toBeGreaterThan(49);
    BAG_CX.forEach((x, i) => expect(bagAt(x, BAG_TOP + 30)).toBe(i));
    expect(bagAt(80, 90)).toBeNull();
  });

  it('bonus por velocidad de respuesta', () => {
    expect(speedBonus(1000, 1000, 3000)).toBe(1);
    expect(speedBonus(2000, 1000, 3000)).toBeCloseTo(0.5);
    expect(speedBonus(3000, 1000, 3000)).toBe(0);
  });
});
