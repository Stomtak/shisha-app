import { describe, expect, it } from 'vitest';
import lines from '../data/tobaccos.json';
import type { ShishaData, Tobacco } from '../types/shisha';
import { buildCatalog, type CatalogLine } from './catalog';
import { createInitialData } from './seed';
import { itemsOfPick, newPick, pickOfNew } from './sessions';
import { nameOfPick, smokeOptions } from './smokeSearch';

const data: ShishaData = createInitialData(true);
data.tobaccos.push({ ...data.tobaccos[0], id: 'wish', brand: 'Darkside', flavor: 'Wild Forest', line: undefined, inStash: false, grams: 0, rating: 0, wishlist: true } as Tobacco);
const catalog = buildCatalog(lines as CatalogLine[], data.tobaccos);
const find = (text: string, mixes = true) => smokeOptions(text, data, catalog, mixes);

describe('what to smoke', () => {
  it('starts with the stash, best first, then the rest of the diary, and nothing else', () => {
    const all = find('');
    expect(all[0].note).toMatch(/In stash|ready/);
    const out = all.findIndex((o) => /Out of stock|Want/.test(o.note));
    expect(all.slice(out).some((o) => /In stash|ready/.test(o.note))).toBe(false);
    expect(all.some((o) => o.value.startsWith('new:'))).toBe(false);
  });

  it('finds own ones before known ones, by brand, flavor or both', () => {
    for (const text of ['pink', 'musthave pi', 'pinkman must', 'PINKMAN'])
      expect(find(text)[0]).toMatchObject({ name: 'MustHave Pinkman', note: 'In stash' });
    const dark = find('darkside');
    const firstNew = dark.findIndex((o) => o.value.startsWith('new:'));
    expect(firstNew).toBeGreaterThan(0);
    expect(dark.slice(firstNew).every((o) => o.value.startsWith('new:'))).toBe(true);
  });

  it('goes on to known tobaccos, once each and never one from the diary', () => {
    const french = find('theo french');
    expect(french[0]).toMatchObject({ name: 'Theo French Diss' });
    expect(french[0].note).toContain('Not in your diary');
    const names = find('mint').filter((o) => o.value.startsWith('new:')).map((o) => o.name.toLowerCase());
    expect(new Set(names).size).toBe(names.length);
    expect(find('pinkman').filter((o) => o.name === 'MustHave Pinkman')).toHaveLength(1);
  });

  it('leaves out mixes when they are off', () => {
    expect(find('icy pink').some((o) => o.value.startsWith('mix:'))).toBe(true);
    expect(find('icy pink', false).some((o) => o.value.startsWith('mix:'))).toBe(false);
  });

  it('takes anything else as typed', () => {
    const [only] = find(' Grandpa: "secret" ');
    expect(only.name).toBe('Use “Grandpa: "secret"”');
    expect(newPick(only.value)).toEqual({ brand: '', flavor: 'Grandpa: "secret"', line: undefined });
    expect(itemsOfPick(only.value, data, 18)).toEqual([{ brand: '', flavor: 'Grandpa: "secret"', grams: 18 }]);
    expect(nameOfPick(only.value, data)).toBe('Grandpa: "secret"');
  });

  it('survives a broken pick', () => {
    for (const bad of ['new:', 'new:{', 'new:[1,2]', 'new:["a",""]', 'tobacco:gone', ''])
      expect([itemsOfPick(bad, data, 18), nameOfPick(bad, data)]).toEqual([[], '']);
    expect(newPick(pickOfNew({ brand: 'A', flavor: 'B', line: 'C' }))).toEqual({ brand: 'A', flavor: 'B', line: 'C' });
  });
});
