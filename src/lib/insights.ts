import type { Mix, ShishaData, StashMode, Tobacco } from '../types/shisha';
import {
  checkMixAvailability,
  findMatchingTobacco,
  isTobaccoInStash,
  isTobaccoLowStock,
} from './stash';

/** Splits a bowl into whole grams per ingredient that always add up to the bowl size. */
export function splitBowl(percentages: number[], bowlGrams: number): number[] {
  const total = percentages.reduce((sum, p) => sum + p, 0);
  if (total <= 0) return percentages.map(() => 0);
  const target = Math.max(0, Math.round(bowlGrams));
  const exact = percentages.map((p) => (p / total) * target);
  const grams = exact.map(Math.floor);
  let left = target - grams.reduce((sum, g) => sum + g, 0);
  const byRemainder = exact
    .map((value, index) => ({ index, remainder: value - Math.floor(value) }))
    .sort((a, b) => b.remainder - a.remainder);
  for (const { index } of byRemainder) {
    if (left <= 0) break;
    grams[index] += 1;
    left -= 1;
  }
  return grams;
}

export interface Suggestion {
  kind: 'mix' | 'tobacco';
  mix?: Mix;
  tobacco?: Tobacco;
  weight: number;
}

const UNRATED_WEIGHT_RATING = 6;
/** Marks tobaccos meant only for mixing. Says how it is used, not how it tastes. */
const MIXER_TAG = 'mixer';

/**
 * Everything that can be smoked from the stash right now, better rated picks weighing more.
 * Tobaccos tagged "mixer" are not suggested on their own.
 */
export function smokeSuggestions(data: ShishaData): Suggestion[] {
  const mode = data.settings.stashMode;
  const weigh = (rating: number) => (rating > 0 ? rating : UNRATED_WEIGHT_RATING) ** 2;
  return [
    ...data.mixes
      .filter((m) => !m.deleted && checkMixAvailability(m, data.tobaccos, mode).makeable)
      .map((mix): Suggestion => ({ kind: 'mix', mix, weight: weigh(mix.rating) })),
    ...data.tobaccos
      .filter((t) => isTobaccoInStash(t, mode) && !t.tags.includes(MIXER_TAG))
      .map((tobacco): Suggestion => ({ kind: 'tobacco', tobacco, weight: weigh(tobacco.rating) })),
  ];
}

export function pickWeighted<T extends { weight: number }>(
  options: T[],
  random = Math.random(),
): T | undefined {
  let cursor = random * options.reduce((sum, o) => sum + o.weight, 0);
  for (const option of options) {
    cursor -= option.weight;
    if (cursor < 0) return option;
  }
  return options[options.length - 1];
}

export interface ShoppingEntry {
  key: string;
  brand: string;
  flavor: string;
  reason: 'out' | 'low' | 'not-in-diary';
  tobacco?: Tobacco;
  /** Names of mixes that need it */
  usedIn: string[];
}

const MIN_REBUY_RATING = 6;

export function buildShoppingList(
  data: Pick<ShishaData, 'tobaccos' | 'mixes'>,
  mode: StashMode,
  lowStockGrams: number,
): ShoppingEntry[] {
  const entries = new Map<string, ShoppingEntry>();

  for (const t of data.tobaccos) {
    if (t.deleted) continue;
    const low = isTobaccoLowStock(t, mode, lowStockGrams);
    if (isTobaccoInStash(t, mode) && !low) continue;
    entries.set(t.id, {
      key: t.id,
      brand: t.brand,
      flavor: t.flavor,
      reason: low ? 'low' : 'out',
      tobacco: t,
      usedIn: [],
    });
  }

  for (const mix of data.mixes) {
    if (mix.deleted) continue;
    for (const ing of mix.ingredients) {
      const match = findMatchingTobacco(ing, data.tobaccos);
      const key =
        match?.id ?? `${ing.brand.trim().toLowerCase()}::${ing.flavor.trim().toLowerCase()}`;
      let entry = entries.get(key);
      if (!entry) {
        if (match) continue; // well stocked
        entry = { key, brand: ing.brand, flavor: ing.flavor, reason: 'not-in-diary', usedIn: [] };
        entries.set(key, entry);
      }
      if (!entry.usedIn.includes(mix.name)) entry.usedIn.push(mix.name);
    }
  }

  return [...entries.values()]
    .filter((e) => {
      // Don't tell people to rebuy something they disliked, unless a mix needs it
      const rating = e.tobacco?.rating ?? 0;
      return e.usedIn.length > 0 || rating === 0 || rating >= MIN_REBUY_RATING;
    })
    .sort(
      (a, b) =>
        b.usedIn.length - a.usedIn.length || (b.tobacco?.rating ?? 0) - (a.tobacco?.rating ?? 0),
    );
}

export interface RatedGroup {
  name: string;
  average: number;
  count: number;
}

export interface FriendMatch {
  author: string;
  /** Tobaccos both of you rated */
  shared: number;
  averageDifference: number;
  biggest: { tobacco: Tobacco; theirs: number };
}

export interface TasteProfile {
  ratedCount: number;
  averageRating: number | null;
  /** Index 0 holds ratings up to 1, index 9 holds ratings above 9 */
  distribution: number[];
  brands: RatedGroup[];
  flavors: RatedGroup[];
  friends: FriendMatch[];
  unrated: Tobacco[];
}

function rankGroups(pairs: Array<[string, number]>, overall: number, limit: number): RatedGroup[] {
  const groups = new Map<string, { name: string; sum: number; count: number }>();
  for (const [name, rating] of pairs) {
    const key = name.trim().toLowerCase();
    const group = groups.get(key) ?? { name: name.trim(), sum: 0, count: 0 };
    group.sum += rating;
    group.count += 1;
    groups.set(key, group);
  }
  // Pull small groups toward the overall average so one lucky 10 doesn't top the list
  const score = (g: { sum: number; count: number }) => (g.sum + 2 * overall) / (g.count + 2);
  return [...groups.values()]
    .sort((a, b) => score(b) - score(a) || a.name.localeCompare(b.name))
    .slice(0, limit)
    .map((g) => ({ name: g.name, average: g.sum / g.count, count: g.count }));
}

export function computeTasteProfile(tobaccos: Tobacco[]): TasteProfile {
  const active = tobaccos.filter((t) => !t.deleted);
  const rated = active.filter((t) => t.rating > 0);
  const average = rated.length > 0 ? rated.reduce((s, t) => s + t.rating, 0) / rated.length : 0;

  const distribution = Array.from({ length: 10 }, () => 0);
  for (const t of rated) distribution[Math.min(10, Math.ceil(t.rating)) - 1] += 1;

  const byFriend = new Map<string, Array<{ tobacco: Tobacco; theirs: number }>>();
  for (const tobacco of rated) {
    for (const fr of tobacco.friendRatings ?? []) {
      if (fr.rating <= 0) continue;
      byFriend.set(fr.author, [
        ...(byFriend.get(fr.author) ?? []),
        { tobacco, theirs: fr.rating },
      ]);
    }
  }
  const difference = (x: { tobacco: Tobacco; theirs: number }) =>
    Math.abs(x.tobacco.rating - x.theirs);
  const friends = [...byFriend]
    .map(([author, shared]) => ({
      author,
      shared: shared.length,
      averageDifference: shared.reduce((s, x) => s + difference(x), 0) / shared.length,
      biggest: shared.reduce((a, b) => (difference(b) > difference(a) ? b : a)),
    }))
    .sort((a, b) => a.averageDifference - b.averageDifference);

  return {
    ratedCount: rated.length,
    averageRating: rated.length > 0 ? average : null,
    distribution,
    brands: rankGroups(rated.map((t) => [t.brand, t.rating]), average, 5),
    flavors: rankGroups(
      rated.flatMap((t) => t.tags
          .filter((tag) => tag !== MIXER_TAG)
          .map((tag): [string, number] => [tag, t.rating])),
      average,
      8,
    ),
    friends,
    unrated: active.filter((t) => t.rating <= 0),
  };
}
