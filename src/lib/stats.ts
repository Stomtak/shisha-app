import type { LeafType, Mix, RatingEntry, ShishaData, SmokeSession, Tobacco } from '../types/shisha';
import { isStale } from './freshness';
import { MIXER_TAG, rankGroups, type RatedGroup } from './insights';
import { coalsInSet } from './runningSession';
import { recentTotals, sessionGrams } from './sessions';
import { checkMixAvailability, isTobaccoInStash } from './stash';

export interface Count {
  name: string;
  count: number;
}

const average = (values: number[]) =>
  values.length > 0 ? values.reduce((s, v) => s + v, 0) / values.length : 0;

const mine = (tobaccos: Tobacco[]) => tobaccos.filter((t) => !t.deleted && !t.wishlist);
const byRating = <T extends { rating: number }>(list: T[]) =>
  list.filter((x) => x.rating > 0).sort((a, b) => b.rating - a.rating);

/** How often each name comes up, most often first. Upper and lower case are the same name. */
export function countNames(names: Array<string | undefined>, limit: number): Count[] {
  const counts = new Map<string, Count>();
  for (const raw of names) {
    const name = raw?.trim();
    if (!name) continue;
    const entry = counts.get(name.toLowerCase()) ?? { name, count: 0 };
    entry.count += 1;
    counts.set(name.toLowerCase(), entry);
  }
  return [...counts.values()]
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
    .slice(0, limit);
}

/** The last 12 months, oldest first, with how many of the times fall into each. */
export function perMonth(times: string[], now = new Date()): Count[] {
  const months = Array.from({ length: 12 }, (_, i) => {
    const start = new Date(now.getFullYear(), now.getMonth() - 11 + i, 1);
    return { start, name: start.toLocaleDateString('en-GB', { month: 'short', year: 'numeric' }), count: 0 };
  });
  for (const time of times) {
    const at = new Date(time);
    const i =
      (at.getFullYear() - months[0].start.getFullYear()) * 12 + at.getMonth() - months[0].start.getMonth();
    if (months[i]) months[i].count += 1;
  }
  return months.map(({ name, count }) => ({ name, count }));
}

const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

/** One brand or taste needs this many ratings before it can disappoint. */
const ENOUGH = 2;
const LEAF_NAMES: Record<LeafType, string> = {
  dark: 'Dark leaf',
  blonde: 'Blonde leaf',
  herbal: 'Herbal',
  other: 'Other',
};

export interface MindChange {
  tobacco: Tobacco;
  from: number;
  to: number;
}

export function ratingStats(tobaccos: Tobacco[]) {
  const rated = byRating(mine(tobaccos));
  const overall = average(rated.map((t) => t.rating));
  const tagged = rated.flatMap((t) =>
    t.tags.filter((tag) => tag !== MIXER_TAG).map((tag): [string, number] => [tag, t.rating]),
  );

  const worst = (pairs: Array<[string, number]>): RatedGroup[] =>
    rankGroups(pairs, overall, Infinity)
      .filter((g) => g.count >= ENOUGH && g.average < overall)
      .reverse()
      .slice(0, 5);

  const groups = (of: (t: Tobacco) => string | undefined) => {
    const found = new Map<string, number[]>();
    for (const t of rated) {
      const name = of(t);
      if (name) found.set(name, [...(found.get(name) ?? []), t.rating]);
    }
    return found;
  };
  const asRows = (names: string[], found: Map<string, number[]>): RatedGroup[] =>
    names.flatMap((name) => {
      const values = found.get(name);
      return values ? [{ name, average: average(values), count: values.length }] : [];
    });

  const changes = rated.flatMap((tobacco): MindChange[] => {
    const history: RatingEntry[] = tobacco.ratingHistory ?? [];
    const from = history[0]?.rating;
    return from && from !== tobacco.rating ? [{ tobacco, from, to: tobacco.rating }] : [];
  });

  return {
    top: rated.slice(0, 5),
    worstBrands: worst(rated.map((t) => [t.brand, t.rating])),
    worstTastes: worst(tagged),
    /** The best tobacco for each of the tastes rated most often */
    bestPerTaste: countNames(tagged.map(([tag]) => tag), 8).map(({ name }) => ({
      taste: name,
      tobacco: rated.find((t) => t.tags.some((tag) => tag.trim().toLowerCase() === name.toLowerCase()))!,
    })),
    leaf: asRows(Object.values(LEAF_NAMES), groups((t) => t.leafType && LEAF_NAMES[t.leafType])),
    strength: asRows(
      ['1', '2', '3', '4', '5'].map((n) => `Strength ${n}`),
      groups((t) => (t.strength ? `Strength ${t.strength}` : undefined)),
    ),
    changes: changes
      .sort((a, b) => Math.abs(b.to - b.from) - Math.abs(a.to - a.from))
      .slice(0, 5),
  };
}

const gramPrice = (t: Tobacco | undefined) =>
  t?.packPrice && t.packGrams ? t.packPrice / t.packGrams : 0;

export function stashStats({ tobaccos, settings }: ShishaData, now = new Date()) {
  const own = mine(tobaccos);
  const inStash = own.filter((t) => isTobaccoInStash(t, settings.stashMode));
  const prices = own.map(gramPrice).filter((p) => p > 0);
  const priced = inStash.filter((t) => gramPrice(t) > 0);
  return {
    total: own.length,
    brands: new Set(own.map((t) => t.brand.trim().toLowerCase())).size,
    inStash: inStash.length,
    wishlist: tobaccos.filter((t) => !t.deleted && t.wishlist).length,
    /** Only meaningful when grams are tracked */
    grams: inStash.reduce((s, t) => s + t.grams, 0),
    value: priced.reduce((s, t) => s + t.grams * gramPrice(t), 0),
    pricedCount: priced.length,
    averageGramPrice: average(prices),
    stale: inStash.filter((t) => isStale(t, settings.staleAfterDays, now.getTime())).length,
    buyAgain: own.filter((t) => t.buyAgain).length,
    biggestBrands: countNames(own.map((t) => t.brand), 8),
    leaf: countNames(own.map((t) => t.leafType && LEAF_NAMES[t.leafType]), 4),
    added: perMonth(own.map((t) => t.createdAt), now),
  };
}

export function sessionStats(data: Pick<ShishaData, 'sessions' | 'tobaccos' | 'mixes'>, now = new Date()) {
  // A packed bowl isn't smoked yet
  const sessions = data.sessions.filter((s) => !s.deleted && !s.packed);
  const tobaccoOf = new Map(data.tobaccos.map((t) => [t.id, t]));
  const items = sessions.flatMap((s) => s.items);
  const withGrams = sessions.map(sessionGrams).filter((g) => g > 0);
  const lengths = sessions.flatMap((s) => (s.minutes ? [s.minutes] : []));
  // The set of a session that is still going on isn't finished
  const burned = sessions.filter((s) => s.coalSets && !s.running);
  const sets = burned.map((s) => s.coalSets ?? 0);
  const timed = burned.filter((s) => s.minutes);
  const total = (values: number[]) => values.reduce((a, b) => a + b, 0);
  const nameOfMix = (s: SmokeSession) =>
    s.mixId && (data.mixes.find((m) => m.id === s.mixId)?.name ?? s.title);

  const smoked = new Map<string, { name: string; count: number; grams: number }>();
  for (const { brand, flavor, grams } of items) {
    const name = `${brand} ${flavor}`.trim();
    const entry = smoked.get(name.toLowerCase()) ?? { name, count: 0, grams: 0 };
    entry.count += 1;
    entry.grams += grams;
    smoked.set(name.toLowerCase(), entry);
  }

  const days = WEEKDAYS.map((name) => ({ name, count: 0 }));
  for (const s of sessions) {
    const at = new Date(s.smokedAt);
    if (!Number.isNaN(at.getTime())) days[(at.getDay() + 6) % 7].count += 1;
  }

  return {
    total: sessions.length,
    grams: items.reduce((s, i) => s + i.grams, 0),
    averageBowl: average(withGrams),
    averageRating: average(sessions.map((s) => s.rating).filter((r) => r > 0)),
    averageMinutes: average(lengths),
    longestMinutes: Math.max(0, ...lengths),
    totalMinutes: total(lengths),
    timedCount: lengths.length,
    coalSets: total(sets),
    averageCoalSets: average(sets),
    /** Pieces, where the session says how many are in a set */
    coals: total(burned.map((s) => (s.coalSets ?? 0) * coalsInSet(s.coals))),
    minutesPerSet:
      timed.length > 0
        ? total(timed.map((s) => s.minutes ?? 0)) / total(timed.map((s) => s.coalSets ?? 0))
        : 0,
    last30: recentTotals(sessions, 30, now.getTime()).count,
    /** Only own bowls and tobaccos with a known price */
    spent: sessions
      .filter((s) => !s.packedBy)
      .flatMap((s) => s.items)
      .reduce((s, i) => s + i.grams * gramPrice(tobaccoOf.get(i.tobaccoId ?? '')), 0),
    months: perMonth(sessions.map((s) => s.smokedAt), now),
    days,
    tobaccos: [...smoked.values()].sort((a, b) => b.count - a.count || b.grams - a.grams).slice(0, 8),
    mixes: countNames(sessions.map((s) => nameOfMix(s) || undefined), 5),
    bowls: countNames(sessions.map((s) => s.bowl), 5),
    packs: countNames(sessions.map((s) => s.pack), 5),
    packedBy: countNames(sessions.map((s) => s.packedBy), 5),
    company: countNames(sessions.flatMap((s) => s.company?.split(',') ?? []), 5),
    best: byRating(sessions).slice(0, 5),
  };
}

export function mixStats({ mixes, tobaccos, settings }: ShishaData) {
  const own: Mix[] = mixes.filter((m) => !m.deleted);
  const rated = byRating(own);
  return {
    total: own.length,
    averageRating: average(rated.map((m) => m.rating)),
    makeable: own.filter((m) => checkMixAvailability(m, tobaccos, settings.stashMode).makeable).length,
    averageSize: average(own.map((m) => m.ingredients.length).filter((n) => n > 0)),
    top: rated.slice(0, 5),
    ingredients: countNames(own.flatMap((m) => m.ingredients.map((i) => `${i.brand} ${i.flavor}`)), 8),
    tastes: countNames(own.flatMap((m) => m.tags), 8),
  };
}

/** Above zero: this friend is stricter than you. */
export const friendGap = (tobaccos: Tobacco[], author: string): number =>
  average(
    mine(tobaccos)
      .filter((t) => t.rating > 0)
      .flatMap((t) =>
        (t.friendRatings ?? [])
          .filter((f) => f.author === author && f.rating > 0)
          .map((f) => t.rating - f.rating),
      ),
  );
