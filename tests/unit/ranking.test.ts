import { describe, expect, it } from 'vitest';
import { RANK_SIZE, cycleChar, insertRank, parseRank, rankPosition, sortRank, type RankEntry } from '../../src/shell/ranking';

const e = (name: string, score: number, at = 0): RankEntry => ({ name, score, orders: 5, at });

describe('ranking local', () => {
  it('ordena por puntos y, a igual puntaje, el más viejo arriba', () => {
    const s = sortRank([e('AAA', 100, 2), e('BBB', 300, 1), e('CCC', 100, 1)]);
    expect(s.map((x) => x.name)).toEqual(['BBB', 'CCC', 'AAA']);
  });

  it('posición: 0 puntos nunca entra; lista vacía entra primero', () => {
    expect(rankPosition([], 0)).toBeNull();
    expect(rankPosition([], 50)).toBe(0);
    expect(rankPosition([e('AAA', 100), e('BBB', 50)], 75)).toBe(1);
    // empatar no supera al que ya estaba
    expect(rankPosition([e('AAA', 100)], 100)).toBe(1);
  });

  it('con la tabla llena, solo entra si supera al último', () => {
    const full = Array.from({ length: RANK_SIZE }, (_, i) => e('AAA', 1000 - i * 10, i));
    expect(rankPosition(full, 910)).toBeNull(); // igual al décimo
    expect(rankPosition(full, 915)).toBe(9);
    expect(rankPosition(full, 5000)).toBe(0);
  });

  it('insertar recorta a 10 y devuelve la posición', () => {
    const full = Array.from({ length: RANK_SIZE }, (_, i) => e('AAA', 1000 - i * 10, i));
    const nuevo = e('ZZZ', 955, 99);
    const { list, pos } = insertRank(full, nuevo);
    expect(list).toHaveLength(RANK_SIZE);
    expect(pos).toBe(5);
    expect(list[5]).toBe(nuevo);
    expect(insertRank(full, e('LOW', 1, 100)).pos).toBeNull();
  });

  it('lee datos guardados con tolerancia a basura', () => {
    expect(parseRank(null)).toEqual([]);
    expect(parseRank('no es json')).toEqual([]);
    expect(parseRank('{"a":1}')).toEqual([]);
    const raw = JSON.stringify([e('BBB', 10), { name: 'xx', score: 5 }, e('AAA', 20), null, e('CCC', -3)]);
    expect(parseRank(raw).map((x) => x.name)).toEqual(['AAA', 'BBB']);
  });

  it('la rueda de iniciales da la vuelta', () => {
    expect(cycleChar('A', 1)).toBe('B');
    expect(cycleChar('A', -1)).toBe('9');
    expect(cycleChar('9', 1)).toBe('A');
    expect(cycleChar('?', 1)).toBe('A');
  });
});
