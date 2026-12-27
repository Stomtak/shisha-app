import { describe, expect, it } from 'vitest';
import lines from '../data/tobaccos.json';
import { buildCatalog, type CatalogLine } from './catalog';
import { matchPackText } from './packText';

const catalog = buildCatalog(lines as CatalogLine[], []);
const read = (text: string) => matchPackText(text, catalog).map((f) => `${f.brand} ${f.flavor}`);

const WARNINGS = [
  'WARNING: This product contains nicotine which is a highly addictive substance. Keep out of reach of children. Best before 12 2027 Lot 44121 Made in Germany',
  'Kouření vážně škodí vám i lidem ve vašem okolí. Tabák do vodní dýmky 50 g složení tabák glycerin aroma melasa vyrobeno v EU',
  'Rauchen ist tödlich. Wasserpfeifentabak 200 g Inhalt Glycerin Feuchthaltemittel Aromen mindestens haltbar bis',
  'Smoking kills quit now store in a cool dry place water pipe tobacco molasses glycerin flavour net weight 50g',
  'Smoking causes cancer. Fresh taste. Premium quality tobacco. Special edition. Classic',
  'the original since 1999 only for adults, the others are not',
];

describe('matchPackText', () => {
  it.each([
    ['DARKS1DE Bananapaa 200g NICOTINE 0,05%', 'Darkside Bananapapa'],
    ['MUSTHAVE P1NKMAN 125 g', 'MustHave Pinkman'],
    ['DARK SIDE SUPER NOVA', 'Darkside Supernova'],
    ['darksidesupernova', 'Darkside Supernova'],
    ['ADALYA LOVE 66 50g', 'Adalya Love 66'],
    ['Adalya Lady Ki|ler', 'Adalya Lady Killer'],
    ['al fakher two app1es 250g', 'Al Fakher Two Apples'],
    ['Tangiers Noir Cane M1nt 250g', 'Tangiers Cane Mint'],
    ["STARBUZZ BOLD PIRATE'S CAVE", 'Starbuzz Pirates Cave'],
    ['Bananapapa', 'Darkside Bananapapa'],
  ])('finds the flavor in "%s"', (text, expected) => {
    expect(read(text)[0]).toBe(expected);
    // Small print must not push it away
    for (const warning of WARNINGS) expect(read(`${text} ${warning}`), warning).toContain(expected);
  });

  // What the text reader really got from photos of packs
  it.each([
    ['riziko\ntheo\nFRENCH\nDISS\nsaren-zabij.c2\n00 35 0 00', 'Theo French Diss'],
    ['PEER\nMAD\nMUSTH\nKouení\nzabiji\nprestañte\nnyni\nMUSTH', 'MustHave Mad Pear'],
    ['Kouení\ninfarkt\nzpusobuje\nJak pestat kouit: www.koureni-zabiji.cz\nADAWA\nPremium Hookah Tobacco\nBLUE BUBLES', 'Adalya Blue Buble'],
    ['Kouení\nzpsobuje\ninfarkt\nJak pestat kouit: www.koureni-zabiji.cz\nADAYA\nPremium Hookah Tobacco\nJOKER', 'Adalya Joker 777'],
  ])('finds the flavor in a real reading (%#)', (text, expected) => {
    expect(read(text)[0]).toBe(expected);
  });

  it('puts the line on the pack first', () => {
    expect(matchPackText('Tangiers Noir Cane Mint', catalog)[0].line).toBe('Noir');
  });

  it('finds nothing in noise, warnings or empty text', () => {
    for (const text of ['', '   ', '###', '5 g', 'lIl |l ii1 oO0 rn vv ~~ e a t 5 g wz qx', ...WARNINGS]) {
      expect(read(text), text).toEqual([]);
    }
  });

  it('finds nothing with only a brand, also next to a warning', () => {
    const wrong: string[] = [];
    for (const brand of catalog.brands) {
      for (const text of [brand, `${brand} ${WARNINGS[0]}`, `${brand} ${WARNINGS[1]}`]) {
        const found = read(text);
        if (found.length > 0) wrong.push(`${text.slice(0, 40)} -> ${found}`);
      }
    }
    expect(wrong).toEqual([]);
  }, 30_000);

  it('can look for just the brand, also a misread one', () => {
    const { brands } = catalog;
    const flavors = brands.map((brand) => ({ brand, flavor: brand, tags: [], otherNames: [] }));
    const brandIn = (text: string) => matchPackText(text, { brands, flavors }, 1)[0]?.brand;
    expect(brandIn(`DARKSIDE ${WARNINGS[0]}`)).toBe('Darkside');
    expect(brandIn(`DARKSlBE ${WARNINGS[1]}`)).toBe('Darkside');
    for (const warning of WARNINGS) expect(brandIn(warning), warning).toBeUndefined();
  });

  it('is fast with a lot of misread small print', () => {
    const text = Array.from({ length: 2000 }, (_, i) => `word${((i * 7919) % 100003).toString(36)}x`).join(' ');
    let fastest = Infinity;
    for (let n = 0; n < 3; n += 1) {
      const start = performance.now();
      matchPackText(text, catalog);
      fastest = Math.min(fastest, performance.now() - start);
    }
    expect(fastest).toBeLessThan(400);
  });
});
