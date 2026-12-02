import { describe, expect, it } from 'vitest';
import { Rng } from '../../../src/engine/rng';
import {
  answerIndex, BAG_CX, BAG_TOP, bagAt, BURGERS, makeRound, pickBag, REVEAL_BEATS, revealEndMs, type Round, speedBonus,
} from '../../../src/games/en-que-bolsa/logic';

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
