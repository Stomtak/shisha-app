import type { Catalog, CatalogFlavor } from './catalog';
import { searchKey } from './searchKey';

/** One bit per letter, to rule out most words without comparing them letter by letter */
function lettersIn(word: string): number {
  let bits = 0;
  for (let i = 0; i < word.length; i += 1) bits |= 1 << (word.charCodeAt(i) % 31);
  return bits;
}

function bitCount(bits: number): number {
  let count = 0;
  for (let rest = bits; rest !== 0; rest &= rest - 1) count += 1;
  return count;
}

const MIN_CLOSENESS = 0.72;

/** 0..1 similarity that forgives a few misread letters, 0 when it is too low to matter */
function closeness(a: string, b: string, aLetters: number, bLetters: number): number {
  if (a === b) return 1;
  const longest = Math.max(a.length, b.length);
  const allowed = Math.floor(longest * (1 - MIN_CLOSENESS));
  // One wrong letter changes at most two of the bits
  if (Math.abs(a.length - b.length) > Math.min(2, allowed)) return 0;
  if (bitCount(aLetters ^ bLetters) > allowed * 2) return 0;
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    let diagonal = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const above = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, diagonal + (a[i - 1] === b[j - 1] ? 0 : 1));
      diagonal = above;
    }
  }
  return row[b.length] > allowed ? 0 : 1 - row[b.length] / longest;
}

const LOOKS_LIKE: Record<string, string> = { l: 'i', 1: 'i', 0: 'o', 5: 's', 8: 'b' };

/** Search key split into words, with letters and digits that look the same made the same */
const wordsOf = (text: string): string[] =>
  searchKey(text)
    .split(' ')
    .filter(Boolean)
    .map((w) => (/^\d+$/.test(w) ? w : w.replace(/[l1058]/g, (c) => LOOKS_LIKE[c])));

/** Plenty for a pack, and keeps a photo full of small print fast */
const MAX_WORDS = 150;
/** Shorter words are one letter away from too many others: "reach" is not "peach" */
const MIN_FUZZY_LENGTH = 6;

/** Printed on packs of every brand, so on its own it names no flavor */
const GENERIC = new Set(wordsOf('original'));

/** Health warnings fill half of every pack and say nothing about what is inside */
const WARNING_WORDS = wordsOf(
  `koureni zabiji prestante nyni riziko zvysuje zpusobuje snizuje plodnost infarkt impotence oslepnuti
  rakoviny plic pricinou pripadu prestat kourit deti kuraku pravdepodobnost zacnou kourem skodite
  vasim detem rodine pratelum narodni linka odvykani tabak vodni dymky urceny slozeni vyrobeno
  warning product contains nicotine addictive chemical smoking kills premium hookah shisha tobacco
  rauchen todlich wasserpfeifentabak molasses glycerin`,
);
const WARNING_LETTERS = WARNING_WORDS.map(lettersIn);

function isWarning(word: string): boolean {
  return WARNING_WORDS.some(
    (w, i) =>
      w === word ||
      (w.length >= 5 &&
        word.length >= 5 &&
        closeness(w, word, WARNING_LETTERS[i], lettersIn(word)) > 0),
  );
}

interface Name {
  parts: string[];
  compact: string;
}
const nameOf = (text: string): Name => {
  const parts = wordsOf(text);
  return { parts, compact: parts.join('') };
};

function oneLetterOff(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let start = 0;
  while (start < a.length && a[start] === b[start]) start += 1;
  let end = 0;
  while (
    end < Math.min(a.length, b.length) - start &&
    a[a.length - 1 - end] === b[b.length - 1 - end]
  ) {
    end += 1;
  }
  return Math.max(a.length, b.length) - start - end <= 1;
}

class PackWords {
  /** Whole words, and neighbors put together: "super nova" */
  private readonly exact: Set<string>;
  private readonly fuzzy: Array<{ word: string; letters: number }>;
  private readonly cache = new Map<string, number>();
  /** So few words that a coincidence is unlikely */
  private readonly few: boolean;
  private readonly all: string[];

  /** Words in `brandWords` are explained already: "Element" is no misread "Elemint" */
  constructor(all: string[], brandWords = new Set<string>()) {
    this.exact = new Set(all);
    this.all = all;
    this.few = all.length <= 12;
    for (let i = 0; i + 1 < all.length; i += 1) {
      this.exact.add(all[i] + all[i + 1]);
      if (i + 2 < all.length) this.exact.add(all[i] + all[i + 1] + all[i + 2]);
    }
    // Neighbors together, for names whose words were split or joined
    const pairs = this.few ? all.slice(1).map((w, i) => all[i] + w) : [];
    this.fuzzy = [...new Set([...all, ...pairs])]
      .filter((w) => w.length >= MIN_FUZZY_LENGTH - 1 && !brandWords.has(w))
      .slice(0, MAX_WORDS)
      .map((word) => ({ word, letters: lettersIn(word) }));
  }

  private find(part: string): number {
    if (this.exact.has(part)) return 1;
    if (part.length < MIN_FUZZY_LENGTH) return 0;
    let best = this.cache.get(part);
    if (best === undefined) {
      best = 0;
      const partLetters = lettersIn(part);
      for (const { word, letters } of this.fuzzy) {
        // Read without the space: "darksidebananapapa"
        if (word.length > part.length && word.includes(part)) best = 1;
        else best = Math.max(best, closeness(part, word, partLetters, letters));
        if (best === 1) break;
      }
      this.cache.set(part, best);
    }
    return best;
  }

  /** 0..1, how well a name can be found among the words */
  presence({ parts, compact }: Name): number {
    if (!compact) return 0;
    if (compact.length >= 4 && this.find(compact) === 1) return 1;
    if (parts.length === 1) return this.find(compact);
    let sum = 0;
    let sure = 0;
    for (const part of parts) {
      const found = this.find(part);
      sum += found * part.length;
      if (found === 1 && part.length >= 3) sure += 1;
    }
    // Next to a word that was read well, a short one may have one letter wrong: "mad peer"
    if (sure > 0 && this.few) {
      for (const part of parts) {
        if (part.length >= 4 && part.length < MIN_FUZZY_LENGTH && this.find(part) === 0) {
          if (this.all.some((w) => oneLetterOff(part, w))) sum += 0.75 * part.length;
        }
      }
    }
    // All of it together: "blue bubles" for "Blue Buble"
    return Math.max(sum / compact.length, compact.length >= 8 ? this.find(compact) * 0.95 : 0);
  }

  /** The words that a name was recognised by */
  behind({ parts }: Name): string[] {
    return this.fuzzy
      .map(({ word }) => word)
      .concat([...this.exact])
      .filter((word) =>
        parts.some((p) =>
          p.length < MIN_FUZZY_LENGTH
            ? p === word
            : closeness(p, word, lettersIn(p), lettersIn(word)) > 0,
        ),
      );
  }
}

interface Prepared {
  flavor: CatalogFlavor;
  brandKey: string;
  names: Name[];
  line: Name;
}
interface PreparedCatalog {
  brands: Array<{ key: string; name: Name }>;
  flavors: Prepared[];
}

const prepared = new WeakMap<Catalog, PreparedCatalog>();

function prepare(catalog: Catalog): PreparedCatalog {
  let ready = prepared.get(catalog);
  if (!ready) {
    ready = {
      brands: catalog.brands.map((b) => ({ key: searchKey(b), name: nameOf(b) })),
      flavors: catalog.flavors.map((flavor) => ({
        flavor,
        brandKey: searchKey(flavor.brand),
        names: [flavor.flavor, ...flavor.otherNames].map(nameOf),
        line: nameOf(flavor.line ?? ''),
      })),
    };
    prepared.set(catalog, ready);
  }
  return ready;
}

/** Best guesses for the text read from a photo of a pack. */
export function matchPackText(text: string, catalog: Catalog, limit = 6): CatalogFlavor[] {
  const words = wordsOf(text.replace(/(?<=\p{L})[|!](?=\p{L})/gu, 'i'))
    .filter((w) => w.length > 1 && !isWarning(w))
    .slice(0, MAX_WORDS * 2);
  if (words.length === 0) return [];
  const { brands, flavors } = prepare(catalog);

  const everything = new PackWords(words);
  const brandScore = new Map<string, number>();
  const brandWords = new Set<string>();
  for (const { key, name } of brands) {
    const score = everything.presence(name);
    if (score < 0.8) continue;
    brandScore.set(key, score);
    for (const word of everything.behind(name)) brandWords.add(word);
  }

  const search = (list: Prepared[], within: PackWords, isMatch: (name: number, length: number) => boolean) =>
    list
      .map(({ flavor, brandKey, names, line }) => {
        const brand = brandScore.get(brandKey) ?? 0;
        const name = Math.max(
          ...names.map((n) => within.presence(n)),
          // Named like its brand, so found together with it
          searchKey(flavor.flavor) === brandKey ? brand : 0,
        );
        const { length } = names[0].compact;
        const detail = Math.min(length, 16) / 100 + within.presence(line) / 10;
        const score = name + brand * 0.8 + detail;
        return { flavor, matches: isMatch(name, length), score };
      })
      .filter((r) => r.matches)
      .sort((a, b) => b.score - a.score)
      .slice(0, limit)
      .map((r) => r.flavor);

  if (brandScore.size > 0) {
    const found = search(
      flavors.filter((f) => brandScore.has(f.brandKey)),
      new PackWords(words, brandWords),
      (name) => name >= 0.72,
    );
    if (found.length > 0) return found;
    // Only part of the name was readable: offer what has it, for the user to decide
    const partly = words.length <= 12
      ? search(
          flavors.filter((f) => brandScore.has(f.brandKey)),
          // Without the brand, or "Darkside" alone would offer "Darkside Cola"
          new PackWords(words.filter((w) => !brandWords.has(w)), brandWords),
          (name, length) => name >= 0.5 && length >= 6,
        )
      : [];
    if (partly.length > 0) return partly;
  }
  // Without a brand, a short name in a long text is most likely part of a warning
  const rest = words.filter((w) => !brandWords.has(w) && !GENERIC.has(w));
  return search(flavors, new PackWords(rest), (name, length) =>
    rest.length <= 4 ? name >= 0.9 : name >= 0.85 && length >= 7,
  );
}
