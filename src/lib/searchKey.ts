/** Lowercase without accents or punctuation, so "mg assi" finds "MG Assi" and "jagr" finds "Jägr". */
export function searchKey(text: string): string {
  return text
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}
