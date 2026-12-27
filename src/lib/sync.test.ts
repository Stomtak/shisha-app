import { describe, expect, it } from 'vitest';
import type { AppSettings, ShishaData } from '../types/shisha';
import { mergeGrams, stampGrams } from './gramsSync';
import { createInitialData, UNTOUCHED } from './seed';
import { touchSettings } from './settingsMerge';
import { mergeShishaData, normalizeData } from './storage';

const file = (d: ShishaData) => JSON.parse(JSON.stringify(d)) as ShishaData;
const at = (n: number) => new Date(Date.UTC(2026, 11, 26, 12, n)).toISOString();
const change = (d: ShishaData, patch: Partial<AppSettings>, n: number): ShishaData => ({
  ...d,
  settings: touchSettings(d.settings, { ...d.settings, ...patch }, Object.keys(patch), at(n)),
});
const gramsOf = (d: ShishaData, id = 't') => d.tobaccos.find((t) => t.id === id)!;
/** One tobacco, and what a device does to its grams at a given time */
const stash = (grams: number): ShishaData => ({
  ...createInitialData(false),
  tobaccos: [{ id: 't', brand: 'B', flavor: 'F', rating: 0, tags: [], notes: '', inStash: grams > 0, grams, createdAt: at(0), updatedAt: at(0) }],
});
const use = (d: ShishaData, by: number, device: string, n: number): ShishaData =>
  stampGrams(
    d,
    { ...d, tobaccos: d.tobaccos.map((t) => { const g = Math.max(0, t.grams + by); return { ...t, grams: g, inStash: g > 0, updatedAt: at(n) }; }) },
    device,
  );

describe('settings on several devices', () => {
  it('a new device takes over the settings and brings no samples', () => {
    let first = createInitialData(false);
    first.tobaccos = stash(50).tobaccos;
    first = change(first, { stashMode: 'grams', ratingScale: 'stars', authorName: 'Já', bowls: [{ id: 'b', name: 'My', grams: 20 }] }, 1);
    // The fresh one only gets the address of the sync
    const fresh = change(createInitialData(true), { syncProvider: 'webdav', webdav: { url: 'x', username: '', password: '', filePath: '' } }, 9);
    expect(fresh.settings.updatedAt).toBe(UNTOUCHED);
    const joined = mergeShishaData(fresh, file(first));
    expect(joined.settings).toMatchObject({ stashMode: 'grams', ratingScale: 'stars', authorName: 'Já', syncProvider: 'webdav' });
    expect(joined.tobaccos.map((t) => t.id)).toEqual(['t']);
    expect(joined.mixes).toEqual([]);
    expect(mergeShishaData(first, file(joined)).settings).toMatchObject({ stashMode: 'grams', bowls: [{ name: 'My' }], syncProvider: 'none' });
  });

  it('keeps both changes when two devices change different settings', () => {
    const base = change(createInitialData(false), { currency: '€' }, 1);
    const a = change(base, { ratingScale: 'stars' }, 2);
    const b = change(base, { stashMode: 'grams' }, 3);
    for (const merged of [mergeShishaData(a, file(b)), mergeShishaData(b, file(a))]) {
      expect(merged.settings).toMatchObject({ currency: '€', ratingScale: 'stars', stashMode: 'grams' });
    }
  });

  it('takes a change made by an older version that passes our details on', () => {
    const base = change(createInitialData(false), { currency: '€' }, 1);
    const old = file(base);
    old.settings = { ...old.settings, stashMode: 'grams', updatedAt: at(5) };
    expect(mergeShishaData(base, old).settings.stashMode).toBe('grams');
  });

  it('keeps sample entries that were edited, and those already in the file', () => {
    const fresh = createInitialData(true);
    fresh.tobaccos[0] = { ...fresh.tobaccos[0], rating: 3, updatedAt: at(1) };
    expect(mergeShishaData(fresh, file(stash(10))).tobaccos).toHaveLength(2);
    expect(mergeShishaData(fresh, file(createInitialData(true))).tobaccos).toHaveLength(4);
    expect(mergeShishaData(fresh, file(createInitialData(false))).tobaccos).toHaveLength(4);
  });
});

describe('grams on several devices', () => {
  it('subtracts what both of them used, on both, and only once', () => {
    const a = use(stash(100), -20, 'a', 1);
    const b = use(stash(100), -10, 'b', 2);
    let onA = mergeShishaData(a, file(b));
    const onB = mergeShishaData(b, file(onA));
    expect([gramsOf(onA).grams, gramsOf(onB).grams]).toEqual([70, 70]);
    for (let n = 0; n < 3; n += 1) onA = mergeShishaData(onA, file(onB));
    expect(gramsOf(onA).grams).toBe(70);
    expect(gramsOf(mergeShishaData(use(onA, 50, 'a', 5), file(use(onB, -30, 'b', 4)))).grams).toBe(90);
  });

  it('stays at zero when together they used more than there was', () => {
    const merged = mergeShishaData(use(stash(25), -20, 'a', 1), file(use(stash(25), -15, 'b', 2)));
    expect(gramsOf(merged)).toMatchObject({ grams: 0, inStash: false });
    expect(gramsOf(use(merged, 50, 'a', 3)).grams).toBe(50);
    expect(gramsOf(mergeShishaData(use(merged, 50, 'a', 3), file(merged))).grams).toBe(50);
  });

  it('does not let an undo with old details win or lose anything', () => {
    const start = use(stash(100), -20, 'a', 1);
    const more = use(start, -10, 'a', 2);
    const undone = stampGrams(more, { ...more, tobaccos: [{ ...gramsOf(start), updatedAt: at(3) }] }, 'a');
    expect(gramsOf(undone).grams).toBe(80);
    expect(gramsOf(mergeShishaData(undone, file(more))).grams).toBe(80);
  });

  it('accepts grams changed by an older version', () => {
    const a = use(stash(100), -20, 'a', 1);
    const old = file(a);
    old.tobaccos[0] = { ...old.tobaccos[0], grams: 60, updatedAt: at(2) };
    expect(gramsOf(mergeShishaData(a, old)).grams).toBe(60);
    const plain = file(stash(100));
    plain.tobaccos[0] = { ...plain.tobaccos[0], grams: 65, updatedAt: at(3) };
    expect(gramsOf(mergeShishaData(stash(100), plain)).grams).toBe(65);
    expect(mergeGrams(gramsOf(stash(5)), gramsOf(stash(9))).grams).toBe(5);
  });

  it('ignores broken details', () => {
    const bad = file(stash(30));
    (bad.tobaccos[0] as unknown as Record<string, unknown>).gramsParts = { x: 'y', z: [1] };
    expect(gramsOf(normalizeData(bad))).toMatchObject({ grams: 30, gramsParts: undefined });
  });
});
