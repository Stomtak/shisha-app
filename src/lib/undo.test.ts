import { describe, expect, it, vi } from 'vitest';
import { matchesWords, searchWords } from './textMatch';
import { onceOnly } from './undo';

describe('double clicks and search', () => {
  it('ignores the second half of a double click only', () => {
    const run = vi.fn();
    onceOnly(run, 10_000);
    onceOnly(run, 10_200);
    onceOnly(run, 10_900);
    expect(run).toHaveBeenCalledTimes(2);
  });

  it('finds words in different fields', () => {
    const texts = ['Darkside', 'Supernova', undefined, 'icy'];
    expect(matchesWords(searchWords('darkside supernova'), texts)).toBe(true);
    expect(matchesWords(searchWords('Darkside pinkman'), texts)).toBe(false);
    expect(matchesWords(searchWords('  '), texts)).toBe(true);
  });
});
