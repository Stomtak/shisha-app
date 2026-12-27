import { describe, expect, it } from 'vitest';
import lines from '../data/tobaccos.json';
import { flavorKey } from './aliases';
import { buildCatalog, tagsFor, type CatalogLine } from './catalog';
import { closestTags, rankByTaste, tasteCloseness } from './tasteRank';

const small = buildCatalog(
  [
    {
      brand: 'Test',
      leafType: 'dark',
      flavors: ['Chocolate', 'Caramel', 'Hazelnut', 'Lemon', 'Chocolate Mint', 'Ice Caramel'],
    },
    { brand: 'Light', leafType: 'blonde', flavors: ['Chocolate', 'Mystery'] },
  ],
  [],
);
const names = (want: string[], avoid: string[] = [], leaf?: 'dark' | 'blonde') =>
  rankByTaste(small, want, avoid, leaf).map((r) => `${r.flavor.brand} ${r.flavor.flavor}`);
const full = buildCatalog(lines as CatalogLine[], []);

describe('ranking by taste', () => {
  it('puts chocolate first and related tastes below it', () => {
    const order = names(['chocolate']);
    expect(order.slice(0, 2).sort()).toEqual(['Light Chocolate', 'Test Chocolate']);
    expect(order.indexOf('Test Caramel')).toBeGreaterThan(order.indexOf('Test Chocolate Mint'));
    expect(order).toContain('Test Hazelnut');
    expect(order).not.toContain('Test Lemon');
    expect(order).not.toContain('Light Mystery');
  });

  it('leaves out avoided tastes', () => {
    expect(names(['chocolate'], ['mint', 'icy'])).not.toContain('Test Chocolate Mint');
    expect(names(['chocolate'], ['mint', 'icy'])).not.toContain('Test Ice Caramel');
  });

  it('can show only dark or only blonde tobacco', () => {
    expect(names(['chocolate'], [], 'blonde')).toEqual(['Light Chocolate']);
    expect(names(['chocolate'], [], 'dark').every((n) => n.startsWith('Test'))).toBe(true);
  });

  it('ranks flavors with all wanted tastes above partial ones', () => {
    expect(names(['chocolate', 'mint'])[0]).toBe('Test Chocolate Mint');
  });

  it('works on the full list', () => {
    const started = performance.now();
    const ranked = rankByTaste(full, ['chocolate'], []);
    expect(performance.now() - started).toBeLessThan(500);
    const firstPartial = ranked.findIndex((r) => !r.exact);
    expect(firstPartial).toBeGreaterThan(5);
    expect(ranked.slice(firstPartial).some((r) => r.exact)).toBe(false);
    expect(ranked.slice(firstPartial, firstPartial + 40).some((r) => r.tags.includes('caramel'))).toBe(true);
    expect(rankByTaste(full, [], [])).toEqual([]);
  });

  it('finds every exact match once, with none of the avoided tastes', () => {
    const exact = rankByTaste(full, ['berry', 'mint'], ['icy']).filter((r) => r.exact);
    const expected = full.flavors.filter((f) => {
      const tags = tagsFor(f);
      return tags.includes('berry') && tags.includes('mint') && !tags.includes('icy');
    });
    const keys = exact.map((r) => flavorKey(r.flavor.brand, r.flavor.flavor));
    expect(keys.length).toBeGreaterThan(10);
    expect(new Set(keys).size).toBe(keys.length);
    expect(new Set(keys)).toEqual(new Set(expected.map((f) => flavorKey(f.brand, f.flavor))));
    expect(rankByTaste(full, ['no such taste'], [])).toEqual([]);
  });

  it('ranks one wanted taste above two that are only close', () => {
    const two = buildCatalog(
      [{ brand: 'T', flavors: ['Iced Caramel Coffee', 'Peppermint', 'Dark Chocolate'] }],
      [],
    );
    const order = rankByTaste(two, ['chocolate', 'mint'], []).map((r) => r.flavor.flavor);
    expect(order.at(-1)).toBe('Iced Caramel Coffee');
  });

  it('leaves out a flavor when its other name has the avoided taste', () => {
    const shown = (want: string, avoid: string) =>
      rankByTaste(full, [want], [avoid]).map((r) => r.flavor.flavor);
    expect(shown('tea', 'citrus')).not.toContain('B Monster');
    expect(shown('mango', 'mint')).not.toContain('Maggo Sling');
  });

  it('says why something is similar', () => {
    expect(closestTags(['chocolate'], ['icy', 'caramel', 'creamy'])).toEqual(['caramel']);
    expect(closestTags(['chocolate', 'mint'], ['menthol', 'nutty'])).toEqual(['nutty', 'menthol']);
    expect(closestTags(['chocolate'], ['mint'])).toEqual([]);
  });

  it('is symmetric', () => {
    expect(tasteCloseness('caramel', 'chocolate')).toBe(tasteCloseness('chocolate', 'caramel'));
    expect(tasteCloseness('mint', 'mint')).toBe(1);
    expect(tasteCloseness('mint', 'banana')).toBe(0);
  });
});
