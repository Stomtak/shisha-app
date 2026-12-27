import type { Mix, MixVersion, RatingEntry, Tobacco } from '../types/shisha';

const MAX_RATINGS = 50;
const MAX_VERSIONS = 20;

/** Remembers the old rating when it changes from one score to another. */
export function withRatingHistory(before: Tobacco, after: Tobacco, now: string): Tobacco {
  if (before.rating === after.rating || !(after.rating > 0)) return after;
  if (!(before.rating > 0)) {
    // Rated again after a time without a rating. A first rating needs no history yet.
    const history = after.ratingHistory ?? before.ratingHistory ?? [];
    if (history.length === 0 || history[history.length - 1].rating === after.rating) return after;
    return { ...after, ratingHistory: add(history, { rating: after.rating, at: now }) };
  }
  let history = before.ratingHistory ?? [];
  if (history.length === 0) {
    history = [{ rating: before.rating, at: before.createdAt }];
  } else if (history[history.length - 1].rating !== before.rating) {
    // Changed on a device that doesn't keep a history yet
    history = [...history, { rating: before.rating, at: before.updatedAt }];
  }
  return { ...after, ratingHistory: add(history, { rating: after.rating, at: now }) };
}

const add = (history: RatingEntry[], entry: RatingEntry) => [...history, entry].slice(-MAX_RATINGS);

/** Not saying how it is packed means mixed, so choosing "mixed" later is no new recipe. */
const recipe = (m: Mix) =>
  JSON.stringify([
    m.packing ?? 'mixed',
    m.ingredients.map((i) => [i.brand, i.flavor, i.percentage]),
  ]);

/** Keeps the previous recipe when the ingredients, their shares, order or packing change. */
export function withVersion(before: Mix, after: Mix, now: string, changeNote?: string): Mix {
  if (recipe(before) === recipe(after)) return { ...after, versions: before.versions };
  return {
    ...after,
    versions: [
      ...(before.versions ?? []),
      {
        savedAt: now,
        ingredients: before.ingredients,
        packing: before.packing,
        rating: before.rating,
        notes: before.notes,
        changeNote: changeNote?.trim() || undefined,
      },
    ].slice(-MAX_VERSIONS),
  };
}

/** Everything from both lists once, oldest first */
function union<T>(a: T[], b: T[], timeOf: (item: T) => string, max: number): T[] {
  const byTime = new Map([...a, ...b].map((item) => [timeOf(item), item]));
  return [...byTime.entries()]
    .sort(([x], [y]) => (x < y ? -1 : 1))
    .slice(-max)
    .map(([, item]) => item);
}

/** Two devices may each have added to the history before they synced. */
export const mergeRatingHistory = (a: RatingEntry[], b: RatingEntry[]): RatingEntry[] =>
  union(a, b, (entry) => entry.at, MAX_RATINGS);

export const mergeVersions = (a: MixVersion[], b: MixVersion[]): MixVersion[] =>
  union(a, b, (version) => version.savedAt, MAX_VERSIONS);
