import { describe, expect, it } from 'vitest';
import type { Mix, RatingScale, Tobacco } from '../types/shisha';
import { daysOpen, isStale } from './freshness';
import { withRatingHistory, withVersion } from './history';
import { formatRating, formatRatingLong } from './rating';

const tobacco = (extra: Partial<Tobacco> = {}): Tobacco => ({
  id: 't', brand: 'B', flavor: 'F', rating: 0, tags: [], notes: '', inStash: true, grams: 50,
  createdAt: '2026-01-01', updatedAt: '2026-02-01', ...extra,
});
const rate = (t: Tobacco, rating: number, now: string) =>
  withRatingHistory(t, { ...t, rating, updatedAt: now }, now);

describe('rating history', () => {
  it('starts with the first change and keeps every rating', () => {
    let t = rate(tobacco(), 8, '2026-03-01');
    expect(t.ratingHistory).toBeUndefined();
    t = rate(t, 8, '2026-03-02');
    expect(t.ratingHistory).toBeUndefined();
    t = rate(t, 9, '2026-03-03');
    expect(t.ratingHistory).toEqual([{ rating: 8, at: '2026-01-01' }, { rating: 9, at: '2026-03-03' }]);
    t = rate(t, 7.5, '2026-03-04');
    expect(t.ratingHistory!.map((r) => r.rating)).toEqual([8, 9, 7.5]);
  });

  it('goes on after a time without a rating', () => {
    let t = tobacco({ rating: 7, ratingHistory: [{ rating: 8, at: 'a' }, { rating: 7, at: 'b' }] });
    t = rate(t, 0, 'c');
    expect(t.ratingHistory).toHaveLength(2);
    t = rate(t, 9, 'd');
    t = rate(t, 5, 'e');
    expect(t.ratingHistory!.map((r) => r.rating)).toEqual([8, 7, 9, 5]);
  });

  it('does not repeat an entry the form added itself', () => {
    const before = tobacco({ ratingHistory: [{ rating: 8, at: 'a' }] });
    const history = [{ rating: 8, at: 'a' }, { rating: 6, at: 'b' }];
    expect(withRatingHistory(before, { ...before, rating: 6, ratingHistory: history }, 'c').ratingHistory).toBe(history);
  });

  it('adds a rating given on a device without history', () => {
    const t = rate(tobacco({ rating: 4, ratingHistory: [{ rating: 8, at: 'a' }] }), 6, 'z');
    expect(t.ratingHistory).toEqual([{ rating: 8, at: 'a' }, { rating: 4, at: '2026-02-01' }, { rating: 6, at: 'z' }]);
  });

  it('keeps the newest 50', () => {
    let t = tobacco({ rating: 1 });
    for (let n = 0; n < 200; n += 1) t = rate(t, (n % 10) + 0.5, String(n).padStart(4, '0'));
    expect(t.ratingHistory).toHaveLength(50);
    expect(t.ratingHistory!.at(-1)!.at).toBe('0199');
  });
});

describe('mix versions', () => {
  const mix = (extra: Partial<Mix> = {}): Mix => ({
    id: 'm', name: 'M', rating: 8, tags: [], notes: 'n', createdAt: '', updatedAt: '',
    ingredients: [{ brand: 'A', flavor: 'a', percentage: 60 }, { brand: 'B', flavor: 'b', percentage: 40 }], ...extra,
  });
  const [a, b] = mix().ingredients;

  it('are only made when the recipe changes', () => {
    const same = [
      { name: 'New', rating: 3, notes: 'x', tags: ['t'] }, { packing: 'mixed' as const },
      { ingredients: [{ ...a, tobaccoId: 'linked' }, b] },
    ];
    for (const change of same) expect(withVersion(mix(), mix(change), 'now').versions, JSON.stringify(change)).toBeUndefined();
    const other = [
      { packing: 'layers' as const }, { ingredients: [b, a] }, { ingredients: [a] },
      { ingredients: [{ ...a, percentage: 50 }, { ...b, percentage: 50 }] },
    ];
    for (const change of other) expect(withVersion(mix(), mix(change), 'now').versions, JSON.stringify(change)).toHaveLength(1);
  });

  it('hold the old recipe and note, and cannot be lost by a form that leaves them out', () => {
    const first = withVersion(mix(), mix({ ingredients: [a], rating: 9 }), 'now', '  less b ');
    expect(first.versions).toEqual([
      { savedAt: 'now', ingredients: [a, b], packing: undefined, rating: 8, notes: 'n', changeNote: 'less b' },
    ]);
    expect(withVersion(first, { ...first, versions: undefined, name: 'X' }, 'later').versions).toEqual(first.versions);
    expect(withVersion(first, { ...first, versions: undefined, ingredients: [b] }, 'later', ' ').versions).toHaveLength(2);
  });

  it('keep the newest 20', () => {
    let m = mix();
    for (let n = 1; n <= 60; n += 1) m = withVersion(m, { ...m, ingredients: [{ ...a, percentage: n }] }, `t${n}`);
    expect(m.versions).toHaveLength(20);
    expect(m.versions!.at(-1)!.savedAt).toBe('t60');
  });
});

describe('formatRating', () => {
  it.each<[number, RatingScale, string, string]>([
    [0, 'ten', '—', 'Unrated'], [0, 'stars', '—', 'Unrated'], [0, 'percent', '—', 'Unrated'],
    [0.5, 'ten', '0.5', '0.5 / 10'], [0.5, 'stars', '0.25 ★', '0.25 of 5 ★'], [0.5, 'percent', '5%', '5%'],
    [8.5, 'ten', '8.5', '8.5 / 10'], [8.5, 'stars', '4.25 ★', '4.25 of 5 ★'], [8.5, 'percent', '85%', '85%'],
    [9, 'stars', '4.5 ★', '4.5 of 5 ★'], [10, 'ten', '10.0', '10.0 / 10'], [10, 'stars', '5 ★', '5 of 5 ★'],
    [10, 'percent', '100%', '100%'], [NaN, 'ten', '—', 'Unrated'], [-1, 'percent', '—', 'Unrated'],
  ])('%s as %s', (rating, scale, short, long) => {
    expect(formatRating(rating, scale)).toBe(short);
    expect(formatRatingLong(rating, scale)).toBe(long);
  });
});

describe('freshness', () => {
  const at = (text: string) => new Date(text).getTime();
  it('counts calendar days, also across clock changes', () => {
    const opened = tobacco({ openedAt: '2026-03-01' });
    expect(daysOpen(opened, at('2026-03-01T23:59:00'))).toBe(0);
    expect(daysOpen(opened, at('2026-03-02T00:01:00'))).toBe(1);
    expect(daysOpen(opened, at('2026-04-01T00:10:00'))).toBe(31);
    expect(daysOpen(tobacco({ openedAt: '2026-10-01' }), at('2026-11-01T23:50:00'))).toBe(31);
    expect(daysOpen(opened, at('2026-02-01T12:00:00'))).toBe(0);
  });
  it('knows nothing without a real date, and 0 days turns the warning off', () => {
    expect(daysOpen(tobacco())).toBeNull();
    expect(daysOpen(tobacco({ openedAt: 'yesterday' }))).toBeNull();
    const old = tobacco({ openedAt: '2026-01-01' });
    const now = at('2026-04-02T12:00:00');
    expect(isStale(old, 90, now)).toBe(true);
    expect(isStale(old, 91, now)).toBe(false);
    expect(isStale(old, 0, now)).toBe(false);
    expect(isStale({ ...old, inStash: false }, 90, now)).toBe(false);
  });
});
