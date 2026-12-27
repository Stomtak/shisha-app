import { describe, expect, it } from 'vitest';
import lines from '../data/tobaccos.json';
import type { Mix, Tobacco } from '../types/shisha';
import { flavorKey } from './aliases';
import { buildCatalog, tagsFor, type CatalogFlavor, type CatalogLine } from './catalog';
import {
  bowlCost, findClashes, findSubstitutes, mixStrength, normalizeShares, rebalance, suggestMixes, tasteOf,
} from './mixing';
import { createInitialData } from './seed';

const catalog = buildCatalog(lines as CatalogLine[], []);

let count = 0;
const tobacco = (flavor: string, extra: Partial<Tobacco> = {}): Tobacco => ({
  id: `t${(count += 1)}`, brand: 'Brand', flavor, rating: 0, tags: [], notes: '', inStash: true, grams: 50,
  createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z', ...extra,
});
const mixOf = (...parts: Tobacco[]): Mix => ({
  id: `m${(count += 1)}`, name: 'Mix', rating: 0, tags: [], notes: '', createdAt: '', updatedAt: '',
  ingredients: parts.map((p) => ({ tobaccoId: p.id, brand: p.brand, flavor: p.flavor, percentage: 100 / parts.length })),
});
const diary = (tobaccos: Tobacco[], mixes: Mix[] = []) => ({ ...createInitialData(false), tobaccos, mixes });

/** Repeatable random numbers */
const seeded = (seed: number) => () => {
  seed = (seed * 1103515245 + 12345) % 2147483648;
  return seed / 2147483648;
};
const isWhole100 = (shares: number[], length: number) =>
  shares.length === length &&
  shares.every((s) => Number.isInteger(s) && s >= 1) &&
  shares.reduce((a, b) => a + b, 0) === 100;

describe('shares', () => {
  it('always are whole numbers from 1 that add up to 100', () => {
    const random = seeded(42);
    const odd = [0, -5, 0.001, 1, 33.3, 99.99, 100, 1e9, 1e308, Number.MAX_VALUE, Infinity, NaN];
    const wrong: string[] = [];
    const value = () => (random() < 0.3 ? odd[Math.floor(random() * odd.length)] : random() * 100);
    for (let n = 0; n < 20000; n += 1) {
      const shares = Array.from({ length: 1 + Math.floor(random() * 10) }, value);
      if (!isWhole100(normalizeShares(shares), shares.length)) wrong.push(`normalize ${shares}`);
      const index = Math.floor(random() * shares.length);
      const target = random() < 0.2 ? -Infinity : value();
      const next = rebalance(shares, index, target);
      const kept =
        shares.length === 1 || !Number.isFinite(target) ||
        next[index] === Math.min(101 - shares.length, Math.max(1, Math.round(target)));
      if (!isWhole100(next, shares.length) || !kept) {
        wrong.push(`rebalance ${shares} [${index}] = ${target} -> ${next}`);
      }
    }
    // Collected first: 40000 separate checks take longer than the shares themselves
    expect(wrong).toEqual([]);
  });

  it('keep proportions and leave good shares alone', () => {
    expect(normalizeShares([])).toEqual([]);
    expect(normalizeShares([60, 30, 10])).toEqual([60, 30, 10]);
    expect(normalizeShares([1, 1, 1]).sort()).toEqual([33, 33, 34]);
    expect(normalizeShares([0, 0])).toEqual([50, 50]);
    expect(rebalance([50, 30, 20], 0, 50)).toEqual([50, 30, 20]);
    expect(rebalance([20, 60, 20], 0, 60)).toEqual([60, 30, 10]);
    expect(rebalance([60, 40], 0, 100)).toEqual([99, 1]);
    expect(rebalance([60, 40], 0, NaN)).toEqual([60, 40]);
    expect(rebalance([7], 0, 3)).toEqual([100]);
  });
});

describe('findClashes', () => {
  const part = (f: { flavor: string; tags: string[] }, percentage: number) =>
    ({ name: f.flavor, tags: f.tags, percentage });
  const listed = (pattern: RegExp) =>
    catalog.flavors.filter((f) => pattern.test(f.flavor)).map((f: CatalogFlavor) => ({ flavor: f.flavor, tags: tagsFor(f) }));

  it('stays quiet about classics, whichever brands they are from', () => {
    const mint = /^((ice|cane|white|wild|sweet|fresh) )?mint$|^(spear|pepper)mint$/i;
    const classics: Array<[RegExp, RegExp]> = [
      [/^lemon$/i, mint],
      [/^(blueberry|strawberry|raspberry|wild ?berry)$/i, /^(vanilla|ice ?cream|vanilla cream|cheesecake)$/i],
      [/^cola$/i, /^(lime|lemon)$/i],
      [/^chocolate$/i, mint],
      [/^grape$/i, mint],
      [/^(peach|watermelon)$/i, mint],
    ];
    for (const [a, b] of classics) {
      const [first, second] = [listed(a), listed(b)];
      expect(first.length * second.length, `${a} ${b}`).toBeGreaterThan(0);
      for (const x of first) for (const y of second) {
        expect(findClashes([part(x, 60), part(y, 40)]), `${x.tags} / ${y.tags}`).toEqual([]);
      }
    }
    for (const apple of listed(/^(double|two) apples?$/i)) expect(findClashes([part(apple, 100)])).toEqual([]);
  });

  it('warns about odd pairs once, in either order, but not about traces', () => {
    const anise = { flavor: 'Double Apple', tags: ['apple', 'anise'] };
    const cream = { flavor: 'Ice Cream', tags: ['creamy', 'berry'] };
    expect(findClashes([part(anise, 50), part(cream, 50)])).toHaveLength(1);
    expect(findClashes([part(cream, 50), part(anise, 50)])).toHaveLength(1);
    expect(findClashes([part(cream, 96), part(anise, 4)])).toEqual([]);
    expect(findClashes([])).toEqual([]);
  });

  it('warns about too much pure cooling, not about a cooler on its own', () => {
    const ice = { flavor: 'Supernova', tags: ['icy', 'cooling', 'mixer'] };
    const peach = { flavor: 'Peach', tags: ['peach'] };
    expect(findClashes([part(peach, 60), part(ice, 40)])[0]).toMatch(/^40% of pure cooling/);
    expect(findClashes([part(peach, 85), part(ice, 15)])).toEqual([]);
    expect(findClashes([part(ice, 100)])).toEqual([]);
  });
});

describe('findSubstitutes', () => {
  const berry = { tags: ['berry', 'blueberry'] };

  it('never offers what is in the mix, out of stock, deleted, or one tobacco twice', () => {
    const [a, b] = [tobacco('A', { ...berry, inStash: false }), tobacco('B', { ...berry, inStash: false })];
    const inMix = tobacco('C', berry);
    const spare = tobacco('D', berry);
    const empty = tobacco('E', { ...berry, inStash: false, rating: 10 });
    const gone = tobacco('F', { ...berry, deleted: true, rating: 10 });
    const mix = mixOf(a, b, inMix);
    const found = findSubstitutes(mix.ingredients.slice(0, 2), mix, diary([gone, empty, a, b, inMix, spare]));
    expect(found.map((f) => f.tobacco.flavor)).toEqual(['D']);
  });

  it('does not offer an ingredient of the mix under its other name', () => {
    const missing = tobacco('Plain Banana', { tags: ['banana', 'tropical'], inStash: false });
    const inMix = tobacco('Bnpapa', { brand: 'Darkside', tags: ['banana', 'tropical'] });
    const twin = tobacco('Bananapapa', { brand: 'Darkside', tags: ['banana', 'tropical'] });
    const mix = mixOf(missing, inMix);
    expect(findSubstitutes([mix.ingredients[0]], mix, diary([missing, inMix, twin]))).toEqual([]);
  });

  it('offers the same flavor from another pack first, even without tags', () => {
    const empty = tobacco('Bnpapa', { brand: 'Darkside', inStash: false });
    const twin = tobacco('Bananapapa', { brand: 'Darkside', tags: ['mine'] });
    const other = tobacco('Banana', { tags: ['banana', 'tropical'], rating: 10 });
    const mix = mixOf(empty);
    expect(findSubstitutes(mix.ingredients, mix, diary([other, empty, twin]))[0].tobacco).toBe(twin);
  });

  it('offers nothing when nothing is close', () => {
    const missing = tobacco('Blueberry', { inStash: false });
    const mix = mixOf(missing);
    expect(findSubstitutes(mix.ingredients, mix, diary([missing, tobacco('Cola')]))).toEqual([]);
    expect(findSubstitutes([], mix, diary([]))).toEqual([]);
  });
});

describe('suggestMixes', () => {
  const lemon = tobacco('Lemon');
  const mint = tobacco('Mint');

  it('handles an empty or tiny stash', () => {
    expect(suggestMixes(diary([]))).toEqual([]);
    expect(suggestMixes(diary([lemon]))).toEqual([]);
    const [idea, ...rest] = suggestMixes(diary([lemon, mint]));
    expect(rest).toEqual([]);
    expect(idea.ingredients.map((i) => i.flavor).sort()).toEqual(['Lemon', 'Mint']);
    expect(suggestMixes(diary([lemon, { ...mint, inStash: false }]))).toEqual([]);
    expect(suggestMixes(diary([lemon, { ...mint, buyAgain: false }]))).toEqual([]);
  });

  it('leaves out mixes that are saved already, also with a cooler or other pack names', () => {
    const ice = tobacco('Menthol');
    const [banana, bnpapa] = ['Bananapapa', 'Bnpapa'].map((f) => tobacco(f, { brand: 'Darkside' }));
    expect(suggestMixes(diary([lemon, mint], [mixOf(mint, lemon)]))).toEqual([]);
    expect(suggestMixes(diary([lemon, mint, ice], [mixOf(mint, lemon)]))).toEqual([]);
    expect(suggestMixes(diary([lemon, mint, ice], [mixOf(mint, lemon, ice)]))).toEqual([]);
    expect(suggestMixes(diary([lemon, mint], [{ ...mixOf(mint, lemon), deleted: true }]))).toHaveLength(1);
    const named = mixOf(bnpapa, mint);
    named.ingredients.forEach((i) => delete i.tobaccoId);
    expect(suggestMixes(diary([banana, mint], [named]))).toEqual([]);
  });

  it('never mixes a flavor with itself under another name', () => {
    const twins = [
      tobacco('Bananapapa', { brand: 'Darkside', tags: ['banana'] }),
      tobacco('Bnpapa', { brand: 'Darkside', tags: ['creamy'] }),
    ];
    expect(suggestMixes(diary(twins))).toEqual([]);
  });

  it('prefers unrated tobaccos over disliked ones', () => {
    const disliked = Array.from({ length: 60 }, (_, i) => tobacco(`Lemon ${i}`, { rating: 1 }));
    const ideas = suggestMixes(diary([...disliked, tobacco('Orange'), tobacco('Spearmint')]));
    expect(ideas[0].ingredients.map((i) => i.flavor).sort()).toEqual(['Orange', 'Spearmint']);
  });

  it('is right and fast with 300 tobaccos and 100 mixes', () => {
    for (const tagged of [true, false]) {
      const tobaccos = catalog.flavors.filter((_, i) => i % 11 === 0).slice(0, 300).map((f, i) =>
        tobacco(f.flavor, { brand: f.brand, line: f.line, rating: i % 11, inStash: i % 7 !== 0, tags: tagged ? tagsFor(f) : [] }));
      const mixes = Array.from({ length: 100 }, (_, i) => mixOf(...tobaccos.slice(i, i + 3)));
      const data = diary(tobaccos, mixes);
      let ideas = suggestMixes(data);
      let fastest = Infinity;
      for (let n = 0; n < 5; n += 1) {
        const start = performance.now();
        ideas = suggestMixes(data);
        fastest = Math.min(fastest, performance.now() - start);
      }
      expect(fastest).toBeLessThan(50);
      expect(ideas).toHaveLength(40);
      expect(new Set(ideas.map((i) => i.key)).size).toBe(40);
      for (const idea of ideas) {
        const used = idea.ingredients.map((i) => tobaccos.find((t) => t.id === i.tobaccoId)!);
        expect(used.every((t) => t.inStash)).toBe(true);
        expect(new Set(used.map((t) => flavorKey(t.brand, t.flavor))).size).toBe(used.length);
        expect(idea.ingredients.reduce((sum, i) => sum + i.percentage, 0)).toBe(100);
        expect(findClashes(used.map((t, n) => (
          { name: t.flavor, tags: tasteOf(t), percentage: idea.ingredients[n].percentage })))).toEqual([]);
      }
    }
  });
});

describe('strength and cost', () => {
  it('ignores what is unknown instead of guessing', () => {
    const strong = tobacco('Strong', { strength: 5, packPrice: 200, packGrams: 100 });
    const plain = tobacco('Plain');
    const { ingredients } = mixOf(strong, plain);
    expect(mixStrength(ingredients, [strong, plain])).toBe(5);
    expect(mixStrength(ingredients, [])).toBeNull();
    expect(bowlCost(ingredients, [10, 10], [strong, plain])).toEqual({ total: 20, unknown: ['Plain'] });
  });
});
