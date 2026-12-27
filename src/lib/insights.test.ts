import { describe, expect, it } from 'vitest';
import {
  buildShoppingList,
  computeTasteProfile,
  pickWeighted,
  ratingFromDrag,
  smokeSuggestions,
  splitBowl,
} from './insights';
import { createInitialData } from './seed';
import type { Tobacco } from '../types/shisha';

describe('bowl weights and suggestions', () => {
  it('splits a bowl into whole grams that add up', () => {
    expect(splitBowl([60, 30, 10], 20)).toEqual([12, 6, 2]);
    expect(splitBowl([33, 33, 34], 20).reduce((a, b) => a + b, 0)).toBe(20);
    expect(splitBowl([50, 25], 15)).toEqual([10, 5]);
    expect(splitBowl([0, 0], 15)).toEqual([0, 0]);
  });

  it('only suggests what the stash allows', () => {
    const data = createInitialData(true);
    const names = () => smokeSuggestions(data).map((s) => s.mix?.name ?? s.tobacco?.flavor);
    expect(names()).toEqual(['Icy Pink Citrus', 'Pinkman', 'Pomelo']);

    data.tobaccos = data.tobaccos.map((t) =>
      t.flavor === 'Supernova' ? { ...t, inStash: false } : t,
    );
    expect(names()).toEqual(['Pinkman', 'Pomelo']);
  });

  it('leaves wishlist entries out', () => {
    const data = createInitialData(true);
    data.mixes = [];
    data.tobaccos = data.tobaccos.map((t) => (t.flavor === 'Pomelo' ? { ...t, wishlist: true } : t));
    expect(smokeSuggestions(data).map((s) => s.tobacco?.flavor)).toEqual(['Pinkman']);
  });

  it('picks by weight', () => {
    const options = [{ id: 'a', weight: 1 }, { id: 'b', weight: 3 }];
    expect(pickWeighted(options, 0.1)?.id).toBe('a');
    expect(pickWeighted(options, 0.5)?.id).toBe('b');
    expect(pickWeighted([], 0.5)).toBeUndefined();
  });
});

describe('shopping list', () => {
  it('lists empty, low, and unknown tobaccos but not disliked ones', () => {
    const data = createInitialData(true);
    data.mixes[0].ingredients.push({ brand: 'Adalya', flavor: 'Love 66', percentage: 10 });
    data.tobaccos.push({ ...data.tobaccos[3], id: 'bad', flavor: 'Bad One', rating: 3 });
    const reasons = (mode: 'checkmark' | 'grams', low: number) =>
      buildShoppingList(data, mode, low).map((e) => [e.flavor, e.reason]);

    expect(reasons('checkmark', 25)).toEqual([
      ['Love 66', 'not-in-diary'],
      ['Cane Mint', 'out'],
    ]);
    expect(reasons('grams', 50)).toContainEqual(['Supernova', 'low']);
  });

  it('follows the "buy again" answer before the rating', () => {
    const data = createInitialData(true);
    const [base] = data.tobaccos;
    const make = (flavor: string, extra: Partial<Tobacco>): Tobacco => ({
      ...base, id: flavor, brand: 'Test', flavor, inStash: false, grams: 0, ...extra,
    });
    data.tobaccos = [
      make('Good but no', { rating: 9, buyAgain: false }),
      make('Bad but yes', { rating: 3, buyAgain: true }),
      make('Low and yes', { rating: 2, buyAgain: true, inStash: true, grams: 10 }),
      make('Full and yes', { rating: 9, buyAgain: true, inStash: true, grams: 100 }),
      make('No but needed', { rating: 3, buyAgain: false }),
    ];
    data.mixes[0].ingredients = [{ brand: 'Test', flavor: 'No but needed', percentage: 100 }];
    expect(buildShoppingList(data, 'grams', 25).map((e) => [e.flavor, e.reason])).toEqual([
      ['No but needed', 'out'],
      ['Bad but yes', 'out'],
      ['Low and yes', 'low'],
    ]);
  });

  it('lists wishlist entries with their own reason', () => {
    const data = createInitialData(true);
    const wish = { ...data.tobaccos[3], id: 'wish', flavor: 'Wish', rating: 0, wishlist: true };
    data.tobaccos.push(wish, { ...wish, id: 'got', flavor: 'Got it', inStash: true });
    const list = buildShoppingList(data, 'checkmark', 25);
    expect(list.map((e) => [e.flavor, e.reason])).toEqual([
      ['Cane Mint', 'out'],
      ['Wish', 'wishlist'],
    ]);
  });

  it('knows a flavor by its other names', () => {
    const data = createInitialData(true);
    const [mix] = data.mixes;
    const ing = (flavor: string) => ({ brand: 'Darkside', flavor, percentage: 100 });
    data.tobaccos = [];
    data.mixes = [
      { ...mix, id: 'a', name: 'A', ingredients: [ing('Bnpapa')] },
      { ...mix, id: 'b', name: 'B', ingredients: [ing('BANANAPAPA')] },
    ];
    const list = buildShoppingList(data, 'checkmark', 25);
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ reason: 'not-in-diary', usedIn: ['A', 'B'] });

    data.tobaccos = [
      { ...createInitialData(true).tobaccos[0], brand: 'Darkside', flavor: 'Bananapapa', inStash: true },
    ];
    expect(buildShoppingList(data, 'checkmark', 25)).toEqual([]);
  });
});

describe('taste profile', () => {
  it('summarises ratings and separates unrated tobaccos', () => {
    const { tobaccos } = createInitialData(true); // 9, 8.5, 8, 9.5
    const profile = computeTasteProfile([
      ...tobaccos,
      { ...tobaccos[0], id: 'new', flavor: 'New', rating: 0 },
      { ...tobaccos[0], id: 'gone', rating: 1, deleted: true },
    ]);
    expect(profile.ratedCount).toBe(4);
    expect(profile.averageRating).toBe(8.75);
    expect(profile.distribution).toEqual([0, 0, 0, 0, 0, 0, 0, 1, 2, 1]);
    expect(profile.flavors.map((f) => f.name)).not.toContain('mixer');
    expect(profile.unrated.map((t) => t.flavor)).toEqual(['New']);
    expect(computeTasteProfile([]).averageRating).toBeNull();
  });

  it('leaves wishlist entries out of every number', () => {
    const { tobaccos } = createInitialData(true);
    const profile = computeTasteProfile([
      ...tobaccos,
      { ...tobaccos[0], id: 'wish', brand: 'Wish', rating: 0, wishlist: true },
      { ...tobaccos[0], id: 'odd', brand: 'Wish', rating: 1, wishlist: true, subRatings: { taste: 1 } },
    ]);
    expect(profile).toEqual(computeTasteProfile(tobaccos));
    expect(profile.unrated).toEqual([]);
  });

  it('averages only the sub-ratings that were given', () => {
    const { tobaccos } = createInitialData(true);
    expect(computeTasteProfile(tobaccos).subRatings).toEqual([]);
    tobaccos[0].subRatings = { taste: 8, smoke: 6 };
    tobaccos[1].subRatings = { taste: 9, smoke: 0 };
    expect(computeTasteProfile(tobaccos).subRatings).toEqual([
      { key: 'taste', average: 8.5, count: 2 },
      { key: 'smoke', average: 6, count: 1 },
    ]);
  });

  it('ranks a consistently good brand above a single high rating', () => {
    const [base] = createInitialData(true).tobaccos;
    const make = (brand: string, rating: number, i: number) => ({ ...base, id: `${brand}${i}`, brand, rating });
    const { brands } = computeTasteProfile([
      ...[9, 9, 9, 9].map((r, i) => make('Steady', r, i)),
      make('Lucky', 9.5, 0),
      ...[4, 4, 4].map((r, i) => make('Weak', r, i)),
    ]);
    expect(brands.map((b) => b.name)).toEqual(['Steady', 'Lucky', 'Weak']);
    expect(brands[1]).toMatchObject({ average: 9.5, count: 1 });
  });

  it('compares ratings with friends', () => {
    const { tobaccos } = createInitialData(true);
    const importedAt = '2026-12-26T00:00:00.000Z';
    tobaccos[0].friendRatings = [{ author: 'Kuba', rating: 8, importedAt }];
    tobaccos[1].friendRatings = [
      { author: 'Kuba', rating: 5.5, importedAt },
      { author: 'Notes only', rating: 0, notes: 'hm', importedAt },
    ];
    const { friends } = computeTasteProfile(tobaccos);
    expect(friends).toHaveLength(1);
    expect(friends[0]).toMatchObject({ author: 'Kuba', shared: 2, averageDifference: 2 });
    expect(friends[0].biggest.tobacco.flavor).toBe('Supernova');
  });
});

describe('rating by dragging', () => {
  it('goes from 0.5 on the left over 5 to 10 on the right', () => {
    expect([-500, -100, 0, 50, 100, 500].map((dx) => ratingFromDrag(dx, 100))).toEqual([
      0.5, 0.5, 5, 7.5, 10, 10,
    ]);
  });

  it('keeps to whole points when the scale needs it', () => {
    expect([-100, -30, 0, 50, 100].map((dx) => ratingFromDrag(dx, 100, 1))).toEqual([1, 4, 5, 8, 10]);
  });
});
