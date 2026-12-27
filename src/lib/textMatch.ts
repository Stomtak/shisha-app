import { searchKey } from './searchKey';

export const searchWords = (text: string) => searchKey(text).split(' ').filter(Boolean);

/** Every typed word appears somewhere, so "darkside supernova" finds brand plus flavor. */
export function matchesWords(words: string[], texts: Array<string | undefined>): boolean {
  if (words.length === 0) return true;
  const text = searchKey(texts.filter(Boolean).join(' '));
  return words.every((w) => text.includes(w));
}
