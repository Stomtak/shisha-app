import { describe, expect, it } from 'vitest';
import type { Mix, SmokeSession, Tobacco } from '../types/shisha';
import { createInitialData } from './seed';
import { countNames, friendGap, mixStats, perMonth, ratingStats, sessionStats, stashStats } from './stats';

const NOW = new Date(2026, 11, 27, 12);
const t = (id: string, rating: number, more: Partial<Tobacco> = {}): Tobacco => ({
  id, brand: 'B', flavor: id, rating, tags: [], notes: '', inStash: false, grams: 0,
  createdAt: '2026-12-01T12:00:00.000Z', updatedAt: '2026-12-01T12:00:00.000Z', ...more,
});
const session = (smokedAt: Date, more: Partial<SmokeSession> = {}): SmokeSession => ({
  id: crypto.randomUUID(), smokedAt: smokedAt.toISOString(), title: 'S', items: [], rating: 0, notes: '', createdAt: '', updatedAt: '', ...more,
});

it('counts names without minding capitals and spaces', () => {
  expect(countNames(['Mint', ' mint', 'Berry', undefined, ''], 5)).toEqual([
    { name: 'Mint', count: 2 },
    { name: 'Berry', count: 1 },
  ]);
});

it('fills 12 months across a new year and ignores older or broken times', () => {
  const months = perMonth([new Date(2026, 0, 31, 23).toISOString(), new Date(2025, 11, 31).toISOString(), 'x', NOW.toISOString()], NOW);
  expect(months).toHaveLength(12);
  expect(months.map((m) => m.count)).toEqual([1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1]);
});

describe('ratings', () => {
  const list = [
    t('a', 9, { brand: 'Good', tags: ['mint'], leafType: 'dark', strength: 5 }),
    t('b', 8, { brand: 'Good', tags: ['mint', 'mixer'], leafType: 'dark' }),
    t('c', 3, { brand: 'Bad', tags: ['cola'], leafType: 'blonde', ratingHistory: [{ rating: 8, at: '1' }, { rating: 3, at: '2' }] }),
    t('d', 4, { brand: 'Bad', tags: ['cola'] }),
    t('e', 1, { brand: 'Once' }),
    t('w', 0, { wishlist: true }),
    t('x', 10, { deleted: true }),
  ];
  const s = ratingStats(list);
  it('finds the best and the disappointing', () => {
    expect(s.top.map((x) => x.id)).toEqual(['a', 'b', 'd', 'c', 'e']);
    expect(s.worstBrands).toEqual([{ name: 'Bad', average: 3.5, count: 2 }]); // one rating is not enough
    expect(s.worstTastes.map((g) => g.name)).toEqual(['cola']);
    expect(s.bestPerTaste.map((x) => [x.taste, x.tobacco.id])).toEqual([['cola', 'd'], ['mint', 'a']]);
    expect(s.leaf.map((g) => [g.name, g.average])).toEqual([['Dark leaf', 8.5], ['Blonde leaf', 3]]);
    expect(s.strength).toEqual([{ name: 'Strength 5', average: 9, count: 1 }]);
    expect(s.changes.map((c) => [c.tobacco.id, c.from, c.to])).toEqual([['c', 8, 3]]);
  });
  it('says who is stricter', () => {
    const f = (author: string, rating: number) => ({ author, rating, importedAt: '' });
    expect(friendGap([t('a', 8, { friendRatings: [f('Jan', 6), f('Eva', 9)] }), t('b', 5, { friendRatings: [f('Jan', 5)] })], 'Jan')).toBe(1);
  });
});

it('adds up the stash', () => {
  const data = createInitialData(false);
  data.settings.stashMode = 'grams';
  data.settings.staleAfterDays = 90;
  data.tobaccos = [
    t('a', 8, { grams: 100, inStash: true, packPrice: 200, packGrams: 50, openedAt: '2026-01-01', buyAgain: true }),
    t('b', 8, { grams: 20, inStash: true, brand: 'b ' }),
    t('c', 0, { wishlist: true }),
  ];
  expect(stashStats(data, NOW)).toMatchObject({
    total: 2, brands: 1, inStash: 2, wishlist: 1, grams: 120, value: 400, pricedCount: 1, averageGramPrice: 4, stale: 1, buyAgain: 1,
  });
});

it('sums up sessions', () => {
  const item = (flavor: string, grams: number, tobaccoId?: string) => ({ brand: 'B', flavor, grams, tobaccoId });
  const s = sessionStats(
    {
      tobaccos: [t('a', 8, { packPrice: 200, packGrams: 50 })],
      mixes: [{ id: 'm', name: 'New name' } as Mix],
      sessions: [
        session(new Date(2026, 11, 26, 20), { items: [item('x', 10, 'a'), item('y', 10)], mixId: 'm', title: 'Old name', bowl: 'Phunnel', company: 'Jan, Eva', rating: 9 }),
        session(new Date(2026, 5, 1, 20), { items: [item('X', 20)], company: 'jan' }),
        session(new Date(2026, 11, 26), { deleted: true, items: [item('z', 99)] }),
      ],
    },
    NOW,
  );
  expect(s).toMatchObject({ total: 2, grams: 40, averageBowl: 20, averageRating: 9, last30: 1, spent: 40 });
  expect(s.tobaccos).toEqual([{ name: 'B x', count: 2, grams: 30 }, { name: 'B y', count: 1, grams: 10 }]);
  expect(s.mixes).toEqual([{ name: 'New name', count: 1 }]);
  expect(s.company).toEqual([{ name: 'Jan', count: 2 }, { name: 'Eva', count: 1 }]);
  expect(s.days.filter((d) => d.count).map((d) => d.name)).toEqual(['Monday', 'Saturday']);
});

it('has numbers, not NaN, for an empty diary', () => {
  const data = createInitialData(false);
  for (const s of [ratingStats([]), stashStats(data), sessionStats(data), mixStats(data)])
    expect(JSON.stringify(s)).not.toMatch(/null|NaN/);
});

it('does not count a bowl from a lounge as your cost, but as smoked', () => {
  const items = [{ brand: 'B', flavor: 'a', grams: 10, tobaccoId: 'a' }];
  const s = sessionStats({
    tobaccos: [t('a', 8, { packPrice: 200, packGrams: 50 })],
    mixes: [],
    sessions: [session(NOW, { items }), session(NOW, { items, packedBy: 'Lounge' })],
  }, NOW);
  expect(s).toMatchObject({ total: 2, grams: 20, spent: 40, packedBy: [{ name: 'Lounge', count: 1 }] });
});
