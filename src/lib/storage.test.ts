import { describe, expect, it } from 'vitest';
import type { AppSettings, ExportBundle, ImportStrategy, Mix, ShishaData, Tobacco } from '../types/shisha';
import { createDefaultSettings, createInitialData } from './seed';
import { applyImportBundle, buildExportBundle, mergeShishaData, normalizeData, parseImportPayload } from './storage';

const tobacco = (extra: Partial<Tobacco> = {}): Tobacco => ({
  id: 't1', brand: 'Darkside', flavor: 'Bananapapa', rating: 8, tags: ['banana'], notes: 'mine', inStash: true, grams: 50,
  createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z', ...extra,
});
const mix = (extra: Partial<Mix> = {}): Mix => ({
  id: 'm1', name: 'Mix', rating: 7, tags: [], notes: '', createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z',
  ingredients: [{ tobaccoId: 't1', brand: 'Darkside', flavor: 'Bananapapa', percentage: 100 }], ...extra,
});
const PRIVATE: Partial<Tobacco> = {
  ratingHistory: [{ rating: 5, at: '2026-01-01' }], buyAgain: true, pinned: true, openedAt: '2026-01-02',
  packPrice: 499, packGrams: 200, duelScore: 1100, duelCount: 4,
};
const VERSIONS = [{ savedAt: '2026-01-05', ingredients: [], rating: 1, notes: 'old' }];
const NEW_SETTINGS = ['speakAlarms', 'speechLanguage', 'ratingScale', 'bowls', 'lastBowlGrams', 'currency', 'staleAfterDays'] as const;
/** What the live version saves: no new settings */
const oldSettings = (extra: Partial<AppSettings> = {}): AppSettings => {
  const settings: Partial<AppSettings> = { ...createDefaultSettings(), ...extra };
  for (const key of NEW_SETTINGS) delete settings[key];
  return settings as AppSettings;
};
const diary = (extra: Partial<ShishaData> = {}): ShishaData => ({ ...createInitialData(false), ...extra });
const json = <T,>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

describe('loading', () => {
  it('opens a diary of the live version and adds the new settings', () => {
    const saved = json(diary({
      tobaccos: [tobacco({ friendRatings: [] })], mixes: [mix({ bowl: 'Phunnel' })],
      settings: oldSettings({ stashMode: 'grams', authorName: 'Já' }),
    }));
    const loaded = normalizeData(saved);
    expect(loaded.tobaccos).toEqual(saved.tobaccos);
    expect(loaded.mixes).toEqual(saved.mixes);
    expect(loaded.timerPresets).toEqual(saved.timerPresets);
    expect(loaded.settings).toMatchObject({ stashMode: 'grams', authorName: 'Já', ratingScale: 'ten', bowls: [], staleAfterDays: 90 });
    for (const key of NEW_SETTINGS) expect(loaded.settings[key], key).toEqual(createDefaultSettings()[key]);
    expect(normalizeData(loaded)).toEqual(loaded);
  });

  it('keeps defaults where a setting is empty and survives broken records', () => {
    const loaded = normalizeData({
      tobaccos: [null, 5, {}, { id: 'x', tags: 'no', rating: 'high', friendRatings: {}, ratingHistory: 'x' }],
      mixes: [null, { id: 'y', ingredients: [null, { brand: 'A' }], versions: {} }],
      timerPresets: [null], settings: { bowls: null, currency: undefined },
    } as unknown as ShishaData);
    expect(loaded.tobaccos).toEqual([{ id: 'x', brand: '', flavor: '', notes: '', tags: [], rating: 0, grams: 0, inStash: false }]);
    expect(loaded.mixes[0].ingredients).toEqual([{ brand: 'A', flavor: '', percentage: 0 }]);
    expect(loaded.settings).toMatchObject({ bowls: [], currency: 'Kč' });
    expect(loaded.timerPresets.length).toBeGreaterThan(0);
    for (const bad of [null, undefined, [], 'x']) expect(normalizeData(bad as unknown as ShishaData).tobaccos).toEqual([]);
  });

  it('ends a wish that an older version or the AI tools put in stock', () => {
    const wish = { rating: 0, inStash: false, grams: 0, wishlist: true };
    const loaded = normalizeData(diary({ tobaccos: [
      tobacco({ ...wish, id: 'a' }), tobacco({ ...wish, id: 'b', inStash: true }), tobacco({ ...wish, id: 'c', rating: 7 }),
    ] }));
    expect(loaded.tobaccos.map((t) => t.wishlist)).toEqual([true, undefined, undefined]);
  });
});

describe('sync', () => {
  const later = '2026-05-01T00:00:00.000Z';

  it('keeps new settings when an older version saved its settings last', () => {
    const local = diary();
    local.settings = { ...local.settings, ratingScale: 'stars', bowls: [{ id: 'b', name: 'Phunnel', grams: 20 }], updatedAt: '2026-01-01' };
    const merged = mergeShishaData(local, json(diary({ settings: oldSettings({ lowStockGrams: 40, updatedAt: later }) })));
    expect(merged.settings).toMatchObject({ ratingScale: 'stars', lowStockGrams: 40, updatedAt: later });
    expect(merged.settings.bowls).toHaveLength(1);
  });

  it('takes newer settings, but never someone else\'s login', () => {
    const local = diary();
    local.settings.updatedAt = '2026-01-01';
    const remote = diary();
    remote.settings = { ...remote.settings, currency: '€', syncProvider: 'gdrive', updatedAt: later };
    remote.settings.webdav!.password = 'theirs';
    const merged = mergeShishaData(local, remote);
    expect(merged.settings).toMatchObject({ currency: '€', syncProvider: 'none', webdav: { password: '' } });
  });

  it('does not let defaults overwrite timers and settings when the file has none', () => {
    const local = diary();
    local.timerPresets[0] = { ...local.timerPresets[0], name: 'My own', updatedAt: '2026-01-01' };
    local.timerPresets[1] = { ...local.timerPresets[1], deleted: true, updatedAt: '2026-01-01' };
    local.settings = { ...local.settings, stashMode: 'grams', updatedAt: '2026-01-01' };
    for (const remote of [{ tobaccos: [], mixes: [], timerPresets: [] }, { settings: { stashMode: 'checkmark' } }, {}, null]) {
      const merged = mergeShishaData(local, remote as unknown as ShishaData);
      expect(merged.timerPresets).toEqual(local.timerPresets);
      expect(merged.settings).toEqual(local.settings);
    }
  });

  it('keeps duels, rating history and mix versions when an older copy was edited later', () => {
    const mine = diary({ tobaccos: [tobacco({ ...PRIVATE, updatedAt: '2026-02-01' })], mixes: [mix({ versions: VERSIONS, updatedAt: '2026-02-01' })] });
    const old = diary({ tobaccos: [tobacco({ notes: 'edited', updatedAt: later })], mixes: [mix({ notes: 'edited', updatedAt: later })] });
    for (const merged of [mergeShishaData(mine, json(old)), mergeShishaData(old, json(mine))]) {
      expect(merged.tobaccos[0]).toMatchObject({
        notes: 'edited', updatedAt: later, duelScore: 1100, duelCount: 4, ratingHistory: PRIVATE.ratingHistory,
      });
      expect(merged.mixes[0]).toMatchObject({ notes: 'edited', versions: VERSIONS });
    }
  });

  it('joins what two devices added, and both end up with the same', () => {
    const start = { rating: 8, at: '2026-01-01' };
    const a = diary({ tobaccos: [tobacco({ ratingHistory: [start, { rating: 9, at: '2026-02-01' }], updatedAt: '2026-02-01' })] });
    const b = diary({ tobaccos: [tobacco({ ratingHistory: [start, { rating: 6, at: '2026-03-01' }], updatedAt: '2026-03-01' })] });
    const [one, two] = [mergeShishaData(a, json(b)), mergeShishaData(b, json(a))];
    expect(one.tobaccos).toEqual(two.tobaccos);
    expect(one.tobaccos[0].ratingHistory!.map((r) => r.rating)).toEqual([8, 9, 6]);
    expect(mergeShishaData(one, json(two)).tobaccos).toEqual(one.tobaccos);
  });

  it('lets the newer record win for fields that can be cleared', () => {
    // Not avoidable: an older version leaving out "pinned" looks the same as unpinning
    const mine = diary({ tobaccos: [tobacco({ pinned: true, updatedAt: '2026-02-01' })] });
    const merged = mergeShishaData(mine, json(diary({ tobaccos: [tobacco({ updatedAt: later })] })));
    expect(merged.tobaccos[0].pinned).toBeUndefined();
  });

  it('survives broken records in the file', () => {
    const remote = { tobaccos: [null, 'x', { id: 1 }, {}], mixes: [null, {}], timerPresets: [null], settings: 'x' };
    const local = diary({ tobaccos: [tobacco()] });
    expect(mergeShishaData(local, remote as unknown as ShishaData).tobaccos).toEqual(local.tobaccos);
  });
});

describe('export', () => {
  const options = { includeTobaccos: true, includeMixes: true, includeStash: false, author: ' ' };

  it('leaves out wishes and everything private', () => {
    const bundle = json(buildExportBundle(diary({
      tobaccos: [
        tobacco({ ...PRIVATE, subRatings: { taste: 9 } }), tobacco({ id: 't2', flavor: 'Pear', wishlist: true, rating: 0 }),
        tobacco({ id: 't3', flavor: 'Cola', deleted: true }),
      ],
      mixes: [mix({ versions: VERSIONS, pinned: true, packing: 'layers' }), mix({ id: 'm2', deleted: true })],
    }), options));
    expect(bundle.author).toBe('Friend');
    expect(bundle.tobaccos).toHaveLength(1);
    expect(bundle.mixes).toHaveLength(1);
    for (const key of [...Object.keys(PRIVATE), 'wishlist']) expect(bundle.tobaccos[0], key).not.toHaveProperty(key);
    expect(bundle.tobaccos[0]).toMatchObject({ subRatings: { taste: 9 }, inStash: false, grams: 0 });
    expect(bundle.mixes[0]).not.toHaveProperty('versions');
    expect(bundle.mixes[0]).not.toHaveProperty('pinned');
    expect(bundle.mixes[0].packing).toBe('layers');
  });
});

describe('import', () => {
  const STRATEGIES: ImportStrategy[] = ['friend-ratings', 'merge-keep-mine', 'merge-overwrite'];
  const bundle = (tobaccos: unknown[], mixes: unknown[] = []) =>
    ({ schemaVersion: 1, bundleType: 'shisha-share', exportedAt: '', author: 'Kuba', tobaccos, mixes }) as ExportBundle;
  const smuggled = bundle(
    [{ ...tobacco(PRIVATE), wishlist: true, subRatings: { taste: 9, extra: 1 } }],
    [mix({ versions: VERSIONS, pinned: true })],
  );

  it.each(STRATEGIES)('takes no private fields from a file (%s)', (strategy) => {
    for (const from of [smuggled, parseImportPayload(JSON.stringify(smuggled))]) {
      const added = applyImportBundle(diary(), from, strategy).next;
      const updated = applyImportBundle(diary({ tobaccos: [tobacco({ id: 'mine' })], mixes: [mix({ id: 'mine' })] }), from, strategy).next;
      for (const next of [added, updated]) {
        expect(next.tobaccos).toHaveLength(1);
        for (const key of [...Object.keys(PRIVATE), 'wishlist']) {
          expect(next.tobaccos[0][key as keyof Tobacco], key).toBeUndefined();
        }
        expect(next.mixes[0].versions).toBeUndefined();
        expect(next.mixes[0].pinned).toBeUndefined();
      }
    }
  });

  it.each(STRATEGIES)('keeps my own private fields (%s)', (strategy) => {
    const mine = diary({ tobaccos: [tobacco(PRIVATE)], mixes: [mix({ pinned: true, versions: VERSIONS })] });
    const next = applyImportBundle(mine, bundle([tobacco()], [mix()]), strategy).next;
    expect(next.tobaccos[0]).toMatchObject(PRIVATE);
    expect(next.mixes[0]).toMatchObject({ pinned: true, versions: VERSIONS });
  });

  it('recognises a tobacco under its other name instead of adding it again', () => {
    const mine = diary({ tobaccos: [tobacco()] });
    const both = bundle([tobacco({ flavor: 'Bnpapa', rating: 6 }), tobacco({ flavor: 'bananapapa', rating: 0, notes: '' })]);
    const result = applyImportBundle(mine, both, 'friend-ratings');
    expect(result).toMatchObject({ addedTobaccos: 0, updatedTobaccos: 1 });
    expect(result.next.tobaccos[0].friendRatings).toMatchObject([{ author: 'Kuba', rating: 6 }]);
  });

  it('links ingredients by name, never by an id from another diary', () => {
    const mine = diary({ tobaccos: [tobacco({ id: 't1', flavor: 'Pear' }), tobacco({ id: 't9', flavor: 'Bnpapa' })] });
    const next = applyImportBundle(mine, bundle([], [mix()]), 'friend-ratings').next;
    expect(next.mixes[0].ingredients[0].tobaccoId).toBe('t9');
  });

  it('keeps the old recipe and rating when an import overwrites them', () => {
    const mine = diary({ tobaccos: [tobacco()], mixes: [mix({ packing: 'layers' })] });
    const theirs = bundle([tobacco({ rating: 5 })], [mix({ ingredients: [{ brand: 'X', flavor: 'Y', percentage: 100 }] })]);
    const next = applyImportBundle(mine, theirs, 'merge-overwrite').next;
    expect(next.tobaccos[0].ratingHistory!.map((r) => r.rating)).toEqual([8, 5]);
    expect(next.mixes[0].versions).toMatchObject([{ packing: 'layers', changeNote: 'Imported from Kuba' }]);
    expect(next.mixes[0].packing).toBeUndefined();
  });

  it('turns a wish into a rated tobacco when overwriting', () => {
    const wish = tobacco({ rating: 0, inStash: false, grams: 0, wishlist: true });
    expect(applyImportBundle(diary({ tobaccos: [wish] }), bundle([tobacco()]), 'merge-overwrite').next.tobaccos[0].wishlist).toBeUndefined();
    expect(applyImportBundle(diary({ tobaccos: [wish] }), bundle([tobacco()]), 'friend-ratings').next.tobaccos[0].wishlist).toBe(true);
  });

  it('refuses files without anything usable', () => {
    const useless = [
      'null', '[]', '1', '"x"', '{}', '{"tobaccos":{}}', '{"tobaccos":[null,1,[],{}]}', '{"tobaccos":[{"brand":{},"flavor":[]}]}',
      '{"tobaccos":[{"brand":" ","flavor":"x"}]}', '{"mixes":[{"name":"x"}]}', '{"mixes":[{"name":"x","ingredients":[null]}]}',
    ];
    for (const raw of useless) expect(() => parseImportPayload(raw), raw).toThrow('No valid tobaccos or mixes');
    expect(() => parseImportPayload('{')).toThrow();
  });

  it.each(STRATEGIES)('survives hostile records (%s)', (strategy) => {
    const raw = `{"author":{"a":1},"exportedBy":5,"exportedAt":[],"__proto__":{"polluted":1},"tobaccos":[
      {"brand":"Darkside","flavor":"Bananapapa","rating":"9","tags":"x","notes":{},"line":7,"leafType":"evil","strength":1e9,"grams":-5,"barcodes":[1,"859"],"friendRatings":"x","subRatings":[1],"__proto__":{"polluted":1}},
      {"brand":"A","flavor":"B","rating":1e999,"tags":[1,null," OK ","ok"],"subRatings":{"taste":99,"smoke":"x"}}],
      "mixes":[{"name":"Mix","ingredients":[{"brand":"A","flavor":"B","percentage":"60"},7,{"brand":{}}],"tags":{},"packing":"evil","bowl":{},"rating":-3,"friendRatings":7}]}`;
    const parsed = parseImportPayload(raw);
    expect(parsed.author).toBe('Friend');
    const { next } = applyImportBundle(diary({ tobaccos: [tobacco()], mixes: [mix()] }), parsed, strategy);
    expect(next.tobaccos).toHaveLength(2);
    expect(next.tobaccos[1]).toMatchObject({ rating: 0, tags: ['ok'] });
    expect(next.tobaccos[1].leafType).toBeUndefined();
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(normalizeData(json(next)).mixes).toEqual(json(next).mixes);
  });

  it('is fast with thousands of records', () => {
    const many = Array.from({ length: 5000 }, (_, i) => tobacco({ id: `${i}`, flavor: `Flavor ${i}` }));
    const start = performance.now();
    applyImportBundle(diary({ tobaccos: many }), bundle(many), 'merge-overwrite');
    expect(performance.now() - start).toBeLessThan(2000);
  });

  it('syncs routineState and activeTimersState by newest updatedAt including clears', () => {
    const now = Date.now();
    const t1 = '2026-12-27T04:00:00.000Z';
    const t2 = '2026-12-27T04:05:00.000Z';
    const activeTimer = {
      id: 'timer-1',
      step: { id: 's1', label: 'Ash Coals', durationSeconds: 900, loop: true },
      durationSeconds: 900,
      remainingSeconds: 600,
      endsAt: now + 600_000,
      status: 'running' as const,
      round: 1,
      spawnedBranches: false,
    };
    const devA = diary({
      routineState: {
        progress: { routineId: 'r1', done: ['s1'], skipped: [], startedAt: now },
        updatedAt: t1,
      },
      activeTimersState: { timers: [activeTimer], updatedAt: t1 },
    });
    // Device B finished the routine and marked the timer Done at t2
    const devB = diary({
      routineState: { progress: null, updatedAt: t2 },
      activeTimersState: { timers: [], updatedAt: t2 },
    });

    const merged = mergeShishaData(devA, devB);
    expect(merged.routineState).toEqual({ progress: null, updatedAt: t2 });
    expect(merged.activeTimersState).toEqual({ timers: [], updatedAt: t2 });

    // Reverse order: newer local state wins over older remote
    const mergedReverse = mergeShishaData(devB, devA);
    expect(mergedReverse.routineState).toEqual({ progress: null, updatedAt: t2 });
    expect(mergedReverse.activeTimersState).toEqual({ timers: [], updatedAt: t2 });

    // Preserves in_progress status and inProgressSince across normalization/sync
    const inProgTimer = {
      ...activeTimer,
      remainingSeconds: 0,
      endsAt: null,
      inProgressSince: now,
      status: 'in_progress' as const,
    };
    const synced = normalizeData(
      json(diary({ activeTimersState: { timers: [inProgTimer], updatedAt: t2 } })),
    );
    expect(synced.activeTimersState?.timers[0]).toMatchObject({
      status: 'in_progress',
      inProgressSince: now,
    });
  });
});
