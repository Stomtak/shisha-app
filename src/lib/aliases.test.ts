import { describe, expect, it } from 'vitest';
import aliases from '../data/aliases.json';
import lines from '../data/tobaccos.json';
import type { Mix, Tobacco } from '../types/shisha';
import { flavorKey, otherNames } from './aliases';
import { buildCatalog, searchFlavors, searchKey, type CatalogLine } from './catalog';
import { checkMixAvailability, findMatchingTobacco } from './stash';

const tobacco = (id: string, flavor: string, inStash: boolean, extra: Partial<Tobacco> = {}): Tobacco => ({
  id, brand: 'Darkside', flavor, rating: 0, tags: [], notes: '', inStash, grams: inStash ? 50 : 0,
  createdAt: '', updatedAt: '', ...extra,
});

describe('alias list', () => {
  const brands = new Set((lines as CatalogLine[]).map((l) => l.brand));
  const compact = (text: string) => searchKey(text).replace(/ /g, '');

  it.each(Object.entries(aliases as Record<string, Record<string, string>>))('%s is consistent', (brand, pairs) => {
    expect(brands).toContain(brand);
    const packs = Object.keys(pairs).map(searchKey);
    expect(new Set(packs).size, 'one original per pack name').toBe(packs.length);
    const listed = (lines as CatalogLine[]).filter((l) => l.brand === brand).flatMap((l) => l.flavors);
    for (const [pack, original] of Object.entries(pairs)) {
      expect(packs, `${original} is itself a pack name`).not.toContain(searchKey(original));
      expect(flavorKey(brand, pack)).toBe(flavorKey(brand, original));
      expect(otherNames(brand, pack)[0]).toBe(original);
      expect(otherNames(brand, original)).toContain(pack);
      // "Lemonblast" would never meet the listed "Lemon Blast"
      const nearly = listed.filter((f) => compact(f) === compact(original) && flavorKey(brand, f) !== flavorKey(brand, original));
      expect(nearly, original).toEqual([]);
    }
  });

  it('only joins names of the same brand', () => {
    expect(flavorKey('Darkside', 'Bnpapa')).toBe(flavorKey('Darkside', 'Bananapapa'));
    expect(flavorKey(' DARKSIDE', 'bnPapa ')).toBe(flavorKey('Darkside', 'Bananapapa'));
    expect(flavorKey('Element', 'Bnpapa')).not.toBe(flavorKey('Element', 'Bananapapa'));
    expect(flavorKey('A', '???')).not.toBe(flavorKey('A', '!!!'));
    expect(otherNames('Darkside', 'constructor')).toEqual([]);
  });

  it('finds the printed name when searching for the original', () => {
    const catalog = buildCatalog(lines as CatalogLine[], []);
    expect(searchFlavors(catalog, 'Darkside', 'lemon blast').map((f) => f.flavor)).toContain('Lm Blast');
    expect(searchFlavors(catalog, 'BlackBurn', 'shock green').map((f) => f.flavor)).toContain('Apple Shock');
    expect(searchFlavors(catalog, 'Hide', 'watermelo').map((f) => f.flavor)).toContain('Watermelio');
  });
});

describe('finding an ingredient in the diary', () => {
  const ingredient = { brand: 'darkside', flavor: 'Bananapapa', percentage: 100 };
  const mix: Mix = { id: 'm', name: 'M', rating: 0, tags: [], notes: '', createdAt: '', updatedAt: '', ingredients: [ingredient] };

  it('works through the other name', () => {
    const pack = tobacco('1', 'Bnpapa', true);
    expect(findMatchingTobacco(ingredient, [pack])).toBe(pack);
    expect(checkMixAvailability(mix, [pack], 'checkmark').makeable).toBe(true);
    expect(checkMixAvailability(mix, [{ ...pack, brand: 'Element' }], 'checkmark').makeable).toBe(false);
    expect(checkMixAvailability(mix, [{ ...pack, deleted: true }], 'checkmark').makeable).toBe(false);
  });

  it('prefers the pack that is in stock, but respects a chosen one', () => {
    const [empty, full] = [tobacco('1', 'Bananapapa', false), tobacco('2', 'Bnpapa', true)];
    expect(findMatchingTobacco(ingredient, [empty, full])).toBe(full);
    expect(findMatchingTobacco({ ...ingredient, tobaccoId: '1' }, [empty, full])).toBe(empty);
    expect(findMatchingTobacco({ ...ingredient, tobaccoId: 'gone' }, [empty])).toBe(empty);
  });

  it('does not count a wish as available', () => {
    expect(checkMixAvailability(mix, [tobacco('1', 'Bnpapa', false, { wishlist: true })], 'checkmark').makeable).toBe(false);
  });
});
