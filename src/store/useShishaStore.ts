import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type {
  AppSettings,
  ExportBundle,
  ImportStrategy,
  Mix,
  ShishaData,
  TimerPreset,
  Tobacco,
} from '../types/shisha';
import { createInitialData } from '../lib/seed';
import { applyImportBundle, loadLocalData, saveLocalData } from '../lib/storage';
import { runCloudSync } from '../lib/sync/engine';
import type { SyncStatus } from '../lib/sync/types';

interface ShishaContextValue {
  data: ShishaData;
  loaded: boolean;
  syncStatus: SyncStatus;
  upsertTobacco: (input: Omit<Tobacco, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }) => void;
  deleteTobacco: (id: string) => void;
  toggleTobaccoStash: (id: string) => void;
  adjustTobaccoGrams: (id: string, grams: number) => void;
  upsertMix: (input: Omit<Mix, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }) => void;
  deleteMix: (id: string) => void;
  upsertTimerPreset: (input: Omit<TimerPreset, 'id' | 'updatedAt'> & { id?: string }) => void;
  deleteTimerPreset: (id: string) => void;
  updateSettings: (patch: Partial<AppSettings>) => void;
  importBundle: (
    bundle: ExportBundle,
    strategy: ImportStrategy,
    authorOverride?: string,
  ) => { addedTobaccos: number; updatedTobaccos: number; addedMixes: number; updatedMixes: number };
  syncNow: (interactive?: boolean) => Promise<void>;
  resetData: (withSamples: boolean) => void;
}

const ShishaContext = createContext<ShishaContextValue | null>(null);

export function useShishaStoreState(): ShishaContextValue {
  const [data, setData] = useState<ShishaData>(() => createInitialData(true));
  const [loaded, setLoaded] = useState(false);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>({ state: 'idle' });

  const dataRef = useRef(data);
  dataRef.current = data;
  const syncTimerRef = useRef<number | null>(null);

  useEffect(() => {
    let active = true;
    loadLocalData().then((stored) => {
      if (!active) return;
      setData(stored);
      setLoaded(true);
    });
    return () => {
      active = false;
    };
  }, []);

  const syncNow = useCallback(async (interactive = true) => {
    setSyncStatus((prev) => ({ ...prev, state: 'syncing', error: undefined }));
    try {
      const result = await runCloudSync(dataRef.current, interactive);
      setData(result.merged);
      await saveLocalData(result.merged);
      setSyncStatus({ state: 'ok', lastSyncedAt: result.syncedAt });
    } catch (err) {
      setSyncStatus((prev) => ({
        ...prev,
        state: 'error',
        error: err instanceof Error ? err.message : 'Sync failed',
      }));
    }
  }, []);

  const commit = useCallback(
    (updater: (prev: ShishaData) => ShishaData) => {
      setData((prev) => {
        const next = updater(prev);
        void saveLocalData(next);

        if (next.settings.autoSyncEnabled && next.settings.syncProvider !== 'none') {
          if (syncTimerRef.current !== null) {
            window.clearTimeout(syncTimerRef.current);
          }
          syncTimerRef.current = window.setTimeout(() => {
            void syncNow(false);
          }, 2500);
        }
        return next;
      });
    },
    [syncNow],
  );

  const upsertTobacco: ShishaContextValue['upsertTobacco'] = useCallback(
    (input) => {
      const now = new Date().toISOString();
      commit((prev) => {
        if (input.id) {
          return {
            ...prev,
            tobaccos: prev.tobaccos.map((t) =>
              t.id === input.id ? { ...t, ...input, updatedAt: now, deleted: false } : t,
            ),
          };
        }
        const created: Tobacco = {
          ...input,
          id: crypto.randomUUID(),
          createdAt: now,
          updatedAt: now,
        };
        return { ...prev, tobaccos: [created, ...prev.tobaccos] };
      });
    },
    [commit],
  );

  const deleteTobacco = useCallback(
    (id: string) => {
      const now = new Date().toISOString();
      commit((prev) => ({
        ...prev,
        tobaccos: prev.tobaccos.map((t) =>
          t.id === id ? { ...t, deleted: true, updatedAt: now } : t,
        ),
      }));
    },
    [commit],
  );

  const toggleTobaccoStash = useCallback(
    (id: string) => {
      const now = new Date().toISOString();
      commit((prev) => ({
        ...prev,
        tobaccos: prev.tobaccos.map((t) => {
          if (t.id !== id) return t;
          const nextInStash = !t.inStash;
          return {
            ...t,
            inStash: nextInStash,
            grams: nextInStash ? (t.grams > 0 ? t.grams : 50) : 0,
            updatedAt: now,
          };
        }),
      }));
    },
    [commit],
  );

  const adjustTobaccoGrams = useCallback(
    (id: string, grams: number) => {
      const clamped = Math.max(0, Math.round(grams));
      const now = new Date().toISOString();
      commit((prev) => ({
        ...prev,
        tobaccos: prev.tobaccos.map((t) =>
          t.id === id
            ? { ...t, grams: clamped, inStash: clamped > 0, updatedAt: now }
            : t,
        ),
      }));
    },
    [commit],
  );

  const upsertMix: ShishaContextValue['upsertMix'] = useCallback(
    (input) => {
      const now = new Date().toISOString();
      commit((prev) => {
        if (input.id) {
          return {
            ...prev,
            mixes: prev.mixes.map((m) =>
              m.id === input.id ? { ...m, ...input, updatedAt: now, deleted: false } : m,
            ),
          };
        }
        const created: Mix = {
          ...input,
          id: crypto.randomUUID(),
          createdAt: now,
          updatedAt: now,
        };
        return { ...prev, mixes: [created, ...prev.mixes] };
      });
    },
    [commit],
  );

  const deleteMix = useCallback(
    (id: string) => {
      const now = new Date().toISOString();
      commit((prev) => ({
        ...prev,
        mixes: prev.mixes.map((m) =>
          m.id === id ? { ...m, deleted: true, updatedAt: now } : m,
        ),
      }));
    },
    [commit],
  );

  const upsertTimerPreset: ShishaContextValue['upsertTimerPreset'] = useCallback(
    (input) => {
      const now = new Date().toISOString();
      commit((prev) => {
        if (input.id) {
          return {
            ...prev,
            timerPresets: prev.timerPresets.map((p) =>
              p.id === input.id ? { ...p, ...input, updatedAt: now, deleted: false } : p,
            ),
          };
        }
        const created: TimerPreset = {
          ...input,
          id: crypto.randomUUID(),
          updatedAt: now,
        };
        return { ...prev, timerPresets: [...prev.timerPresets, created] };
      });
    },
    [commit],
  );

  const deleteTimerPreset = useCallback(
    (id: string) => {
      const now = new Date().toISOString();
      commit((prev) => ({
        ...prev,
        timerPresets: prev.timerPresets.map((p) =>
          p.id === id ? { ...p, deleted: true, updatedAt: now } : p,
        ),
      }));
    },
    [commit],
  );

  const updateSettings = useCallback(
    (patch: Partial<AppSettings>) => {
      const now = new Date().toISOString();
      commit((prev) => ({
        ...prev,
        settings: {
          ...prev.settings,
          ...patch,
          webdav: patch.webdav ? { ...prev.settings.webdav!, ...patch.webdav } : prev.settings.webdav,
          gdrive: patch.gdrive ? { ...prev.settings.gdrive!, ...patch.gdrive } : prev.settings.gdrive,
          updatedAt: now,
        },
      }));
    },
    [commit],
  );

  const importBundle: ShishaContextValue['importBundle'] = useCallback(
    (bundle, strategy, authorOverride) => {
      const result = applyImportBundle(dataRef.current, bundle, strategy, authorOverride);
      commit(() => result.next);
      return {
        addedTobaccos: result.addedTobaccos,
        updatedTobaccos: result.updatedTobaccos,
        addedMixes: result.addedMixes,
        updatedMixes: result.updatedMixes,
      };
    },
    [commit],
  );

  const resetData = useCallback(
    (withSamples: boolean) => {
      commit(() => createInitialData(withSamples));
    },
    [commit],
  );

  return {
    data,
    loaded,
    syncStatus,
    upsertTobacco,
    deleteTobacco,
    toggleTobaccoStash,
    adjustTobaccoGrams,
    upsertMix,
    deleteMix,
    upsertTimerPreset,
    deleteTimerPreset,
    updateSettings,
    importBundle,
    syncNow,
    resetData,
  };
}

export { ShishaContext };

export function useShishaStore(): ShishaContextValue {
  const ctx = useContext(ShishaContext);
  if (!ctx) throw new Error('useShishaStore must be used within ShishaContext.Provider');
  return ctx;
}
