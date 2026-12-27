import type { LeafPreference, Tobacco } from '../types/shisha';
import { flavorKey } from './aliases';
import { tagsFor, type Catalog, type CatalogFlavor } from './catalog';
import { searchKey } from './searchKey';
import { tagSimilarity, tasteOf } from './mixing';

/** What the user already did with a flavor from the list */
export type OwnState = 'none' | 'wishlist' | 'tried';

export function ownStates(tobaccos: Tobacco[]): Map<string, OwnState> {
  const states = new Map<string, OwnState>();
  for (const t of tobaccos) {
    if (t.deleted) continue;
    const key = flavorKey(t.brand, t.flavor);
    if (states.get(key) !== 'tried') states.set(key, t.wishlist ? 'wishlist' : 'tried');
  }
  return states;
}

export interface TasteResult {
  flavor: CatalogFlavor;
  tags: string[];
}

export function similarFlavors(tobacco: Tobacco, catalog: Catalog, limit = 6): TasteResult[] {
  const own = flavorKey(tobacco.brand, tobacco.flavor);
  let wanted = tasteOf(tobacco);
  if (wanted.length === 0) {
    // No tags and a name like "Pinkman": the list may still know what it tastes of
    const listed = catalog.flavors.find((f) => flavorKey(f.brand, f.flavor) === own);
    wanted = listed ? tagsFor(listed) : [];
  }
  if (wanted.length === 0) return [];
  const seen = new Set([own]);
  return catalog.flavors
    .map((flavor) => {
      const tags = tagsFor(flavor);
      return { flavor, tags, score: tagSimilarity(wanted, tags) };
    })
    .filter((r) => r.score >= 0.5)
    .sort((a, b) => b.score - a.score)
    .filter((r) => {
      const key = flavorKey(r.flavor.brand, r.flavor.flavor);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, limit)
    .map(({ flavor, tags }) => ({ flavor, tags }));
}

export interface BrandProgress {
  brand: string;
  total: number;
  tried: number;
}

/** Counts a flavor once, even when it is sold in several lines or under two names. */
export function brandProgress(catalog: Catalog, tobaccos: Tobacco[]): BrandProgress[] {
  const states = ownStates(tobaccos);
  const brands = new Map<string, { brand: string; keys: Set<string> }>();
  for (const f of catalog.flavors) {
    const id = searchKey(f.brand);
    const entry = brands.get(id) ?? { brand: f.brand, keys: new Set<string>() };
    entry.keys.add(flavorKey(f.brand, f.flavor));
    brands.set(id, entry);
  }
  return [...brands.values()]
    .map(({ brand, keys }) => ({
      brand,
      total: keys.size,
      tried: [...keys].filter((k) => states.get(k) === 'tried').length,
    }))
    .sort((a, b) => b.tried - a.tried || a.brand.localeCompare(b.brand));
}

/** Tags and leaf types the user added to their own entries, on top of the built-in list. */
export function withOwnDetails(catalog: Catalog, tobaccos: Tobacco[]): Catalog {
  const own = new Map(
    tobaccos.filter((t) => !t.deleted).map((t) => [flavorKey(t.brand, t.flavor), t]),
  );
  if (own.size === 0) return catalog;
  return {
    ...catalog,
    flavors: catalog.flavors.map((f) => {
      const mine = own.get(flavorKey(f.brand, f.flavor));
      if (!mine) return f;
      return {
        ...f,
        tags: [...new Set([...f.tags, ...mine.tags])],
        leafType: f.leafType ?? mine.leafType,
      };
    }),
  };
}

export const onlyLeaf = (catalog: Catalog, leaf: LeafPreference): Catalog =>
  leaf === 'all' ? catalog : { ...catalog, flavors: catalog.flavors.filter((f) => f.leafType === leaf) };
