import type { Tobacco } from '../types/shisha';

const START = 1000;
const K = 48;

export const duelScoreOf = (t: Tobacco) => t.duelScore ?? START;

export function duelResult(winner: Tobacco, loser: Tobacco): { winner: number; loser: number } {
  const [w, l] = [duelScoreOf(winner), duelScoreOf(loser)];
  const expected = 1 / (1 + 10 ** ((l - w) / 400));
  const change = Math.round(K * (1 - expected));
  return { winner: w + change, loser: l - change };
}

/** Tobaccos worth comparing: tasted ones. */
export const duelPool = (tobaccos: Tobacco[]) =>
  tobaccos.filter((t) => !t.deleted && !t.wishlist && t.rating > 0);

/** The least compared tobacco against one with a similar score. */
export function nextDuel(
  tobaccos: Tobacco[],
  previous?: [string, string],
  random: () => number = Math.random,
): [Tobacco, Tobacco] | null {
  const pool = duelPool(tobaccos);
  if (pool.length < 2) return null;
  const same = (a: Tobacco, b: Tobacco) =>
    previous !== undefined && previous.includes(a.id) && previous.includes(b.id);
  const first = [...pool]
    .map((t) => ({ t, order: (t.duelCount ?? 0) + random() }))
    .sort((a, b) => a.order - b.order)[0].t;
  const others = pool.filter((t) => t.id !== first.id);
  const fresh = others.filter((t) => !same(first, t));
  const close = (fresh.length > 0 ? fresh : others)
    .map((t) => ({ t, gap: Math.abs(duelScoreOf(t) - duelScoreOf(first)) + random() * 80 }))
    .sort((a, b) => a.gap - b.gap);
  const second = close[0].t;
  return random() < 0.5 ? [first, second] : [second, first];
}

export const duelRanking = (tobaccos: Tobacco[]) =>
  duelPool(tobaccos)
    .filter((t) => (t.duelCount ?? 0) > 0)
    .sort((a, b) => duelScoreOf(b) - duelScoreOf(a));
