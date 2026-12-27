import type { Mix, ShishaData, Tobacco } from '../types/shisha';
import { flavorKey, otherNames } from './aliases';
import { matchScore, searchKey, type Catalog } from './catalog';
import { newPick, pickOfNew } from './sessions';
import { checkMixAvailability, isTobaccoInStash } from './stash';

export interface SmokeOption {
  /** 'mix:<id>', 'tobacco:<id>' or 'new:...' for one that isn't in the diary */
  value: string;
  name: string;
  note: string;
}

type Diary = Pick<ShishaData, 'mixes' | 'tobaccos' | 'settings'>;

const LIMIT = 40;
const nameOf = (t: Pick<Tobacco, 'brand' | 'flavor'>) => `${t.brand} ${t.flavor}`.trim();

/** Lower is better, null doesn't match. The flavor alone, with its brand, or under another name. */
function score(query: string, t: { brand: string; flavor: string; line?: string }, others: string[]) {
  const texts = [t.flavor, nameOf(t), `${t.brand} ${t.line ?? ''} ${t.flavor}`, ...others, ...others.map((o) => `${t.brand} ${o}`)];
  const scores = texts.map((text) => matchScore(text, query)).filter((s) => s !== null);
  return scores.length > 0 ? Math.min(...scores) : null;
}

/** What is typed is looked up in the stash, then in the rest of the diary, then in all known tobaccos. */
export function smokeOptions(text: string, data: Diary, catalog: Catalog, withMixes: boolean): SmokeOption[] {
  const { mixes, tobaccos, settings } = data;
  const mode = settings.stashMode;
  const query = searchKey(text);

  const found: Array<SmokeOption & { group: number; score: number; rating: number }> = [];
  const mixesOf = (list: Mix[]) => {
    for (const m of list) {
      const hit = query ? matchScore(m.name, query) : 0;
      if (m.deleted || hit === null) continue;
      const ready = checkMixAvailability(m, tobaccos, mode).makeable;
      found.push({
        value: `mix:${m.id}`,
        name: m.name,
        note: ready ? 'Mix, ready to make' : 'Mix, something is missing',
        group: ready ? 0 : 1,
        score: hit,
        rating: m.rating,
      });
    }
  };
  if (withMixes) mixesOf(mixes);

  const own = new Set<string>();
  for (const t of tobaccos) {
    if (t.deleted) continue;
    own.add(flavorKey(t.brand, t.flavor));
    const hit = query ? score(query, t, otherNames(t.brand, t.flavor)) : 0;
    if (hit === null) continue;
    const inStash = !t.wishlist && isTobaccoInStash(t, mode);
    found.push({
      value: `tobacco:${t.id}`,
      name: nameOf(t),
      note: inStash ? (mode === 'grams' ? `In stash, ${t.grams}g` : 'In stash') : t.wishlist ? 'Want to try' : 'Out of stock',
      group: inStash ? 0 : 1,
      score: hit,
      rating: t.rating,
    });
  }

  const options: SmokeOption[] = found
    .sort((a, b) => a.group - b.group || a.score - b.score || b.rating - a.rating || a.name.localeCompare(b.name))
    .map(({ value, name, note }) => ({ value, name, note }));
  if (!query) return options;

  const known = new Map<string, SmokeOption & { score: number }>();
  for (const f of catalog.flavors) {
    const key = flavorKey(f.brand, f.flavor);
    if (own.has(key) || known.has(key)) continue;
    const hit = score(query, f, f.otherNames);
    if (hit === null) continue;
    known.set(key, {
      value: pickOfNew(f),
      name: nameOf(f),
      note: ['Not in your diary', f.line].filter(Boolean).join(' · '),
      score: hit,
    });
  }
  options.push(
    ...[...known.values()]
      .sort((a, b) => a.score - b.score || a.name.localeCompare(b.name))
      .slice(0, LIMIT)
      .map(({ value, name, note }) => ({ value, name, note })),
  );

  const typed = text.trim();
  if (!options.some((o) => searchKey(o.name) === query)) {
    options.push({ value: pickOfNew({ brand: '', flavor: typed }), name: `Use “${typed}”`, note: 'As you typed it' });
  }
  return options;
}

/** The name of what is picked, or nothing when it no longer exists. */
export function nameOfPick(pick: string, { mixes, tobaccos }: Pick<ShishaData, 'mixes' | 'tobaccos'>): string {
  const mix = mixes.find((m) => `mix:${m.id}` === pick && !m.deleted);
  if (mix) return mix.name;
  const tobacco = tobaccos.find((t) => `tobacco:${t.id}` === pick && !t.deleted) ?? newPick(pick);
  return tobacco ? nameOf(tobacco) : '';
}
