import { describe, expect, it } from 'vitest';
import type { Tobacco } from '../types/shisha';
import { duelRanking, duelResult, duelScoreOf, nextDuel } from './duels';

const tobacco = (id: string, extra: Partial<Tobacco> = {}): Tobacco => ({
  id, brand: 'B', flavor: id, rating: 7, tags: [], notes: '', inStash: false, grams: 0,
  createdAt: '', updatedAt: '', ...extra,
});
const pool = (n: number) => Array.from({ length: n }, (_, i) => tobacco(`t${i}`));
const seeded = (seed: number) => () => {
  seed = (seed * 1103515245 + 12345) % 2147483648;
  return seed / 2147483648;
};

describe('duels', () => {
  it('needs two rated tobaccos', () => {
    expect(nextDuel([])).toBeNull();
    expect(nextDuel(pool(1))).toBeNull();
    expect(nextDuel([
      tobacco('a'), tobacco('unrated', { rating: 0 }), tobacco('wish', { wishlist: true }), tobacco('gone', { deleted: true }),
    ])).toBeNull();
  });

  it('keeps working with only two', () => {
    const two = pool(2);
    let previous: [string, string] | undefined;
    for (let n = 0; n < 50; n += 1) {
      const [a, b] = nextDuel(two, previous)!;
      expect(new Set([a.id, b.id]).size).toBe(2);
      previous = [a.id, b.id];
    }
  });

  it.each([3, 4, 9, 40])('is fair to everyone among %i tobaccos', (size) => {
    const random = seeded(size);
    let tobaccos = pool(size);
    let previous: [string, string] | undefined;
    const wrong: string[][] = [];
    for (let n = 0; n < size * 10; n += 1) {
      const [a, b] = nextDuel(tobaccos, previous, random)!;
      if (a.id === b.id || (previous?.includes(a.id) && previous.includes(b.id))) wrong.push([a.id, b.id]);
      const [w, l] = random() < 0.5 ? [a, b] : [b, a];
      const scores = duelResult(w, l);
      previous = [a.id, b.id];
      tobaccos = tobaccos.map((t) => t.id === w.id || t.id === l.id
        ? { ...t, duelScore: t.id === w.id ? scores.winner : scores.loser, duelCount: (t.duelCount ?? 0) + 1 }
        : t);
    }
    expect(wrong).toEqual([]);
    const counts = tobaccos.map((t) => t.duelCount ?? 0);
    expect(Math.min(...counts)).toBeGreaterThan(5);
    // What one wins the other loses
    expect(tobaccos.reduce((sum, t) => sum + duelScoreOf(t), 0)).toBe(size * 1000);
  });

  it('keeps scores finite however far apart they are', () => {
    let [strong, weak] = pool(2);
    for (let n = 0; n < 5000; n += 1) {
      const { winner, loser } = duelResult(strong, weak);
      [strong, weak] = [{ ...strong, duelScore: winner }, { ...weak, duelScore: loser }];
    }
    expect(duelScoreOf(strong)).toBeLessThan(5000);
    expect(duelScoreOf(weak)).toBeGreaterThan(-3000);
    const upset = duelResult(tobacco('x', { duelScore: -1e6 }), tobacco('y', { duelScore: 1e6 }));
    expect(Object.values(upset).every(Number.isFinite)).toBe(true);
  });

  it('ranks only what was compared', () => {
    const list = [tobacco('a', { duelScore: 990, duelCount: 1 }), tobacco('b'), tobacco('c', { duelScore: 1010, duelCount: 1 })];
    expect(duelRanking(list).map((t) => t.id)).toEqual(['c', 'a']);
  });
});
