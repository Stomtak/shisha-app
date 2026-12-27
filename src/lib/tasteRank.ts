import type { LeafType } from '../types/shisha';
import { flavorKey } from './aliases';
import { tagsFor, type Catalog, type CatalogFlavor } from './catalog';

/** How close two tastes are, 0..1. Anything not listed has nothing in common. */
const RELATED: Array<[a: string, b: string, closeness: number]> = [
  // Dessert
  ['chocolate', 'caramel', 0.75], ['chocolate', 'nutty', 0.7], ['chocolate', 'coffee', 0.65],
  ['chocolate', 'vanilla', 0.55], ['chocolate', 'dessert', 0.5], ['chocolate', 'creamy', 0.45],
  ['caramel', 'vanilla', 0.7], ['caramel', 'nutty', 0.65], ['caramel', 'coffee', 0.55],
  ['caramel', 'dessert', 0.6], ['caramel', 'creamy', 0.55], ['caramel', 'sweet', 0.4],
  ['vanilla', 'creamy', 0.7], ['vanilla', 'dessert', 0.6], ['nutty', 'dessert', 0.5], ['nutty', 'coffee', 0.55],
  ['creamy', 'dessert', 0.6], ['coffee', 'dessert', 0.35], ['coffee', 'creamy', 0.4],
  ['cinnamon', 'spicy', 0.8], ['cinnamon', 'dessert', 0.45], ['cinnamon', 'apple', 0.35],
  // Sweets
  ['candy', 'gum', 0.7], ['candy', 'sweet', 0.6], ['candy', 'fruity', 0.35], ['gum', 'mint', 0.4],
  // Berries
  ['strawberry', 'raspberry', 0.75], ['blueberry', 'blackberry', 0.75], ['raspberry', 'blackberry', 0.7],
  ['strawberry', 'blueberry', 0.55], ['blueberry', 'currant', 0.65], ['blackberry', 'currant', 0.7],
  ['cranberry', 'currant', 0.7], ['cranberry', 'raspberry', 0.6], ['cranberry', 'sour', 0.4],
  ['strawberry', 'berry', 0.6], ['raspberry', 'berry', 0.6], ['blueberry', 'berry', 0.6],
  ['blackberry', 'berry', 0.6], ['cranberry', 'berry', 0.6], ['currant', 'berry', 0.6],
  ['cherry', 'berry', 0.45], ['cherry', 'plum', 0.55], ['cherry', 'raspberry', 0.5],
  ['pomegranate', 'cranberry', 0.6], ['pomegranate', 'berry', 0.45], ['grape', 'berry', 0.4], ['grape', 'currant', 0.5],
  // Citrus
  ['lemon', 'lime', 0.85], ['orange', 'mandarin', 0.9], ['grapefruit', 'orange', 0.6], ['grapefruit', 'lemon', 0.55],
  ['grapefruit', 'lime', 0.55], ['lemon', 'orange', 0.5], ['lemon', 'lemongrass', 0.6], ['lemon', 'mandarin', 0.45],
  ['lemon', 'citrus', 0.65], ['lime', 'citrus', 0.65], ['orange', 'citrus', 0.65], ['mandarin', 'citrus', 0.65],
  ['grapefruit', 'citrus', 0.65], ['lemongrass', 'citrus', 0.45], ['lemon', 'sour', 0.4], ['lime', 'sour', 0.4],
  // Tropical
  ['mango', 'passion fruit', 0.7], ['mango', 'pineapple', 0.65], ['mango', 'guava', 0.7], ['mango', 'peach', 0.55],
  ['pineapple', 'coconut', 0.55], ['pineapple', 'passion fruit', 0.6], ['passion fruit', 'guava', 0.6],
  ['banana', 'coconut', 0.45], ['banana', 'creamy', 0.35], ['kiwi', 'feijoa', 0.65], ['feijoa', 'guava', 0.6],
  ['lychee', 'guava', 0.45], ['lychee', 'floral', 0.4], ['kiwi', 'cactus', 0.45], ['coconut', 'creamy', 0.4],
  ['mango', 'tropical', 0.6], ['pineapple', 'tropical', 0.6], ['coconut', 'tropical', 0.5], ['banana', 'tropical', 0.45],
  ['kiwi', 'tropical', 0.5], ['passion fruit', 'tropical', 0.6], ['lychee', 'tropical', 0.55],
  ['guava', 'tropical', 0.6], ['feijoa', 'tropical', 0.55],
  // Other fruit
  ['peach', 'apricot', 0.9], ['peach', 'plum', 0.5], ['apricot', 'plum', 0.55], ['pear', 'apple', 0.65],
  ['pear', 'quince', 0.75], ['apple', 'quince', 0.65], ['watermelon', 'melon', 0.8], ['melon', 'cucumber', 0.4],
  ['cactus', 'melon', 0.4], ['fig', 'plum', 0.5], ['fig', 'sweet', 0.35],
  ['fruity', 'berry', 0.5], ['fruity', 'tropical', 0.5], ['fruity', 'peach', 0.4], ['fruity', 'apple', 0.4],
  ['fruity', 'grape', 0.4], ['fruity', 'melon', 0.4], ['fruity', 'citrus', 0.35],
  // Fresh
  ['mint', 'menthol', 0.75], ['mint', 'icy', 0.5], ['menthol', 'icy', 0.85], ['mint', 'fresh', 0.5],
  ['cucumber', 'fresh', 0.7], ['icy', 'fresh', 0.45], ['mint', 'herbal', 0.45],
  // Drinks
  ['cola', 'drink', 0.5], ['tea', 'drink', 0.45], ['coffee', 'drink', 0.35], ['cocktail', 'drink', 0.55],
  ['tea', 'herbal', 0.45], ['tea', 'floral', 0.35], ['cola', 'cherry', 0.3],
  // Spices, herbs, flowers
  ['spicy', 'anise', 0.4], ['anise', 'paan', 0.35], ['spicy', 'paan', 0.35], ['floral', 'lavender', 0.85],
  ['lavender', 'herbal', 0.5], ['herbal', 'lemongrass', 0.6], ['herbal', 'woody', 0.45], ['floral', 'herbal', 0.35],
];

const closeness = new Map<string, number>();
for (const [a, b, value] of RELATED) {
  closeness.set(`${a}|${b}`, value);
  closeness.set(`${b}|${a}`, value);
}

export const tasteCloseness = (a: string, b: string) =>
  a === b ? 1 : (closeness.get(`${a}|${b}`) ?? 0);

export interface RankedFlavor {
  flavor: CatalogFlavor;
  tags: string[];
  /** 0..1, how well it fits what was asked for */
  score: number;
  /** Has every wanted taste itself */
  exact: boolean;
  /** How many of the wanted tastes it has itself */
  hits: number;
}

const MIN_SCORE = 0.35;

/**
 * Orders flavors by how close they are to the wanted tastes instead of filtering:
 * chocolate comes first, then caramel, nuts and coffee. Avoided tastes are left out.
 */
export function rankByTaste(
  catalog: Catalog,
  want: string[],
  avoid: string[],
  leaf?: LeafType,
): RankedFlavor[] {
  if (want.length === 0) return [];
  // One flavor under two names ("B Monster", "Bergamonster") may have different tags for each
  const allTags = new Map<string, Set<string>>();
  for (const flavor of catalog.flavors) {
    const key = flavorKey(flavor.brand, flavor.flavor);
    allTags.set(key, new Set([...(allTags.get(key) ?? []), ...tagsFor(flavor)]));
  }

  const best = new Map<string, RankedFlavor>();
  for (const flavor of catalog.flavors) {
    if (leaf && flavor.leafType !== leaf) continue;
    const key = flavorKey(flavor.brand, flavor.flavor);
    const tags = [...allTags.get(key)!];
    if (tags.length === 0 || avoid.some((a) => tags.includes(a))) continue;

    const covered =
      want.reduce((sum, w) => sum + Math.max(...tags.map((t) => tasteCloseness(w, t))), 0) /
      want.length;
    if (covered < MIN_SCORE) continue;
    // Prefer flavors that are about the wanted taste over those that merely contain it
    const focus =
      tags.reduce((sum, t) => sum + Math.max(...want.map((w) => tasteCloseness(w, t))), 0) /
      tags.length;
    const ranked = {
      flavor,
      tags,
      score: covered * 0.85 + focus * 0.15,
      exact: want.every((w) => tags.includes(w)),
      hits: want.filter((w) => tags.includes(w)).length,
    };
    const known = best.get(key);
    if (!known || ranked.score > known.score) best.set(key, ranked);
  }
  return [...best.values()].sort(
    (a, b) =>
      b.hits - a.hits ||
      b.score - a.score ||
      a.flavor.flavor.localeCompare(b.flavor.flavor),
  );
}

/** The tags that make a flavor similar, best match for each wanted taste. */
export function closestTags(want: string[], tags: string[]): string[] {
  const reasons = want.flatMap((w) => {
    const [top] = tags
      .map((tag) => ({ tag, value: tasteCloseness(w, tag) }))
      .sort((a, b) => b.value - a.value);
    return top && top.value > 0 ? [top.tag] : [];
  });
  return [...new Set(reasons)];
}
