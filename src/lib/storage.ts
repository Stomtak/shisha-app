import type {
  ExportBundle,
  ImportStrategy,
  Mix,
  ShishaData,
  TimerPreset,
  TimerStep,
  Tobacco,
} from '../types/shisha';
import { createDefaultSettings, createDefaultTimerPresets, createInitialData } from './seed';

const DB_NAME = 'shisha-diary-db';
const STORE_NAME = 'state';
const DATA_KEY = 'shisha-data-v1';
const LS_KEY = 'shisha-diary-data-v1';

function openDb(): Promise<IDBDatabase> {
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

export function normalizeData(input: Partial<ShishaData>): ShishaData {
  const defaultSettings = createDefaultSettings();
  return {
    schemaVersion: 1,
    exportedAt: input.exportedAt,
    exportedBy: input.exportedBy,
    tobaccos: Array.isArray(input.tobaccos) ? input.tobaccos : [],
    mixes: Array.isArray(input.mixes) ? input.mixes : [],
    timerPresets:
      Array.isArray(input.timerPresets) && input.timerPresets.length > 0
        ? normalizeTimerPresets(input.timerPresets)
        : createDefaultTimerPresets(),
    settings: {
      ...defaultSettings,
      ...(input.settings ?? {}),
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

function mergeEntitiesById<T extends { id: string; updatedAt: string }>(
  local: T[],
  remote: T[],
): T[] {
  const map = new Map<string, T>();
  for (const item of local) {
    map.set(item.id, item);
  }
  for (const item of remote) {
    const existing = map.get(item.id);
    if (!existing || item.updatedAt > existing.updatedAt) {
      map.set(item.id, item);
    }
  }
  return Array.from(map.values());
}

/**
 * Last-write-wins entity merge for cloud sync between devices.
 * Preserves local-only cloud credentials while merging diary content.
 */
export function mergeShishaData(local: ShishaData, remote: ShishaData): ShishaData {
  const normalizedRemote = normalizeData(remote);
  const remoteSettingsNewer =
    normalizedRemote.settings.updatedAt > local.settings.updatedAt;

  return {
    schemaVersion: 1,
    tobaccos: mergeEntitiesById<Tobacco>(local.tobaccos, normalizedRemote.tobaccos),
    mixes: mergeEntitiesById<Mix>(local.mixes, normalizedRemote.mixes),
    timerPresets: mergeEntitiesById<TimerPreset>(
      local.timerPresets,
      normalizedRemote.timerPresets,
    ),
    settings: {
      ...(remoteSettingsNewer ? normalizedRemote.settings : local.settings),
      // Never clobber local sync provider credentials from a remote file
      syncProvider: local.settings.syncProvider,
      autoSyncEnabled: local.settings.autoSyncEnabled,
      webdav: local.settings.webdav,
      gdrive: local.settings.gdrive,
    },
  };
}

export function buildExportBundle(
  data: ShishaData,
  options: { includeTobaccos: boolean; includeMixes: boolean; includeStash: boolean; author: string },
): ExportBundle {
  const tobaccos = options.includeTobaccos
    ? data.tobaccos
        .filter((t) => !t.deleted)
        .map((t) => ({
          ...t,
          inStash: options.includeStash ? t.inStash : false,
          grams: options.includeStash ? t.grams : 0,
        }))
    : [];

  const mixes = options.includeMixes ? data.mixes.filter((m) => !m.deleted) : [];

  return {
    schemaVersion: 1,
    bundleType: 'shisha-share',
    exportedAt: new Date().toISOString(),
    author: options.author.trim() || 'Friend',
    tobaccos,
    mixes,
  };
}

export function parseImportPayload(raw: string): ExportBundle {
  const parsed = JSON.parse(raw) as Partial<ExportBundle & ShishaData>;
  const tobaccos = Array.isArray(parsed.tobaccos)
    ? parsed.tobaccos.filter((t) => t && !t.deleted && t.brand && t.flavor)
    : [];
  const mixes = Array.isArray(parsed.mixes)
    ? parsed.mixes.filter((m) => m && !m.deleted && m.name && Array.isArray(m.ingredients))
    : [];

  if (tobaccos.length === 0 && mixes.length === 0) {
    throw new Error('No valid tobaccos or mixes found in JSON.');
  }

  return {
    schemaVersion: 1,
    bundleType: 'shisha-share',
    exportedAt: parsed.exportedAt ?? new Date().toISOString(),
    author: parsed.author ?? parsed.exportedBy ?? 'Friend',
    tobaccos,
    mixes,
  };
}

function tobaccoKey(t: { brand: string; flavor: string; line?: string }): string {
  return `${t.brand.trim().toLowerCase()}::${t.flavor.trim().toLowerCase()}::${(t.line ?? '').trim().toLowerCase()}`;
}

export function applyImportBundle(
  current: ShishaData,
  bundle: ExportBundle,
  strategy: ImportStrategy,
  authorOverride?: string,
): { next: ShishaData; addedTobaccos: number; updatedTobaccos: number; addedMixes: number; updatedMixes: number } {
  const now = new Date().toISOString();
  const author = (authorOverride ?? bundle.author).trim() || 'Friend';

  const tobaccos = current.tobaccos.map((t) => ({
    ...t,
    friendRatings: t.friendRatings ? [...t.friendRatings] : [],
  }));
  const mixes = current.mixes.map((m) => ({
    ...m,
    friendRatings: m.friendRatings ? [...m.friendRatings] : [],
  }));

  let addedTobaccos = 0;
  let updatedTobaccos = 0;
  let addedMixes = 0;
  let updatedMixes = 0;

  for (const inc of bundle.tobaccos) {
    const key = tobaccoKey(inc);
    const idx = tobaccos.findIndex((t) => !t.deleted && tobaccoKey(t) === key);

    if (idx === -1) {
      const friendEntry =
        strategy === 'friend-ratings' && inc.rating > 0
          ? [{ author, rating: inc.rating, notes: inc.notes || undefined, importedAt: now }]
          : [];
      tobaccos.push({
        ...inc,
        id: crypto.randomUUID(),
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
      tobaccos[idx] = {
        ...existing,
        rating: inc.rating,
        notes: inc.notes,
        strength: inc.strength ?? existing.strength,
        heatResistance: inc.heatResistance ?? existing.heatResistance,
        leafType: inc.leafType ?? existing.leafType,
        tags: Array.from(new Set([...existing.tags, ...inc.tags])),
        updatedAt: now,
      };
      updatedTobaccos += 1;
    }
  }

  for (const inc of bundle.mixes) {
    const idx = mixes.findIndex(
      (m) => !m.deleted && m.name.trim().toLowerCase() === inc.name.trim().toLowerCase(),
    );

    if (idx === -1) {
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
      mixes[idx] = {
        ...existing,
        ingredients: inc.ingredients,
        rating: inc.rating,
        notes: inc.notes,
        bowl: inc.bowl ?? existing.bowl,
        pack: inc.pack ?? existing.pack,
        coals: inc.coals ?? existing.coals,
        tags: Array.from(new Set([...existing.tags, ...inc.tags])),
        updatedAt: now,
      };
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
