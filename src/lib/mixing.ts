import type { Mix, MixIngredient, ShishaData, Tobacco } from '../types/shisha';
import { guessTags } from './catalog';
import { flavorKey, otherNames } from './aliases';
import { findMatchingTobacco, isTobaccoInStash } from './stash';

/** Own tags, or what the name gives away when there are none. */
export function tasteOf(t: { brand: string; flavor: string; tags?: string[] }): string[] {
  if (t.tags && t.tags.length > 0) return t.tags;
  return [...new Set([t.flavor, ...otherNames(t.brand, t.flavor)].flatMap(guessTags))];
}

/** 0..1, how much two sets of tags have in common */
export function tagSimilarity(a: string[], b: string[]): number {
  if (a.length === 0 || b.length === 0) return 0;
  const shared = a.filter((tag) => b.includes(tag)).length;
  return shared / new Set([...a, ...b]).size;
}

/** Shares as 0..1 of the biggest one, so nothing negative, missing or huge breaks the sums. */
function weights(shares: number[]): number[] {
  const usable = shares.map((s) => (s > 0 ? Math.min(s, Number.MAX_VALUE) : 0));
  const biggest = Math.max(0, ...usable);
  return biggest > 0 ? usable.map((s) => s / biggest) : usable;
}

/** Changes one share and scales the others so the total stays 100. */
export function rebalance(shares: number[], index: number, value: number): number[] {
  if (shares.length <= 1) return shares.map(() => 100);
  const old = weights(shares);
  const others = shares.length - 1;
  const wanted = Number.isNaN(value) ? normalizeShares(shares)[index] : value;
  const target = Math.min(100 - others, Math.max(1, Math.round(wanted)));
  const rest = 100 - target;
  const oldRest = old.reduce((sum, s, i) => (i === index ? sum : sum + s), 0);
  const exact = old.map((s, i) =>
    i === index ? target : oldRest > 0 ? (s / oldRest) * rest : rest / others,
  );
  return roundTo100(exact, index);
}

/** Whole numbers of at least 1 that add up to 100, leaving `locked` untouched. */
function roundTo100(exact: number[], locked = -1): number[] {
  const out = exact.map((v) => Math.max(1, Math.floor(v)));
  let left = 100 - out.reduce((sum, v) => sum + v, 0);
  const order = exact
    .map((v, i) => ({ i, rest: v - Math.floor(v) }))
    .filter(({ i }) => i !== locked)
    .sort((a, b) => b.rest - a.rest)
    .map(({ i }) => i);
  for (let n = 0; left !== 0 && order.length > 0 && n < 1000; n += 1) {
    const i = order[n % order.length];
    if (left > 0) {
      out[i] += 1;
      left -= 1;
    } else if (out[i] > 1) {
      out[i] -= 1;
      left += 1;
    }
  }
  return out;
}

export function normalizeShares(shares: number[]): number[] {
  if (shares.length === 0) return [];
  const parts = weights(shares);
  const total = parts.reduce((sum, s) => sum + s, 0);
  return roundTo100(parts.map((s) => (total > 0 ? (s / total) * 100 : 100 / parts.length)));
}

const CLASHES: Array<[a: string[], b: string[], why: string]> = [
  [['anise'], ['tropical', 'berry', 'creamy', 'chocolate'], 'Anise usually takes over fruit and cream.'],
  [['paan'], ['berry', 'citrus', 'creamy', 'chocolate', 'coffee'], 'Paan is hard to combine with fruit or dessert.'],
  [['cola'], ['creamy', 'chocolate', 'coffee', 'floral'], 'Cola and creamy or floral flavors tend to turn soapy.'],
  [['cucumber'], ['chocolate', 'coffee', 'caramel', 'creamy'], 'Cucumber does not sit well with dessert flavors.'],
  [['coffee'], ['citrus', 'melon', 'tropical'], 'Coffee turns bitter next to juicy fruit.'],
  [['floral'], ['chocolate', 'coffee', 'cola'], 'Floral notes can taste like perfume here.'],
  [['grapefruit', 'lime', 'sour'], ['creamy', 'chocolate'], 'Sour citrus tends to curdle creamy flavors.'],
  [['herbal'], ['creamy', 'chocolate'], 'Herbal flavors rarely suit dessert ones.'],
];

const isIcy = (tags: string[]) => tags.includes('icy') || tags.includes('menthol');
/** Pure cooling, with no flavor of its own */
export const isCooler = (tags: string[]) =>
  isIcy(tags) && tags.every((t) => ['icy', 'menthol', 'mint', 'cooling', 'mixer', 'fresh'].includes(t));

export interface TastedShare {
  name: string;
  tags: string[];
  percentage: number;
}

/** Friendly warnings, never a hard rule. Traces under 5% are ignored. */
export function findClashes(parts: TastedShare[]): string[] {
  const relevant = parts.filter((p) => p.percentage >= 5);
  const warnings = new Set<string>();
  for (let i = 0; i < relevant.length; i += 1) {
    for (let j = i + 1; j < relevant.length; j += 1) {
      const [a, b] = [relevant[i], relevant[j]];
      for (const [left, right, why] of CLASHES) {
        const hits = (x: TastedShare, y: TastedShare) =>
          left.some((t) => x.tags.includes(t)) &&
          right.some((t) => y.tags.includes(t)) &&
          // Both already contain it, so it was meant that way
          !left.some((t) => y.tags.includes(t));
        if (hits(a, b) || hits(b, a)) {
          warnings.add(`${a.name} + ${b.name}: ${why}`);
          break;
        }
      }
    }
  }
  // Ice mint also cools, but it has a taste of its own: lemon and mint is a classic
  const isPureCooling = (p: TastedShare) => isCooler(p.tags) && !p.tags.includes('mint');
  const cooling = relevant.filter(isPureCooling).reduce((sum, p) => sum + p.percentage, 0);
  if (cooling > 25 && relevant.some((p) => !isPureCooling(p))) {
    warnings.add(`${Math.round(cooling)}% of pure cooling usually drowns the other flavors. Try 5 to 15%.`);
  }
  return [...warnings];
}

export interface SubstituteMatch {
  ingredient: MixIngredient;
  tobacco: Tobacco;
  similarity: number;
}

const MIN_SUBSTITUTE_SIMILARITY = 0.3;

/** The closest thing in the stash for every ingredient that isn't there. */
export function findSubstitutes(
  missing: MixIngredient[],
  mix: Mix,
  data: ShishaData,
  tasteOfIngredient: (i: MixIngredient) => string[] = (i) =>
    tasteOf(findMatchingTobacco(i, data.tobaccos) ?? i),
): SubstituteMatch[] {
  const keyOf = (i: MixIngredient) => {
    const { brand, flavor } = findMatchingTobacco(i, data.tobaccos) ?? i;
    return flavorKey(brand, flavor);
  };
  const used = new Set(
    mix.ingredients.map((i) => findMatchingTobacco(i, data.tobaccos)?.id).filter(Boolean),
  );
  // The same flavor in another pack or line may only fill its own gap
  const usedKeys = new Set(mix.ingredients.map(keyOf));
  const stash = data.tobaccos.filter(
    (t) => isTobaccoInStash(t, data.settings.stashMode) && !used.has(t.id),
  );
  const found: SubstituteMatch[] = [];
  for (const ingredient of missing) {
    const wanted = tasteOfIngredient(ingredient);
    const ownKey = keyOf(ingredient);
    const best = stash
      .map((tobacco) => ({ ingredient, tobacco, key: flavorKey(tobacco.brand, tobacco.flavor) }))
      .filter(({ key }) => key === ownKey || !usedKeys.has(key))
      .map(({ key, ...match }) => ({
        ...match,
        similarity: key === ownKey ? 1 : tagSimilarity(wanted, tasteOf(match.tobacco)),
      }))
      .sort((a, b) => b.similarity - a.similarity || b.tobacco.rating - a.tobacco.rating)[0];
    if (best && best.similarity >= MIN_SUBSTITUTE_SIMILARITY) {
      found.push(best);
      usedKeys.add(flavorKey(best.tobacco.brand, best.tobacco.flavor));
      stash.splice(stash.indexOf(best.tobacco), 1);
    }
  }
  return found;
}

/** Weighted 1..5 strength, or null when no ingredient has one. */
export function mixStrength(ingredients: MixIngredient[], tobaccos: Tobacco[]): number | null {
  let sum = 0;
  let weight = 0;
  for (const i of ingredients) {
    const strength = findMatchingTobacco(i, tobaccos)?.strength;
    if (!strength) continue;
    sum += strength * i.percentage;
    weight += i.percentage;
  }
  return weight > 0 ? sum / weight : null;
}

export interface BowlCost {
  total: number;
  /** Ingredients without a price */
  unknown: string[];
}

export function bowlCost(ingredients: MixIngredient[], grams: number[], tobaccos: Tobacco[]): BowlCost {
  let total = 0;
  const unknown: string[] = [];
  ingredients.forEach((ing, i) => {
    const t = findMatchingTobacco(ing, tobaccos);
    if (t?.packPrice && t.packGrams) total += (t.packPrice / t.packGrams) * grams[i];
    else unknown.push(ing.flavor);
  });
  return { total, unknown };
}

/** How much more (or less) than average each taste is liked, from the user's own ratings. */
export function tasteWeights(tobaccos: Tobacco[]): Map<string, number> {
  const rated = tobaccos.filter((t) => !t.deleted && t.rating > 0);
  if (rated.length === 0) return new Map();
  const average = rated.reduce((sum, t) => sum + t.rating, 0) / rated.length;
  const sums = new Map<string, { sum: number; count: number }>();
  for (const t of rated) {
    for (const tag of tasteOf(t)) {
      const s = sums.get(tag) ?? { sum: 0, count: 0 };
      sums.set(tag, { sum: s.sum + t.rating - average, count: s.count + 1 });
    }
  }
  return new Map([...sums].map(([tag, { sum, count }]) => [tag, sum / (count + 2)]));
}

const GOOD_PAIRS: Array<[string, string]> = [
  ['berry', 'citrus'], ['berry', 'creamy'], ['berry', 'mint'], ['citrus', 'mint'], ['tropical', 'citrus'],
  ['tropical', 'creamy'], ['tropical', 'mint'], ['melon', 'mint'], ['melon', 'berry'], ['grape', 'mint'],
  ['grape', 'berry'], ['peach', 'tea'], ['peach', 'berry'], ['peach', 'mint'], ['apple', 'cinnamon'],
  ['apple', 'dessert'], ['cola', 'lime'], ['cola', 'lemon'], ['tea', 'lemon'], ['tea', 'berry'], ['chocolate', 'mint'],
  ['chocolate', 'nutty'], ['chocolate', 'berry'], ['coffee', 'creamy'], ['coffee', 'nutty'], ['coffee', 'chocolate'],
  ['dessert', 'berry'], ['dessert', 'nutty'], ['vanilla', 'berry'], ['cocktail', 'citrus'], ['floral', 'berry'],
  ['pear', 'vanilla'], ['cherry', 'cola'], ['cherry', 'chocolate'], ['cactus', 'citrus'], ['banana', 'creamy'],
];

export interface MixIdea {
  key: string;
  name: string;
  ingredients: MixIngredient[];
  tags: string[];
  weight: number;
}

const ideaName = (parts: Tobacco[], cooler?: Tobacco) =>
  `${cooler ? 'Icy ' : ''}${parts.map((p) => p.flavor).join(' & ')}`;

/** Mixes that can be made right now, best first, steered by what the user rates highly. */
export function suggestMixes(data: ShishaData, limit = 40): MixIdea[] {
  const liked = tasteWeights(data.tobaccos);
  const tastes = new Map<Tobacco, string[]>();
  const taste = (t: Tobacco) => {
    const known = tastes.get(t) ?? tasteOf(t);
    tastes.set(t, known);
    return known;
  };
  const score = (t: Tobacco) =>
    (t.rating || 6) / 2 + taste(t).reduce((sum, tag) => sum + (liked.get(tag) ?? 0), 0);

  // One pack per flavor: two lines or two names of it don't make a mix
  const stash = new Map<string, Tobacco>();
  for (const t of data.tobaccos) {
    if (!isTobaccoInStash(t, data.settings.stashMode) || t.buyAgain === false) continue;
    const key = flavorKey(t.brand, t.flavor);
    const other = stash.get(key);
    if (!other || score(t) > score(other)) stash.set(key, t);
  }
  const coolers = [...stash.values()].filter((t) => isCooler(taste(t)));
  const mains = [...stash.values()]
    .filter((t) => !taste(t).includes('mixer') && !isCooler(taste(t)) && taste(t).length > 0)
    .map((t) => ({ t, score: score(t) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 40)
    .map(({ t }) => t);

  // A saved mix counts with or without something cooling in it
  const byId = new Map(data.tobaccos.filter((t) => !t.deleted).map((t) => [t.id, t]));
  const coolerKeys = new Set(
    [...byId.values()].filter((t) => isCooler(taste(t))).map((t) => flavorKey(t.brand, t.flavor)),
  );
  const flavorsOf = (parts: Array<{ brand: string; flavor: string }>) =>
    [...new Set(parts.map((p) => flavorKey(p.brand, p.flavor)))]
      .filter((key) => !coolerKeys.has(key))
      .sort()
      .join('+');
  const known = new Set(
    data.mixes
      .filter((m) => !m.deleted)
      .map((m) => flavorsOf(m.ingredients.map((i) => byId.get(i.tobaccoId ?? '') ?? i))),
  );

  const ideas: MixIdea[] = [];
  for (let i = 0; i < mains.length; i += 1) {
    for (let j = i + 1; j < mains.length; j += 1) {
      const [main, second] = [mains[i], mains[j]].sort((a, b) => score(b) - score(a));
      const [mt, st] = [taste(main), taste(second)];
      const harmony = GOOD_PAIRS.filter(
        ([a, b]) => (mt.includes(a) && st.includes(b)) || (mt.includes(b) && st.includes(a)),
      ).length;
      const tooAlike = tagSimilarity(mt, st) > 0.7;
      if (tooAlike || harmony === 0) continue;
      const cooler =
        coolers.length > 0 && !isIcy(mt) && !isIcy(st) && ![...mt, ...st].includes('coffee')
          ? coolers[(i + j) % coolers.length]
          : undefined;
      const parts = cooler ? [main, second, cooler] : [main, second];
      const shares = cooler ? [55, 35, 10] : [60, 40];
      if (
        findClashes(
          parts.map((p, n) => ({ name: p.flavor, tags: taste(p), percentage: shares[n] })),
        ).length > 0
      ) {
        continue;
      }
      if (known.has(flavorsOf([main, second]))) continue;
      const key = parts.map((p) => p.id).sort().join('+');
      ideas.push({
        key,
        name: ideaName([main, second], cooler),
        ingredients: parts.map((p, n) => ({
          tobaccoId: p.id,
          brand: p.brand,
          flavor: p.flavor,
          percentage: shares[n],
        })),
        tags: [...new Set([...mt, ...st, ...(cooler ? ['icy'] : [])])].slice(0, 6),
        weight: Math.max(0.1, score(main) + score(second) + Math.min(harmony, 3)),
      });
    }
  }
  return ideas.sort((a, b) => b.weight - a.weight).slice(0, limit);
}
