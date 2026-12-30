import { MAX_SESSION_MINUTES } from './runningSession';
import type {
  ActiveTimer,
  ActiveTimersState,
  Feature,
  PhotoMark,
  AppSettings,
  ExportBundle,
  ImportStrategy,
  LeafType,
  Mix,
  MixIngredient,
  Packing,
  Routine,
  RoutineAction,
  RoutineState,
  RoutineStep,
  SessionItem,
  ShishaData,
  SmokeSession,
  SubRatings,
  TimerPreset,
  TimerStep,
  Tobacco,
} from '../types/shisha';
import { flavorKey } from './aliases';
import { mergeRatingHistory, mergeVersions, withRatingHistory, withVersion } from './history';
import { searchKey } from './searchKey';
import { findMatchingTobacco } from './stash';
import { cleanParts, mergeGrams } from './gramsSync';
import { repairProgress } from './routine';
import { mergeSettings } from './settingsMerge';
import { createDefaultRoutines, createDefaultSettings, createDefaultTimerPresets, createInitialData, UNTOUCHED, createSampleMixes, createSampleTobaccos } from './seed';

const DB_NAME = 'shisha-diary-db';
export const STORE_NAME = 'state';
const DATA_KEY = 'shisha-data-v1';
const LS_KEY = 'shisha-diary-data-v1';

export function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function loadLocalData(): Promise<ShishaData> {
  try {
    if (typeof indexedDB !== 'undefined') {
      const db = await openDb();
      const data = await new Promise<ShishaData | undefined>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const req = tx.objectStore(STORE_NAME).get(DATA_KEY);
        req.onsuccess = () => resolve(req.result as ShishaData | undefined);
        req.onerror = () => reject(req.error);
      });
      db.close();
      if (data) return normalizeData(data);
    }
  } catch {
    // Fallback to localStorage below
  }

  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(LS_KEY);
      if (raw) return normalizeData(JSON.parse(raw) as ShishaData);
    }
  } catch {
    // Fallback to initial seed
  }

  return createInitialData(true);
}

export async function saveLocalData(data: ShishaData): Promise<void> {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(LS_KEY, JSON.stringify(data));
    }
  } catch {
    // Ignore quota errors if IndexedDB succeeds
  }

  try {
    if (typeof indexedDB !== 'undefined') {
      const db = await openDb();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).put(data, DATA_KEY);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      db.close();
    }
  } catch {
    // localStorage copy already persisted
  }
}

function chainFlatSteps(flat: TimerStep[]): TimerStep[] {
  if (flat.length <= 1) return flat;
  let tail: TimerStep = { ...flat[flat.length - 1] };
  for (let i = flat.length - 2; i >= 0; i--) {
    tail = { ...flat[i], nextSteps: [tail] };
  }
  return [tail];
}

export function normalizeTimerPresets(rawPresets: TimerPreset[]): TimerPreset[] {
  return rawPresets.map((p) => {
    if (Array.isArray(p.steps) && p.steps.length > 0) {
      // Legacy v1 flat multi-step presets had multiple root items with no nextSteps;
      // convert them into a nested linear chain so they run sequentially as before.
      const isLegacyFlatList =
        p.steps.length > 1 && p.steps.every((s) => !s.nextSteps || s.nextSteps.length === 0);
      return {
        ...p,
        steps: isLegacyFlatList ? chainFlatSteps(p.steps) : p.steps,
      };
    }
    const flat: TimerStep[] = [
      {
        id: `${p.id}-s1`,
        label: p.name,
        durationSeconds: Math.max(5, p.durationSeconds ?? 15 * 60),
        loop: Boolean(p.autoRestartOnAck),
      },
    ];
    if (p.nextPresetId) {
      const next = rawPresets.find((x) => x.id === p.nextPresetId && !x.deleted);
      if (next) {
        flat.push({
          id: `${p.id}-s2`,
          label: next.name,
          durationSeconds: Math.max(5, next.durationSeconds ?? 15 * 60),
          loop: Boolean(next.autoRestartOnAck),
        });
      }
    }
    return { ...p, steps: chainFlatSteps(flat) };
  });
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const textOr = (v: unknown, fallback = ''): string => (typeof v === 'string' ? v : fallback);
const numberIn = (v: unknown, min: number, max: number): number | undefined =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : undefined;
const textsIn = (v: unknown): string[] =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && x.trim() !== '') : [];

/** Records that can be merged and shown. One broken entry must not take the whole diary down. */
const recordsIn = <T extends { id: string }>(list: unknown): T[] =>
  Array.isArray(list) ? list.filter((x) => isRecord(x) && typeof x.id === 'string') : [];

/** Lists the app loops over. Anything else under these names is dropped. */
function withoutBrokenLists<T extends object>(record: T, keys: Array<keyof T>): T {
  const fixed = { ...record };
  for (const key of keys) if (!Array.isArray(fixed[key])) delete fixed[key];
  return fixed;
}

/** The id becomes part of a file name, so nothing else gets through. */
const photoMark = (v: unknown): PhotoMark | undefined =>
  isRecord(v) && typeof v.id === 'string' && /^[\w-]{0,64}$/.test(v.id) && typeof v.at === 'string'
    ? { id: v.id, at: v.at }
    : undefined;

/** The later change of the photo counts, no matter which device edited the rest last. */
function newerPhoto(a?: PhotoMark, b?: PhotoMark): PhotoMark | undefined {
  if (!a || !b) return a ?? b;
  if (a.at !== b.at) return a.at > b.at ? a : b;
  return a.id >= b.id ? a : b;
}

function repairTobacco(t: Tobacco): Tobacco {
  const fixed: Tobacco = {
    ...withoutBrokenLists(t, ['ratingHistory', 'friendRatings', 'barcodes']),
    brand: textOr(t.brand),
    flavor: textOr(t.flavor),
    notes: textOr(t.notes),
    tags: textsIn(t.tags),
    rating: numberIn(t.rating, 0, 10) ?? 0,
    grams: numberIn(t.grams, 0, Number.MAX_SAFE_INTEGER) ?? 0,
    inStash: Boolean(t.inStash),
    ...(t.gramsParts ? { gramsParts: cleanParts(t.gramsParts) } : {}),
    ...(t.photo ? { photo: photoMark(t.photo) } : {}),
  };
  // Older versions and the AI tools can stock or rate a wish without knowing it is one
  if (fixed.wishlist && (fixed.inStash || fixed.grams > 0 || fixed.rating > 0)) {
    delete fixed.wishlist;
  }
  return fixed;
}

const repairIngredients = (list: unknown): MixIngredient[] =>
  (Array.isArray(list) ? list : []).filter(isRecord).map((i) => ({
    ...i,
    brand: textOr(i.brand),
    flavor: textOr(i.flavor),
    percentage: numberIn(i.percentage, 0, 100) ?? 0,
  }));

const repairMix = (m: Mix): Mix => ({
  ...withoutBrokenLists(m, ['versions', 'friendRatings']),
  name: textOr(m.name),
  notes: textOr(m.notes),
  tags: textsIn(m.tags),
  rating: numberIn(m.rating, 0, 10) ?? 0,
  ingredients: repairIngredients(m.ingredients),
});

/** Leaves out what is missing, so it can't replace a default or a local value. */
const knownSettings = (settings: unknown): Partial<AppSettings> =>
  isRecord(settings)
    ? Object.fromEntries(Object.entries(settings).filter(([, v]) => v !== undefined && v !== null))
    : {};

const ACTIONS: RoutineAction[] = ['check', 'timer', 'gamba', 'pack', 'session'];

const recordsWith = (v: unknown) => (Array.isArray(v) ? v : []).filter(isRecord);

const repairRoutine = (r: Routine): Routine => ({
  ...r,
  name: textOr(r.name, 'Routine'),
  steps: recordsIn<RoutineStep>(r.steps).map((s) => ({
    ...s,
    label: textOr(s.label),
    action: ACTIONS.includes(s.action) ? s.action : 'check',
    waitFor: s.waitFor
      ? recordsWith(s.waitFor).map((w) => ({
          stepId: textOr(w.stepId),
          until: w.until === 'timer' ? 'timer' : 'done',
        }))
      : undefined,
    required: s.required === true ? true : undefined,
  })),
  updatedAt: textOr(r.updatedAt),
});

/** For records that lost their dates */
const UNKNOWN_DATE = new Date(0).toISOString();

const repairSession = (s: SmokeSession): SmokeSession => ({
  ...s,
  smokedAt: Number.isFinite(Date.parse(s.smokedAt)) ? s.smokedAt : textOr(s.createdAt, UNKNOWN_DATE),
  title: textOr(s.title, 'Session'),
  items: (Array.isArray(s.items) ? s.items : []).filter(isRecord).map((i) => ({
    ...(i as unknown as SessionItem),
    brand: textOr(i.brand),
    flavor: textOr(i.flavor),
    grams: Math.max(0, Number(i.grams) || 0),
    deductedGrams: Math.max(0, Number(i.deductedGrams) || 0),
  })),
  rating: Math.min(10, Math.max(0, Number(s.rating) || 0)),
  packedBy: optionalText(s.packedBy),
  packed: s.packed === true && s.running !== true ? true : undefined,
  running: s.running === true ? true : undefined,
  minutes: numberIn(s.minutes, 1, MAX_SESSION_MINUTES),
  coalSets: numberIn(s.coalSets, 1, 50),
  notes: textOr(s.notes),
  createdAt: textOr(s.createdAt, UNKNOWN_DATE),
  updatedAt: textOr(s.updatedAt, UNKNOWN_DATE),
});

function repairRoutineState(v: unknown): RoutineState | undefined {
  if (!isRecord(v) || typeof v.updatedAt !== 'string' || !v.updatedAt) return undefined;
  return {
    progress: v.progress ? repairProgress(v.progress) : null,
    updatedAt: v.updatedAt,
  };
}

function mergeRoutineState(local?: RoutineState, remote?: RoutineState): RoutineState | undefined {
  if (!local) return remote;
  if (!remote) return local;
  return remote.updatedAt > local.updatedAt ? remote : local;
}

const VALID_TIMER_STATUS = new Set(['running', 'paused', 'ringing', 'in_progress']);

function repairActiveTimer(raw: unknown): ActiveTimer | null {
  if (!isRecord(raw) || typeof raw.id !== 'string' || !isRecord(raw.step) || typeof raw.step.label !== 'string') {
    return null;
  }
  const status = typeof raw.status === 'string' && VALID_TIMER_STATUS.has(raw.status)
    ? (raw.status as ActiveTimer['status'])
    : 'paused';
  const durationSeconds = Math.max(5, Math.round(Number(raw.durationSeconds) || 60));
  const remainingSeconds = Math.max(0, Math.round(Number(raw.remainingSeconds) || 0));
  const endsAt = typeof raw.endsAt === 'number' && Number.isFinite(raw.endsAt) ? raw.endsAt : null;
  const finishedAt = typeof raw.finishedAt === 'number' && Number.isFinite(raw.finishedAt) ? raw.finishedAt : null;
  const inProgressSince =
    typeof raw.inProgressSince === 'number' && Number.isFinite(raw.inProgressSince)
      ? raw.inProgressSince
      : undefined;
  const { undo: _undo, inProgressSince: _ips, ...rest } = raw as unknown as ActiveTimer;
  return {
    ...rest,
    chain: Array.isArray(raw.chain) ? (raw.chain as TimerStep[]) : undefined,
    durationSeconds,
    remainingSeconds,
    endsAt,
    finishedAt,
    ...(inProgressSince !== undefined ? { inProgressSince } : {}),
    status,
    round: Math.max(1, Math.round(Number(raw.round) || 1)),
    spawnedBranches: Boolean(raw.spawnedBranches),
  };
}

function repairActiveTimersState(v: unknown): ActiveTimersState | undefined {
  if (!isRecord(v) || typeof v.updatedAt !== 'string' || !v.updatedAt || !Array.isArray(v.timers)) {
    return undefined;
  }
  return {
    timers: v.timers.map(repairActiveTimer).filter((t): t is ActiveTimer => t !== null),
    updatedAt: v.updatedAt,
  };
}

function mergeActiveTimersState(
  local?: ActiveTimersState,
  remote?: ActiveTimersState,
): ActiveTimersState | undefined {
  if (!local) return remote;
  if (!remote) return local;
  return remote.updatedAt > local.updatedAt ? remote : local;
}

export function normalizeData(raw: Partial<ShishaData>): ShishaData {
  const input: Partial<ShishaData> = isRecord(raw) ? raw : {};
  const defaultSettings = createDefaultSettings();
  const presets = recordsIn<TimerPreset>(input.timerPresets);
  const routineState = repairRoutineState(input.routineState);
  const activeTimersState = repairActiveTimersState(input.activeTimersState);
  return {
    schemaVersion: 1,
    exportedAt: input.exportedAt,
    exportedBy: input.exportedBy,
    tobaccos: recordsIn<Tobacco>(input.tobaccos).map(repairTobacco),
    mixes: recordsIn<Mix>(input.mixes).map(repairMix),
    timerPresets:
      presets.length > 0 ? normalizeTimerPresets(presets) : createDefaultTimerPresets(),
    sessions: recordsIn<SmokeSession>(input.sessions).map(repairSession),
    // Missing in data from older versions. Deleted ones stay in the list, so they don't come back.
    routines: Array.isArray(input.routines)
      ? recordsIn<Routine>(input.routines).map(
          (r) =>
            // One that was never edited follows the current default
            (r.updatedAt === UNTOUCHED && createDefaultRoutines().find((d) => d.id === r.id)) ||
            repairRoutine(r),
        )
      : createDefaultRoutines(),
    ...(routineState ? { routineState } : {}),
    ...(activeTimersState ? { activeTimersState } : {}),
    settings: {
      ...defaultSettings,
      ...knownSettings(input.settings),
      hiddenFeatures: textsIn(input.settings?.hiddenFeatures) as Feature[],
      hiddenHere: textsIn(input.settings?.hiddenHere) as Feature[],
      webdav: {
        ...defaultSettings.webdav!,
        ...(input.settings?.webdav ?? {}),
      },
      gdrive: {
        ...defaultSettings.gdrive!,
        ...(input.settings?.gdrive ?? {}),
      },
    },
  };
}

/**
 * The newer record wins as a whole, but duels, rating history and mix versions only ever grow.
 * A device that never saw them (or still runs an older version) must not wipe them.
 */
function keepTobaccoHistory(winner: Tobacco, other: Tobacco): Tobacco {
  const next = { ...winner };
  const photo = newerPhoto(winner.photo, other.photo);
  if (photo) next.photo = photo;
  if (other.ratingHistory) {
    next.ratingHistory = mergeRatingHistory(other.ratingHistory, winner.ratingHistory ?? []);
  }
  if ((other.duelCount ?? 0) > (winner.duelCount ?? 0)) {
    next.duelCount = other.duelCount;
    next.duelScore = other.duelScore;
  }
  return mergeGrams(next, other);
}

const keepMixVersions = (winner: Mix, other: Mix): Mix =>
  other.versions
    ? { ...winner, versions: mergeVersions(other.versions, winner.versions ?? []) }
    : winner;

function mergeEntitiesById<T extends { id: string; updatedAt: string }>(
  local: T[],
  remote: T[],
  keep: (winner: T, other: T) => T = (winner) => winner,
): T[] {
  const map = new Map<string, T>();
  for (const item of local) {
    map.set(item.id, item);
  }
  for (const item of remote) {
    const existing = map.get(item.id);
    if (!existing) map.set(item.id, item);
    else if (item.updatedAt > existing.updatedAt) map.set(item.id, keep(item, existing));
    else map.set(item.id, keep(existing, item));
  }
  return Array.from(map.values());
}

/**
 * Last-write-wins entity merge for cloud sync between devices.
 * Preserves local-only cloud credentials while merging diary content.
 */
const SAMPLE_IDS = new Set([...createSampleTobaccos(), ...createSampleMixes()].map((x) => x.id));

/** A new device brings its sample entries along. They don't belong in a diary that already exists. */
function withoutSamples<T extends { id: string; updatedAt: string }>(local: T[], remote: T[]): T[] {
  return local.filter(
    (x) =>
      x.updatedAt !== UNTOUCHED || !SAMPLE_IDS.has(x.id) || remote.some((other) => other.id === x.id),
  );
}

export function mergeShishaData(local: ShishaData, remote: ShishaData): ShishaData {
  const normalizedRemote = normalizeData(remote);
  // From the file itself: defaults filled in just now must not look newer than the user's own
  const remoteSettings = knownSettings(remote?.settings);
  const remoteHasPresets = recordsIn<TimerPreset>(remote?.timerPresets).length > 0;

  const joins = normalizedRemote.tobaccos.length + normalizedRemote.mixes.length > 0;

  return {
    schemaVersion: 1,
    tobaccos: mergeEntitiesById<Tobacco>(
      joins ? withoutSamples(local.tobaccos, normalizedRemote.tobaccos) : local.tobaccos,
      normalizedRemote.tobaccos,
      keepTobaccoHistory,
    ),
    mixes: mergeEntitiesById<Mix>(
      joins ? withoutSamples(local.mixes, normalizedRemote.mixes) : local.mixes,
      normalizedRemote.mixes,
      keepMixVersions,
    ),
    timerPresets: mergeEntitiesById<TimerPreset>(
      local.timerPresets,
      remoteHasPresets ? normalizedRemote.timerPresets : [],
    ),
    sessions: mergeEntitiesById<SmokeSession>(local.sessions, normalizedRemote.sessions),
    routines: mergeEntitiesById<Routine>(local.routines, normalizedRemote.routines),
    ...(() => {
      const routineState = mergeRoutineState(local.routineState, normalizedRemote.routineState);
      const activeTimersState = mergeActiveTimersState(
        local.activeTimersState,
        normalizedRemote.activeTimersState,
      );
      return {
        ...(routineState ? { routineState } : {}),
        ...(activeTimersState ? { activeTimersState } : {}),
      };
    })(),
    settings: {
      // Settings an older version doesn't know are missing there and keep the local value
      ...mergeSettings(local.settings, remoteSettings),
      // Never clobber local sync provider credentials from a remote file
      syncProvider: local.settings.syncProvider,
      autoSyncEnabled: local.settings.autoSyncEnabled,
      hiddenHere: local.settings.hiddenHere,
      webdav: local.settings.webdav,
      gdrive: local.settings.gdrive,
    },
  };
}

/** Prices, dates, pins and duel scores are nobody else's business. */
function withoutPrivateFields(t: Tobacco): Tobacco {
  const {
    ratingHistory: _history,
    buyAgain: _buyAgain,
    wishlist: _wishlist,
    pinned: _pinned,
    openedAt: _openedAt,
    packPrice: _packPrice,
    packGrams: _packGrams,
    duelScore: _duelScore,
    duelCount: _duelCount,
    gramsParts: _gramsParts,
    photo: _photo,
    ...shared
  } = t;
  return shared;
}

export function buildExportBundle(
  data: ShishaData,
  options: { includeTobaccos: boolean; includeMixes: boolean; includeStash: boolean; author: string },
): ExportBundle {
  const tobaccos = options.includeTobaccos
    ? data.tobaccos
        .filter((t) => !t.deleted)
        .filter((t) => !t.wishlist)
        .map((t) => ({
          ...withoutPrivateFields(t),
          inStash: options.includeStash ? t.inStash : false,
          grams: options.includeStash ? t.grams : 0,
        }))
    : [];

  const mixes = options.includeMixes
    ? data.mixes
        .filter((m) => !m.deleted)
        .map(({ versions: _versions, pinned: _pinned, ...m }) => m)
    : [];

  return {
    schemaVersion: 1,
    bundleType: 'shisha-share',
    exportedAt: new Date().toISOString(),
    author: options.author.trim() || 'Friend',
    tobaccos,
    mixes,
  };
}

const LEAF_TYPES: LeafType[] = ['blonde', 'dark', 'herbal', 'other'];
const PACKINGS: Packing[] = ['mixed', 'layers', 'sections'];
const oneOf = <T>(list: T[], v: unknown): T | undefined => list.find((x) => x === v);
const optionalText = (v: unknown): string | undefined => textOr(v).trim() || undefined;
const tagsIn = (v: unknown): string[] => [
  ...new Set(textsIn(v).map((tag) => tag.trim().toLowerCase())),
];

function sharedSubRatings(v: unknown): SubRatings | undefined {
  if (!isRecord(v)) return undefined;
  const subs: SubRatings = {};
  for (const key of ['taste', 'smoke', 'longevity', 'aroma'] as const) {
    const value = numberIn(v[key], 0, 10);
    if (value) subs[key] = value;
  }
  return Object.keys(subs).length > 0 ? subs : undefined;
}

/** Takes only what a friend can share out of an imported record. The file may contain anything. */
function sharedTobacco(v: unknown): Tobacco | null {
  if (!isRecord(v) || v.deleted) return null;
  const [brand, flavor] = [textOr(v.brand).trim(), textOr(v.flavor).trim()];
  if (!brand || !flavor) return null;
  const barcodes = textsIn(v.barcodes);
  return {
    id: textOr(v.id),
    brand,
    flavor,
    line: optionalText(v.line),
    leafType: oneOf(LEAF_TYPES, v.leafType),
    rating: numberIn(v.rating, 0, 10) ?? 0,
    strength: numberIn(v.strength, 1, 5),
    heatResistance: numberIn(v.heatResistance, 1, 5),
    tags: tagsIn(v.tags),
    notes: textOr(v.notes),
    inStash: v.inStash === true,
    grams: numberIn(v.grams, 0, Number.MAX_SAFE_INTEGER) ?? 0,
    subRatings: sharedSubRatings(v.subRatings),
    barcodes: barcodes.length > 0 ? barcodes : undefined,
    createdAt: textOr(v.createdAt),
    updatedAt: textOr(v.updatedAt),
  };
}

function sharedMix(v: unknown): Mix | null {
  if (!isRecord(v) || v.deleted || !Array.isArray(v.ingredients)) return null;
  const name = textOr(v.name).trim();
  // Ids are the sender's. Here the ingredients are found by name.
  const ingredients = repairIngredients(v.ingredients)
    .map(({ brand, flavor, percentage }) => ({
      brand: brand.trim(),
      flavor: flavor.trim(),
      percentage,
    }))
    .filter((i) => i.brand && i.flavor);
  if (!name || (v.ingredients.length > 0 && ingredients.length === 0)) return null;
  return {
    id: textOr(v.id),
    name,
    ingredients,
    rating: numberIn(v.rating, 0, 10) ?? 0,
    tags: tagsIn(v.tags),
    notes: textOr(v.notes),
    bowl: optionalText(v.bowl),
    pack: optionalText(v.pack),
    coals: optionalText(v.coals),
    packing: oneOf(PACKINGS, v.packing),
    createdBy: optionalText(v.createdBy),
    createdAt: textOr(v.createdAt),
    updatedAt: textOr(v.updatedAt),
  };
}

const present = <T>(x: T | null): x is T => x !== null;

export function parseImportPayload(raw: string): ExportBundle {
  const json: unknown = JSON.parse(raw);
  const parsed = isRecord(json) ? json : {};
  const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
  const tobaccos = list(parsed.tobaccos).map(sharedTobacco).filter(present);
  const mixes = list(parsed.mixes).map(sharedMix).filter(present);

  if (tobaccos.length === 0 && mixes.length === 0) {
    throw new Error('No valid tobaccos or mixes found in JSON.');
  }

  return {
    schemaVersion: 1,
    bundleType: 'shisha-share',
    exportedAt: textOr(parsed.exportedAt, new Date().toISOString()),
    author: optionalText(parsed.author) ?? optionalText(parsed.exportedBy) ?? 'Friend',
    tobaccos,
    mixes,
  };
}

const tobaccoKey = (t: { brand: string; flavor: string; line?: string }): string =>
  `${flavorKey(t.brand, t.flavor)}::${searchKey(t.line ?? '')}`;
const mixKey = (m: { name: string }): string => m.name.trim().toLowerCase();

/** Position of the first record per key */
function indexBy<T extends { deleted?: boolean }>(list: T[], keyOf: (item: T) => string) {
  const index = new Map<string, number>();
  list.forEach((item, i) => {
    if (!item.deleted && !index.has(keyOf(item))) index.set(keyOf(item), i);
  });
  return index;
}

/** The same thing listed twice in one file, e.g. under both of its names: the rated one counts. */
function oncePerKey<T extends { rating: number }>(list: T[], keyOf: (item: T) => string): T[] {
  const byKey = new Map<string, T>();
  for (const item of list) {
    const other = byKey.get(keyOf(item));
    if (!other || (other.rating <= 0 && item.rating > 0)) byKey.set(keyOf(item), item);
  }
  return [...byKey.values()];
}

export function applyImportBundle(
  current: ShishaData,
  bundle: ExportBundle,
  strategy: ImportStrategy,
  authorOverride?: string,
): { next: ShishaData; addedTobaccos: number; updatedTobaccos: number; addedMixes: number; updatedMixes: number } {
  const now = new Date().toISOString();
  const author = (authorOverride ?? bundle.author).trim() || 'Friend';

  const tobaccos: Tobacco[] = current.tobaccos.map((t) => ({
    ...t,
    friendRatings: t.friendRatings ? [...t.friendRatings] : [],
  }));
  const mixes: Mix[] = current.mixes.map((m) => ({
    ...m,
    friendRatings: m.friendRatings ? [...m.friendRatings] : [],
  }));

  let addedTobaccos = 0;
  let updatedTobaccos = 0;
  let addedMixes = 0;
  let updatedMixes = 0;

  const tobaccoIndex = indexBy(tobaccos, tobaccoKey);
  const sharedTobaccos = bundle.tobaccos.map(sharedTobacco).filter(present);
  for (const inc of oncePerKey(sharedTobaccos, tobaccoKey)) {
    const idx = tobaccoIndex.get(tobaccoKey(inc));

    if (idx === undefined) {
      const friendEntry =
        strategy === 'friend-ratings' && inc.rating > 0
          ? [{ author, rating: inc.rating, notes: inc.notes || undefined, importedAt: now }]
          : [];
      tobaccos.push({
        ...inc,
        id: crypto.randomUUID(),
        subRatings: strategy === 'friend-ratings' ? undefined : inc.subRatings,
        rating: strategy === 'friend-ratings' ? 0 : inc.rating,
        notes: strategy === 'friend-ratings' ? '' : inc.notes,
        inStash: false,
        grams: 0,
        friendRatings: friendEntry,
        createdAt: now,
        updatedAt: now,
        deleted: false,
      });
      addedTobaccos += 1;
    } else if (strategy === 'friend-ratings') {
      const existing = tobaccos[idx];
      const filtered = (existing.friendRatings ?? []).filter(
        (r) => r.author.toLowerCase() !== author.toLowerCase(),
      );
      if (inc.rating > 0 || inc.notes) {
        filtered.push({
          author,
          rating: inc.rating,
          notes: inc.notes || undefined,
          importedAt: now,
        });
      }
      tobaccos[idx] = { ...existing, friendRatings: filtered, updatedAt: now };
      updatedTobaccos += 1;
    } else if (strategy === 'merge-overwrite') {
      const existing = tobaccos[idx];
      const next = {
        ...existing,
        rating: inc.rating,
        subRatings: inc.subRatings ?? existing.subRatings,
        // Rated now, so no longer just a wish
        wishlist: inc.rating > 0 ? undefined : existing.wishlist,
        notes: inc.notes,
        strength: inc.strength ?? existing.strength,
        heatResistance: inc.heatResistance ?? existing.heatResistance,
        leafType: inc.leafType ?? existing.leafType,
        tags: Array.from(new Set([...existing.tags, ...inc.tags])),
        updatedAt: now,
      };
      tobaccos[idx] = withRatingHistory(existing, next, now);
      updatedTobaccos += 1;
    }
  }

  const mixIndex = indexBy(mixes, mixKey);
  const sharedMixes = bundle.mixes.map(sharedMix).filter(present);
  for (const { ingredients: named, ...rest } of oncePerKey(sharedMixes, mixKey)) {
    const ingredients = named.map((i) => ({ ...i, tobaccoId: findMatchingTobacco(i, tobaccos)?.id }));
    const inc: Mix = { ...rest, ingredients };
    const idx = mixIndex.get(mixKey(inc));

    if (idx === undefined) {
      mixes.push({
        ...inc,
        id: crypto.randomUUID(),
        rating: strategy === 'friend-ratings' ? 0 : inc.rating,
        createdBy: inc.createdBy || author,
        friendRatings:
          strategy === 'friend-ratings' && inc.rating > 0
            ? [{ author, rating: inc.rating, notes: inc.notes || undefined, importedAt: now }]
            : [],
        createdAt: now,
        updatedAt: now,
        deleted: false,
      });
      addedMixes += 1;
    } else if (strategy === 'friend-ratings') {
      const existing = mixes[idx];
      const filtered = (existing.friendRatings ?? []).filter(
        (r) => r.author.toLowerCase() !== author.toLowerCase(),
      );
      if (inc.rating > 0 || inc.notes) {
        filtered.push({
          author,
          rating: inc.rating,
          notes: inc.notes || undefined,
          importedAt: now,
        });
      }
      mixes[idx] = { ...existing, friendRatings: filtered, updatedAt: now };
      updatedMixes += 1;
    } else if (strategy === 'merge-overwrite') {
      const existing = mixes[idx];
      const next: Mix = {
        ...existing,
        ingredients: inc.ingredients,
        // Belongs to the recipe: these ingredients aren't layered the way the old ones were
        packing: inc.packing,
        rating: inc.rating,
        notes: inc.notes,
        bowl: inc.bowl ?? existing.bowl,
        pack: inc.pack ?? existing.pack,
        coals: inc.coals ?? existing.coals,
        tags: Array.from(new Set([...existing.tags, ...inc.tags])),
        updatedAt: now,
      };
      mixes[idx] = withVersion(existing, next, now, `Imported from ${author}`);
      updatedMixes += 1;
    }
  }

  return {
    next: { ...current, tobaccos, mixes },
    addedTobaccos,
    updatedTobaccos,
    addedMixes,
    updatedMixes,
  };
}
