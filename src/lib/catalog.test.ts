import { describe, expect, it } from 'vitest';
import lines from '../data/tobaccos.json';
import { ageCookie, parseAgeAnswer } from './ageCookie';
import { buildCatalog, guessTags, searchBrands, searchFlavors, searchKey, tagsFor, type CatalogLine } from './catalog';
import { createSampleTobaccos } from './seed';

const catalog = buildCatalog(lines as CatalogLine[], []);

describe('built-in flavor list', () => {
  it('is well formed and has no duplicates within a line', () => {
    const leafTypes = [undefined, 'blonde', 'dark', 'herbal', 'other'];
    const seenLines = new Set<string>();
    for (const entry of lines as CatalogLine[]) {
      const name = `${entry.brand} ${entry.line ?? ''}`;
      expect(seenLines.has(name), name).toBe(false);
      seenLines.add(name);
      expect(leafTypes, name).toContain(entry.leafType);
      expect(entry.flavors.length, name).toBeGreaterThan(0);
      expect(entry.flavors.every((f) => f.trim() === f && f.length > 1 && !f.includes('$')), name).toBe(true);
      expect(new Set(entry.flavors.map(searchKey)).size, name).toBe(entry.flavors.length);
    }
  });

  it('finds brands and flavors while typing', () => {
    expect(searchBrands(catalog, 'dark')[0]).toBe('Darkside');
    expect(searchBrands(catalog, '')).toEqual(catalog.brands);
    expect(searchFlavors(catalog, 'musthave', 'pink')[0]).toMatchObject({ brand: 'MustHave', flavor: 'Pinkman', leafType: 'dark' });
    expect(searchFlavors(catalog, 'Darkside', '').every((f) => f.brand === 'Darkside')).toBe(true);
    expect(searchFlavors(catalog, '', 'darkside supernova')[0]).toMatchObject({ brand: 'Darkside', flavor: 'Supernova' });
    expect(searchFlavors(catalog, '', '')).toEqual([]);
    expect(searchFlavors(catalog, '', 'zzzz')).toEqual([]);
  });

  it('adds the user\'s own entries once', () => {
    const [pinkman] = createSampleTobaccos();
    const own = buildCatalog(lines as CatalogLine[], [
      pinkman,
      { ...pinkman, brand: 'Domácí', flavor: 'Švestka' },
      { ...pinkman, brand: 'Gone', deleted: true },
    ]);
    expect(own.flavors.length).toBe(catalog.flavors.length + 1);
    expect(searchFlavors(own, 'domaci', 'svest')[0]?.flavor).toBe('Švestka');
    expect(own.brands).not.toContain('Gone');
  });

  it('guesses tags only from clear names', () => {
    expect(guessTags('Blueberry Mint')).toEqual(['mint', 'blueberry', 'berry']);
    expect(guessTags('Iced Lemon Tea')).toEqual(['icy', 'lemon', 'citrus', 'tea', 'drink']);
    expect(guessTags('Grapefruit')).toEqual(['grapefruit', 'citrus']);
    expect(guessTags('Ice Cream')).toEqual(['creamy']);
    expect(guessTags('Pinkman')).toEqual([]);
  });

  it('knows the taste of names that give nothing away', () => {
    const tags = (brand: string, flavor: string) => tagsFor(searchFlavors(catalog, brand, flavor)[0]);
    expect(tags('Theo', 'French Diss')).toEqual(expect.arrayContaining(['lavender', 'vanilla', 'lemongrass']));
    expect(tags('MustHave', 'Pinkman')).toEqual(expect.arrayContaining(['grapefruit', 'strawberry']));
    expect(tags('Darkside', 'Bnpapa')).toContain('banana');
  });

  it('only describes flavors that are on the list', () => {
    for (const entry of lines as CatalogLine[]) {
      // Names keep the pack's spelling, tags are always plain English
      expect(entry.flavors.every((f) => !/[\u0400-\u04ff]/.test(f)), entry.brand).toBe(true);
      expect(Object.values(entry.tags ?? {}).flat().every((t) => /^[a-z ]+$/.test(t))).toBe(true);
      for (const [flavor, tags] of Object.entries(entry.tags ?? {})) {
        expect(entry.flavors, `${entry.brand} ${flavor}`).toContain(flavor);
        expect(tags.length).toBeGreaterThan(0);
      }
    }
  });
});

describe('age cookie', () => {
  it('reads back the answer among other cookies', () => {
    expect(parseAgeAnswer(`a=1; ${ageCookie('yes', true).split(';')[0]}; b=2`)).toBe('yes');
    expect(parseAgeAnswer('shisha_is_adult=no')).toBe('no');
    expect(parseAgeAnswer('shisha_is_adult=maybe; not_shisha_is_adult=yes')).toBeNull();
    expect(parseAgeAnswer('')).toBeNull();
  });

  it('keeps "yes" for a year and "no" for the browser session', () => {
    expect(ageCookie('yes', true)).toContain('Max-Age=31536000');
    expect(ageCookie('yes', true)).toContain('Secure');
    expect(ageCookie('no', false)).not.toMatch(/Max-Age|Secure/);
  });
});
