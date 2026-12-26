import { describe, expect, it } from 'vitest';
import {
  buildShoppingList,
  computeTasteProfile,
  pickWeighted,
  smokeSuggestions,
  splitBowl,
} from './insights';
import { createInitialData } from './seed';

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
