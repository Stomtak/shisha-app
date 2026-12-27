import type { LeafType, Tobacco } from '../types/shisha';
import { flavorKey, otherNames } from './aliases';
import { searchKey } from './searchKey';

export { searchKey };

/** One product line in src/data/tobaccos.json */
export interface CatalogLine {
  brand: string;
  line?: string;
  leafType?: LeafType;
  flavors: string[];
  /** Tastes that the flavor's name doesn't give away */
  tags?: Record<string, string[]>;
}

export interface CatalogFlavor {
  brand: string;
  flavor: string;
  line?: string;
  leafType?: LeafType;
  tags: string[];
  /** Names the same flavor is sold under elsewhere */
  otherNames: string[];
}

export interface Catalog {
  brands: string[];
  flavors: CatalogFlavor[];
}

export const EMPTY_CATALOG: Catalog = { brands: [], flavors: [] };

let pending: Promise<CatalogLine[]> | null = null;

/** Loaded separately from the app itself, then kept offline by the service worker. */
export function loadCatalogLines(): Promise<CatalogLine[]> {
  pending ??= import('../data/tobaccos.json')
    .then((m) => m.default as CatalogLine[])
    .catch((err) => {
      pending = null; // let the next form try again
      throw err;
    });
  return pending;
}

/** The built-in list plus everything already in the user's diary. */
export function buildCatalog(lines: CatalogLine[], own: Tobacco[]): Catalog {
  const flavors: CatalogFlavor[] = [];
  const known = new Set<string>();
  // "Bnpapa" may be described where "Bananapapa" isn't, and the other way round
  const tagsByKey = new Map<string, string[]>();
  for (const { brand, tags } of lines) {
    for (const [flavor, known] of Object.entries(tags ?? {})) {
      const key = flavorKey(brand, flavor);
      if (!tagsByKey.has(key)) tagsByKey.set(key, known);
    }
  }
  const brands = new Map<string, string>();
  for (const { brand, line, leafType, flavors: names, tags } of lines) {
    brands.set(searchKey(brand), brand);
    for (const flavor of names) {
      const key = flavorKey(brand, flavor);
      flavors.push({
        brand,
        flavor,
        line,
        leafType,
        tags: tags?.[flavor] ?? tagsByKey.get(key) ?? [],
        otherNames: otherNames(brand, flavor),
      });
      known.add(key);
    }
  }
  for (const t of own) {
    if (t.deleted) continue;
    const brandKey = searchKey(t.brand);
    if (!brands.has(brandKey)) brands.set(brandKey, t.brand);
    const key = flavorKey(t.brand, t.flavor);
    if (known.has(key)) continue;
    known.add(key);
    flavors.push({
      brand: t.brand,
      flavor: t.flavor,
      line: t.line,
      leafType: t.leafType,
      tags: t.tags,
      otherNames: otherNames(t.brand, t.flavor),
    });
  }
  return { brands: [...brands.values()].sort((a, b) => a.localeCompare(b)), flavors };
}

/** 0 is best, null is no match. Every typed word has to start a word or appear in the text. */
export function matchScore(text: string, query: string): number | null {
  const key = searchKey(text);
  if (key === query) return 0;
  if (key.startsWith(query)) return 1;
  const words = query.split(' ');
  if (words.every((w) => ` ${key}`.includes(` ${w}`))) return 2;
  if (words.every((w) => key.includes(w))) return 3;
  return null;
}

function best<T>(
  items: T[],
  textOf: (item: T) => string,
  query: string,
  limit: number,
  alsoKnownAs: (item: T) => string[] = () => [],
): T[] {
  const scored: Array<{ item: T; score: number }> = [];
  for (const item of items) {
    const scores = [textOf(item), ...alsoKnownAs(item)]
      .map((text) => matchScore(text, query))
      .filter((score) => score !== null);
    if (scores.length > 0) scored.push({ item, score: Math.min(...scores) });
  }
  return scored
    .sort((a, b) => a.score - b.score || textOf(a.item).localeCompare(textOf(b.item)))
    .slice(0, limit)
    .map((s) => s.item);
}

export function searchBrands(catalog: Catalog, text: string, limit = 50): string[] {
  const query = searchKey(text);
  return query ? best(catalog.brands, (b) => b, query, limit) : catalog.brands;
}

/**
 * Flavors of the given brand, or of all brands when the brand is empty or unknown.
 * Without a brand, words may also match the brand name ("darkside super").
 */
export function searchFlavors(
  catalog: Catalog,
  brand: string,
  text: string,
  limit = 50,
): CatalogFlavor[] {
  const query = searchKey(text);
  const brandKey = searchKey(brand);
  const ofBrand = brandKey ? catalog.flavors.filter((f) => searchKey(f.brand) === brandKey) : [];
  if (ofBrand.length > 0) {
    return query
      ? best(ofBrand, (f) => f.flavor, query, limit, (f) => f.otherNames)
      : [...ofBrand].sort((a, b) => a.flavor.localeCompare(b.flavor)).slice(0, limit);
  }
  if (!query) return [];
  const byFlavor = best(catalog.flavors, (f) => f.flavor, query, limit, (f) => f.otherNames);
  if (byFlavor.length > 0) return byFlavor;
  return best(catalog.flavors, (f) => `${f.brand} ${f.line ?? ''} ${f.flavor}`, query, limit);
}

/** What a word in a flavor name says about its taste: the ingredient first, then its family. */
const TAG_RULES: Array<[words: RegExp, tags: string[]]> = [
  [/\b(mint|mints|mnt|peppermint|spearmint|minty|\w+mint)\b/, ['mint']],
  [/\b(menthol|eucalyptus|halls|holls)\b/, ['menthol', 'icy']],
  [/\b(ice|iced|icy|frost|frosty|frosted|frozen|freeze|arctic|artic|chill|chilled|chilly|cool|cooling|cold|polar|glacier|eskimo|alaskan)\b(?! cream)/, ['icy']],
  [/\b(lemon(?! ?grass)|lemons|lemonade|limoncello)\b/, ['lemon', 'citrus']],
  [/\b(lime|limes|limeade|mohito|mojito|margarita)\b/, ['lime', 'citrus']],
  [/\b(orange|oranges)\b/, ['orange', 'citrus']],
  [/\b(grapefruit|grapefruits|pomelo)\b/, ['grapefruit', 'citrus']],
  [/\b(mandarin|mandarine|tangerine|tangerines|tangelo|clementine)\b/, ['mandarin', 'citrus']],
  [/\b(citrus|yuzu|calamansi|kalamansi|bergamot|kumquat)\b/, ['citrus']],
  [/\b(strawberry|strawberries)\b/, ['strawberry', 'berry']],
  [/\b(raspberry|raspberries)\b/, ['raspberry', 'berry']],
  [/\b(blueberry|blueberrry|blueberries|bilberry|bilberries)\b/, ['blueberry', 'berry']],
  [/\b(blackberry|blackberries)\b/, ['blackberry', 'berry']],
  [/\b(cranberry|cranberries|lingonberry)\b/, ['cranberry', 'berry']],
  [/\b(currant|currants|blackcurrant|blackcurrants|cassis)\b/, ['currant', 'berry']],
  [/\b(berry|berries|gooseberry|elderberry|boysenberry|barberry|juneberry|acai|\w+berry|\w+berries)\b/, ['berry']],
  [/\b(cherry|cherries|amarena)\b/, ['cherry']],
  [/\b(peach|peaches|peachy|nectarine)\b/, ['peach']],
  [/\b(apricot|apricots)\b/, ['apricot']],
  [/\b(plum|plums|prune|prunes)\b/, ['plum']],
  [/\b(pear|pears)\b/, ['pear']],
  [/\b(apple|apples|cider|strudel)\b/, ['apple']],
  [/\b(grape|grapes)\b/, ['grape']],
  [/\b(watermelon|watermelons)\b/, ['watermelon', 'melon']],
  [/\b(melon|melons|honeydew|cantaloupe)\b/, ['melon']],
  [/\b(pomegranate|pommegranite|grenadine)\b/, ['pomegranate']],
  [/\b(mango|mangos|mangoes)\b/, ['mango', 'tropical']],
  [/\b(pineapple|pineapples|ananas)\b/, ['pineapple', 'tropical']],
  [/\b(coconut|colada|pinacolada|malibu|coco)\b/, ['coconut', 'tropical']],
  [/\b(colada|pinacolada)\b/, ['pineapple']],
  [/\b(banana|bananas)\b/, ['banana', 'tropical']],
  [/\b(kiwi|kiwis)\b/, ['kiwi', 'tropical']],
  [/\b(passion ?fruit|passionfruits|maracuja|marakuja|maraquya|maraguya)\b/, ['passion fruit', 'tropical']],
  [/\b(lychee|lichee|litchi|li ci|lychees)\b/, ['lychee', 'tropical']],
  [/\b(guava|guajava|papaya|marula|mangosteen|jackfruit|guanabana|tamarind|tropical|tropic|tropics|dragon ?fruit)\b/, ['tropical']],
  [/\b(guava|guajava)\b/, ['guava']],
  [/\b(feijoa|feihoa|faihoa)\b/, ['feijoa', 'tropical']],
  [/\b(cactus|cacti)\b/, ['cactus']],
  [/\bfigs?\b/, ['fig']],
  [/\b(chocolate|choco|cocoa|cacao|brownie)\b/, ['chocolate', 'dessert']],
  [/\bvanilla\b/, ['vanilla']],
  [/\b(caramel|toffee|butterscotch)\b/, ['caramel', 'dessert']],
  [/\b(cream|creamy|creme|horchata|orchata|dulce de leche|smoothie|yougurt|custard|yogurt|yoghurt|milk|milkshake|milky|lassi|gelato|sherbet|sorbet)\b/, ['creamy']],
  [/\b(cake|\w+cake|cookie|cookies|biscuit|biscuits|waffle|waffles|muffin|muffins|pie|tiramisu|strudel|donut|donuts|doughnut|pudding|marshmallow|gelato|cinnabon|baklava|macaroon|granola)\b/, ['dessert']],
  [/\b(nut|nuts|hazelnut|hazelnuts|pistachio|almond|almonds|peanut|pecan|walnut|marzipan|sesame)\b/, ['nutty']],
  [/\b(honey|syrup)\b/, ['sweet']],
  [/\b(candy|candies|gummy|gummies|gummi|lollipop|cotton candy|jelly|bonbon|bonbons)\b/, ['candy']],
  [/\b(gum|bubblegum|bubble gum)\b/, ['gum', 'candy']],
  [/\b(cola|coke)\b/, ['cola', 'drink']],
  [/\b(tea|chai|oolong|earl grey|matcha)\b/, ['tea', 'drink']],
  [/\b(coffee|latte|espresso|cappuccino|cappucino|mocha|mochaccino|macchiato)\b/, ['coffee', 'drink']],
  [/\b(soda|lemonade|juice|punch|energy|root beer|kvass)\b/, ['drink']],
  [/\b(mojito|martini|margarita|daiquiri|rum|wine|gin|whiskey|whisky|champagne|bellini|cognac|colada|limoncello|absinthe|beer|cocktail|liqueur|prosecco|mimosa|mai tai|cosmopolitan|tequila|pinacolada|cuba libre|screwdriver|gimlet|singapore sling|clover club|blue curacao|malibu|sex on the beach)\b/, ['cocktail']],
  [/\b(cinnamon|cardamom|clove|cloves|ginger|masala|spice|spiced|spicy|chai|nutmeg|pepper|pumpkin|cardamon)\b/, ['spicy']],
  [/\bcinnamon\b/, ['cinnamon']],
  [/\b(anise|aniseed|fennel|ouzo|licorice|liquorice|double apple|two apple|two apples|absinthe|arak|sambuca)\b/, ['anise']],
  [/\b(pan|paan|pan rasna)\b/, ['paan']],
  [/\blavender\b/, ['lavender']],
  [/\b(rose|jasmine|lavender|violet|flower|flowers|floral|hibiscus|elderflower)\b/, ['floral']],
  [/\b(basil|thyme|rosemary|tarragon|estragon|basilic|melissa|chamomile|sorrel|christmas tree|pinetops|pine|fir|herbs|herbal)\b/, ['herbal']],
  [/\blemon ?grass\b/, ['lemongrass']],
  [/\b(cucumber)\b/, ['cucumber', 'fresh']],
  [/\b(fruit mix|fruit punch|mixed fruit|mixed fruits|fruity|fruits|tutti frutti|tutti fruiti|fruit mix|exotic mix|multifruit)\b/, ['fruity']],
  [/\b(quince)\b/, ['quince']],
  [/\b(woody|oud|sandalwood|cedar)\b/, ['woody']],
  [/\bsour\b/, ['sour']],
  [/\bsweet\b/, ['sweet']],
];

/** Searching the whole list by taste asks for the same few thousand names every time */
const guessed = new Map<string, string[]>();

/** Tags that a name or short description gives away. Names like "Pinkman" give none. */
export function guessTags(text: string): string[] {
  let tags = guessed.get(text);
  if (!tags) {
    const key = searchKey(text);
    tags = [...new Set(TAG_RULES.flatMap(([words, tags]) => (words.test(key) ? tags : [])))];
    if (guessed.size >= 10_000) guessed.clear();
    guessed.set(text, tags);
  }
  return [...tags];
}

/** Known tastes of a listed flavor first, then whatever its names add. */
export function tagsFor(flavor: Pick<CatalogFlavor, 'flavor' | 'tags' | 'otherNames'>): string[] {
  return [
    ...new Set([...flavor.tags, ...[flavor.flavor, ...flavor.otherNames].flatMap(guessTags)]),
  ];
}
