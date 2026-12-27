import { describe, expect, it } from 'vitest';
import type { ShishaData, SmokeSession } from '../types/shisha';
import { bowlTypeFor } from './bowls';
import { createInitialData } from './seed';
import { itemsOfMix, recentTotals, removeSession, rescaleItems, saveSession, sessionGrams } from './sessions';
import { mergeShishaData, normalizeData } from './storage';

const NOW = '2026-12-26T20:00:00.000Z';
const session = (data: ShishaData, grams: number, extra: Partial<SmokeSession> = {}) => ({
  id: 's1', smokedAt: NOW, title: 'Mix', mixId: data.mixes[0].id,
  items: itemsOfMix(data.mixes[0], data.tobaccos, grams), rating: 0, notes: '', ...extra,
});
const grams = (d: ShishaData) => Object.fromEntries(d.tobaccos.map((t) => [t.flavor, t.grams]));

describe('sessions', () => {
  it('takes grams, corrects them on edit and gives them back on delete', () => {
    const start = createInitialData(true);
    const logged = saveSession(start, session(start, 20), true, NOW);
    expect(grams(logged)).toMatchObject({ Pinkman: 83, Pomelo: 54, Supernova: 43 });
    const edited = saveSession(logged, session(start, 10), true, NOW);
    expect(grams(edited)).toMatchObject({ Pinkman: 89, Pomelo: 57, Supernova: 44 });
    expect(edited.sessions).toHaveLength(1);
    const removed = removeSession(edited, 's1', NOW);
    expect(grams(removed)).toEqual(grams(start));
    expect(grams(removeSession(removed, 's1', NOW))).toEqual(grams(start));
    // Undo of the delete takes them again, once
    expect(grams(saveSession(removed, edited.sessions[0], true, NOW))).toEqual(grams(edited));
  });

  it('does not touch the stash when only the rating or notes change', () => {
    const start = createInitialData(true);
    start.tobaccos = start.tobaccos.map((t) => (t.flavor === 'Pinkman' ? { ...t, grams: 5 } : t));
    const logged = saveSession(start, session(start, 20), true, NOW);
    // A new pack arrives, and only then the old session gets its rating
    const bought = { ...logged, tobaccos: logged.tobaccos.map((t) => (t.flavor === 'Pinkman' ? { ...t, grams: 100, inStash: true } : t)) };
    const rated = saveSession(bought, session(start, 20, { rating: 9 }), true, NOW);
    expect(grams(rated).Pinkman).toBe(100);
    expect(rated.tobaccos).toBe(bought.tobaccos);
    expect(rated.sessions[0]).toMatchObject({ rating: 9, items: [{ deductedGrams: 5 }, {}, {}] });
    expect(grams(removeSession(rated, 's1', NOW)).Pinkman).toBe(105);
  });

  it('never goes below zero and returns only what was there', () => {
    const start = createInitialData(true);
    start.tobaccos = start.tobaccos.map((t) => (t.flavor === 'Pinkman' ? { ...t, grams: 5 } : t));
    const logged = saveSession(start, session(start, 20), true, NOW);
    expect(logged.tobaccos.find((t) => t.flavor === 'Pinkman')).toMatchObject({ grams: 0, inStash: false });
    expect(grams(removeSession(logged, 's1', NOW)).Pinkman).toBe(5);
  });

  it('leaves the stash alone when nothing should be taken', () => {
    const start = createInitialData(true);
    const logged = saveSession(start, session(start, 20), false, NOW);
    expect(grams(logged)).toEqual(grams(start));
    expect(grams(removeSession(logged, 's1', NOW))).toEqual(grams(start));
  });

  it('keeps the total when the bowl size changes', () => {
    const data = createInitialData(true);
    const items = itemsOfMix(data.mixes[0], data.tobaccos, 18);
    expect(sessionGrams({ items })).toBe(18);
    expect(sessionGrams({ items: rescaleItems(items, 25) })).toBe(25);
    const tiny = itemsOfMix(data.mixes[0], data.tobaccos, 4);
    expect(rescaleItems(tiny, 20).map((i) => i.grams)).toEqual([12, 6, 2]);
  });

  it('loads data without sessions, repairs broken ones and merges devices', () => {
    const { sessions: _none, ...old } = createInitialData(true);
    expect(normalizeData(old).sessions).toEqual([]);
    const broken = normalizeData({ ...old, sessions: [{ id: 'x' }, null, 5] as never });
    expect(broken.sessions).toHaveLength(1);
    expect(broken.sessions[0].items).toEqual([]);
    const phone = saveSession(createInitialData(true), session(normalizeData(old), 20), false, NOW);
    expect(mergeShishaData(phone, old as ShishaData).sessions).toHaveLength(1);
    expect(mergeShishaData(normalizeData(old), phone).sessions).toHaveLength(1);
  });

  it('counts only the recent ones that were not deleted', () => {
    const data = createInitialData(true);
    const list = [
      session(data, 20), session(data, 10, { smokedAt: '2026-01-01T00:00:00.000Z' }), session(data, 15, { deleted: true }),
    ] as SmokeSession[];
    expect(recentTotals(list, 30, Date.parse(NOW) + 1000)).toEqual({ count: 1, grams: 20 });
  });

  it('knows the type of a saved bowl by its name', () => {
    const bowls = [{ id: '1', name: 'Grandpa', grams: 15, type: 'classic' as const }];
    expect(bowlTypeFor('grandpa', bowls)).toBe('classic');
    expect(bowlTypeFor('Phunnel', bowls)).toBe('phunnel');
    expect(bowlTypeFor('Other', bowls)).toBeUndefined();
  });
});
