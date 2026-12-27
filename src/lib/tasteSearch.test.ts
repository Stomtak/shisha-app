import { describe, expect, it } from 'vitest';
import lines from '../data/tobaccos.json';
import type { Tobacco } from '../types/shisha';
import { flavorKey } from './aliases';
import { buildCatalog, type CatalogLine } from './catalog';
import { brandProgress, ownStates, similarFlavors } from './tasteSearch';

const catalog = buildCatalog(lines as CatalogLine[], []);
const tobacco = (brand: string, flavor: string, extra: Partial<Tobacco> = {}): Tobacco => ({
  id: `${brand}-${flavor}`, brand, flavor, rating: 0, tags: [], notes: '', inStash: false, grams: 0,
  createdAt: '', updatedAt: '', ...extra,
});
const fastest = (run: () => unknown) => {
  let best = Infinity;
  for (let n = 0; n < 5; n += 1) {
    const start = performance.now();
    run();
    best = Math.min(best, performance.now() - start);
  }
  return best;
};

describe('similarFlavors', () => {
  it('never returns the tobacco itself, whatever name it has', () => {
    for (const [flavor, twin] of [['Bnpapa', 'Bananapapa'], ['Bananapapa', 'Bnpapa'], ['BANANAPAPA ', 'Bnpapa']]) {
      for (const tags of [[], ['banana', 'tropical']]) {
        const found = similarFlavors(tobacco('Darkside', flavor, { tags }), catalog, 500);
        expect(found.length).toBeGreaterThan(5);
        const names = found.filter((r) => r.flavor.brand === 'Darkside').map((r) => r.flavor.flavor);
        expect(names).not.toContain(twin);
        expect(names).not.toContain(flavor.trim());
      }
    }
  });
  it('respects the limit and gives nothing for an unknown taste', () => {
    expect(similarFlavors(tobacco('X', 'Blueberry Mint'), catalog)).toHaveLength(6);
    expect(similarFlavors(tobacco('X', 'Zzz'), catalog)).toEqual([]);
  });
});

it('searches the whole list fast', () => {
  expect(fastest(() => similarFlavors(tobacco('Darkside', 'Bnpapa'), catalog))).toBeLessThan(50);
});

it('counts a flavor under two names as one and a wish as not tried', () => {
  const mine = [
    tobacco('Darkside', 'Bnpapa'), tobacco('Darkside', 'Bananapapa', { wishlist: true }),
    tobacco('Darkside', 'Pear', { wishlist: true }), tobacco('Darkside', 'Cosmos', { deleted: true }),
  ];
  const states = ownStates(mine);
  expect(states.get(flavorKey('Darkside', 'Bananapapa'))).toBe('tried');
  expect(states.get(flavorKey('Darkside', 'Pear'))).toBe('wishlist');
  expect(states.has(flavorKey('Darkside', 'Cosmos'))).toBe(false);
  const [first] = brandProgress(catalog, mine);
  expect(first).toMatchObject({ brand: 'Darkside', tried: 1 });
  expect(first.total).toBeLessThan(catalog.flavors.filter((f) => f.brand === 'Darkside').length);
});
