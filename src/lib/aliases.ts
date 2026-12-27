import data from '../data/aliases.json';
import { searchKey } from './searchKey';

/** brand -> flavor as printed on some packs -> original name */
const toOriginal = new Map<string, string>();
const packNames = new Map<string, string[]>();
// A name of nothing but symbols has an empty search key, but is still a name of its own
const keyOf = (text: string) => searchKey(text) || text.trim();
const ids = new Map<string, string>();
/** Remembered, because every ingredient is compared with every tobacco */
function idOf(brand: string, flavor: string): string {
  const typed = `${brand}\n${flavor}`;
  let id = ids.get(typed);
  if (id === undefined) {
    id = `${keyOf(brand)}::${keyOf(flavor)}`;
    if (ids.size >= 20_000) ids.clear();
    ids.set(typed, id);
  }
  return id;
}

for (const [brand, pairs] of Object.entries(data as Record<string, Record<string, string>>)) {
  for (const [pack, original] of Object.entries(pairs)) {
    toOriginal.set(idOf(brand, pack), original);
    const id = idOf(brand, original);
    packNames.set(id, [...(packNames.get(id) ?? []), pack]);
  }
}

/** The same key for "Bnpapa" and "Bananapapa". */
export function flavorKey(brand: string, flavor: string): string {
  const id = idOf(brand, flavor);
  const original = toOriginal.get(id);
  return original ? idOf(brand, original) : id;
}

/** Other names the flavor is sold under, original first. */
export function otherNames(brand: string, flavor: string): string[] {
  const own = searchKey(flavor);
  const original = toOriginal.get(idOf(brand, flavor));
  return [...(original ? [original] : []), ...(packNames.get(flavorKey(brand, flavor)) ?? [])].filter(
    (name) => searchKey(name) !== own,
  );
}
