import type { Mix, SessionItem, ShishaData, SmokeSession, Tobacco } from '../types/shisha';
import { splitBowl } from './insights';
import { findMatchingTobacco } from './stash';

const DAY_MS = 24 * 60 * 60 * 1000;

export type SessionInput = Omit<SmokeSession, 'id' | 'createdAt' | 'updatedAt'> & { id?: string };

export const sessionGrams = (s: Pick<SmokeSession, 'items'>) =>
  s.items.reduce((sum, i) => sum + i.grams, 0);

export function itemsOfMix(mix: Mix, tobaccos: Tobacco[], bowlGrams: number): SessionItem[] {
  const grams = splitBowl(
    mix.ingredients.map((i) => i.percentage),
    bowlGrams,
  );
  return mix.ingredients.map((ing, i) => ({
    tobaccoId: findMatchingTobacco(ing, tobaccos)?.id,
    brand: ing.brand,
    flavor: ing.flavor,
    grams: grams[i],
    share: ing.percentage,
  }));
}

type NewTobacco = Pick<Tobacco, 'brand' | 'flavor' | 'line'>;

/** Stands for a tobacco that isn't in the diary, where otherwise its id would be. */
export const pickOfNew = ({ brand, flavor, line }: NewTobacco) =>
  `new:${JSON.stringify([brand, flavor, line ?? ''])}`;

export function newPick(pick: string): NewTobacco | undefined {
  if (!pick.startsWith('new:')) return undefined;
  try {
    const [brand, flavor, line] = JSON.parse(pick.slice(4)) as unknown[];
    if (typeof brand !== 'string' || typeof flavor !== 'string' || !flavor.trim()) return undefined;
    return { brand, flavor, line: typeof line === 'string' && line ? line : undefined };
  } catch {
    return undefined;
  }
}

/** For 'mix:<id>', 'tobacco:<id>' or 'new:...'. Nothing for anything else. */
export function itemsOfPick(
  pick: string,
  data: Pick<ShishaData, 'mixes' | 'tobaccos'>,
  bowlGrams: number,
): SessionItem[] {
  const mix = data.mixes.find((m) => `mix:${m.id}` === pick && !m.deleted);
  if (mix) return itemsOfMix(mix, data.tobaccos, bowlGrams);
  const tobacco = data.tobaccos.find((t) => `tobacco:${t.id}` === pick && !t.deleted);
  if (!tobacco) {
    const added = newPick(pick);
    return added ? [{ brand: added.brand, flavor: added.flavor, grams: bowlGrams }] : [];
  }
  const { id, brand, flavor } = tobacco;
  return [{ tobaccoId: id, brand, flavor, grams: bowlGrams }];
}

/** The same ingredients in a bowl of another size */
export function rescaleItems(items: SessionItem[], bowlGrams: number): SessionItem[] {
  const grams = splitBowl(
    items.map((i) => i.share || i.grams || 1),
    bowlGrams,
  );
  return items.map((item, i) => ({ ...item, grams: grams[i] }));
}

function giveBack(tobaccos: Tobacco[], items: SessionItem[], now: string): Tobacco[] {
  return tobaccos.map((t) => {
    const back = items
      .filter((i) => i.tobaccoId === t.id)
      .reduce((sum, i) => sum + (i.deductedGrams ?? 0), 0);
    return back > 0 ? { ...t, grams: t.grams + back, inStash: true, updatedAt: now } : t;
  });
}

function take(tobaccos: Tobacco[], items: SessionItem[], now: string) {
  const next = [...tobaccos];
  const taken = items.map((item) => {
    const at = next.findIndex((t) => !t.deleted && t.id === item.tobaccoId);
    const amount = at === -1 ? 0 : Math.max(0, Math.min(next[at].grams, item.grams));
    if (amount > 0) {
      const grams = next[at].grams - amount;
      next[at] = { ...next[at], grams, inStash: grams > 0, updatedAt: now };
    }
    // Remember what was really taken, so an edit or delete gives back exactly that
    return { ...item, deductedGrams: amount };
  });
  return { tobaccos: next, items: taken };
}

const sameAmounts = (a: SessionItem[], b: SessionItem[]) =>
  a.length === b.length &&
  a.every((x, i) => x.tobaccoId === b[i].tobaccoId && x.grams === b[i].grams);

export function saveSession(
  data: ShishaData,
  input: SessionInput & { id: string },
  deduct: boolean,
  now: string,
): ShishaData {
  const before = data.sessions.find((s) => s.id === input.id);
  // Rating it or adding a note later must not touch the stash again
  if (
    before &&
    !before.deleted &&
    deduct === tookFromStash(before) &&
    sameAmounts(before.items, input.items)
  ) {
    const kept = { ...before, ...input, items: before.items, updatedAt: now };
    return { ...data, sessions: data.sessions.map((s) => (s.id === kept.id ? kept : s)) };
  }
  let tobaccos = before ? giveBack(data.tobaccos, before.items, now) : data.tobaccos;
  let items: SessionItem[] = input.items.map((i) => ({ ...i, deductedGrams: 0 }));
  if (deduct) ({ tobaccos, items } = take(tobaccos, items, now));
  const saved: SmokeSession = {
    ...input,
    items,
    createdAt: before?.createdAt ?? now,
    updatedAt: now,
    deleted: false,
  };
  return {
    ...data,
    tobaccos,
    sessions: before
      ? data.sessions.map((s) => (s.id === saved.id ? saved : s))
      : [saved, ...data.sessions],
  };
}

export function removeSession(data: ShishaData, id: string, now: string): ShishaData {
  const before = data.sessions.find((s) => s.id === id && !s.deleted);
  if (!before) return data;
  return {
    ...data,
    tobaccos: giveBack(data.tobaccos, before.items, now),
    sessions: data.sessions.map((s) =>
      s.id === id
        ? {
            ...s,
            items: s.items.map((i) => ({ ...i, deductedGrams: 0 })),
            deleted: true,
            updatedAt: now,
          }
        : s,
    ),
  };
}

export const tookFromStash = (s: SmokeSession) => s.items.some((i) => (i.deductedGrams ?? 0) > 0);

export function recentTotals(sessions: SmokeSession[], days: number, now = Date.now()) {
  const recent = sessions.filter((s) => {
    const age = now - Date.parse(s.smokedAt);
    return !s.deleted && !s.packed && age >= 0 && age < days * DAY_MS;
  });
  return { count: recent.length, grams: recent.reduce((sum, s) => sum + sessionGrams(s), 0) };
}
