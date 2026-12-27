import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type {
  ActiveTimer,
  PhotoMark,
  SmokeSession,
  AppSettings,
  ExportBundle,
  ImportStrategy,
  Mix,
  Routine,
  RoutineProgress,
  ShishaData,
  TimerPreset,
  Tobacco,
} from '../types/shisha';
import { clearPhotos, notePhotoEdit, photoEdits, preparePhotos, storePhoto } from '../lib/blobStore';
import { deviceId, stampGrams } from '../lib/gramsSync';
import { loadProgress, saveProgress } from '../lib/routine';
import { touchSettings } from '../lib/settingsMerge';
import { duelResult } from '../lib/duels';
import { withRatingHistory, withVersion } from '../lib/history';
import { createInitialData, UNTOUCHED } from '../lib/seed';
import { removeSession, saveSession, type SessionInput } from '../lib/sessions';
import { applyImportBundle, loadLocalData, mergeShishaData, saveLocalData } from '../lib/storage';
import { runCloudSync } from '../lib/sync/engine';
import { builtInClientId, googleTokenRemainingMs } from '../lib/sync/gdrive';
import { photosInFile, readPhotos, syncPhotos } from '../lib/sync/photos';
import { isLocalFileSyncSupported } from '../lib/sync/localfile';
import type { SyncStatus } from '../lib/sync/types';

export type NewTobacco = Omit<Tobacco, 'id' | 'createdAt' | 'updatedAt'>;

interface ShishaContextValue {
  data: ShishaData;
  loaded: boolean;
  syncStatus: SyncStatus;
  /** Adds or updates. Returns the id. A changed rating is kept in the rating history. */
  upsertTobacco: (input: NewTobacco & { id?: string }) => string;
  /** Changes a few fields, e.g. { pinned: true } */
  patchTobacco: (id: string, patch: Partial<Tobacco>) => void;
  addTobaccos: (list: NewTobacco[]) => void;
  recordDuel: (winnerId: string, loserId: string) => void;
  /** Adds (or with negative numbers takes) grams. Returns what really changed, so it can be undone. */
  changeGrams: (deltas: Record<string, number>) => Record<string, number>;
  deleteTobacco: (id: string) => void;
  toggleTobaccoStash: (id: string) => void;
  adjustTobaccoGrams: (id: string, grams: number) => void;
  /** Changed ingredients or packing keep the previous version, with an optional note. */
  upsertMix: (
    input: Omit<Mix, 'id' | 'createdAt' | 'updatedAt'> & { id?: string },
    changeNote?: string,
  ) => void;
  patchMix: (id: string, patch: Partial<Mix>) => void;
  deleteMix: (id: string) => void;
  upsertTimerPreset: (input: Omit<TimerPreset, 'id' | 'updatedAt'> & { id?: string }) => string;
  deleteTimerPreset: (id: string) => void;
  /** With `deduct` the grams are taken out of the stash. Editing first gives back the old ones. */
  upsertSession: (input: SessionInput, deduct: boolean) => string;
  /** Changes a few fields that have nothing to do with the stash, e.g. the rating. */
  patchSession: (
    id: string,
    patch: Partial<Pick<SmokeSession, 'smokedAt' | 'packed' | 'running' | 'minutes' | 'coalSets' | 'rating' | 'notes'>>,
  ) => void;
  /** Gives the grams back to the stash. */
  deleteSession: (id: string) => void;
  upsertRoutine: (input: Pick<Routine, 'name' | 'steps'> & { id?: string }) => void;
  deleteRoutine: (id: string) => void;
  setRoutineProgress: (progress: RoutineProgress | null) => void;
  setActiveTimersState: (timers: ActiveTimer[], updatedAt?: string) => void;
  updateSettings: (patch: Partial<AppSettings>) => void;
  importBundle: (
    bundle: ExportBundle,
    strategy: ImportStrategy,
    authorOverride?: string,
  ) => { addedTobaccos: number; updatedTobaccos: number; addedMixes: number; updatedMixes: number };
  syncNow: (interactive?: boolean) => Promise<void>;
  /** Adds the changes from a sync file the user loaded by hand. */
  mergeSyncFile: (remote: ShishaData) => Promise<void>;
  /** Saves or removes (null) the photo of a tobacco. */
  setTobaccoPhoto: (id: string, photo: Blob | null) => Promise<void>;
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
      // Migrate any legacy local-only routine progress into synced ShishaData
      let initial = stored;
      if (!stored.routineState) {
        const legacy = loadProgress();
        if (legacy) {
          initial = {
            ...stored,
            routineState: { progress: legacy, updatedAt: new Date(legacy.startedAt).toISOString() },
          };
          void saveLocalData(initial);
        }
      } else {
        saveProgress(stored.routineState.progress);
      }
      setData(initial);
      setLoaded(true);
      // Photos stay after a delete so that Undo can bring them back, and go on the next start
      for (const t of stored.tobaccos) {
        if (t.deleted) void storePhoto(t.id, null, '').catch(() => undefined);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const syncingRef = useRef(false);
  const syncAgainRef = useRef(false);

  const syncNow = useCallback(async (interactive = true) => {
    if (syncingRef.current) {
      syncAgainRef.current = true;
      return;
    }
    syncingRef.current = true;
    setSyncStatus((prev) => ({ ...prev, state: 'syncing', error: undefined }));
    try {
      do {
        syncAgainRef.current = false;
        const result = await runCloudSync(dataRef.current, interactive, {
          // Something may have been saved while the sync was running
          onMerged: (merged) =>
            setData((prev) => {
              const next = mergeShishaData(prev, merged);
              saveProgress(next.routineState?.progress ?? null);
              void saveLocalData(next);
              return next;
            }),
          onPhotos: (done, total) =>
            setSyncStatus((prev) => ({ ...prev, photoProgress: { done, total } })),
        });
        setSyncStatus({
          state: 'ok',
          lastSyncedAt: result.syncedAt,
          photoNote: result.photoNote,
        });
        // Let React hand the merged data to dataRef before another round
        await new Promise((resolve) => window.setTimeout(resolve, 50));
      } while (syncAgainRef.current);
    } catch (err) {
      setSyncStatus((prev) => ({
        ...prev,
        photoProgress: undefined,
        photoNote: undefined,
        state: 'error',
        error: err instanceof Error ? err.message : 'Sync failed',
      }));
    } finally {
      syncingRef.current = false;
    }
  }, []);

  const mergeSyncFile = useCallback(async (remote: ShishaData) => {
    const edits = new Map(photoEdits);
    const { tobaccos } = mergeShishaData(dataRef.current, remote);
    setData((prev) => {
      const next = mergeShishaData(prev, remote);
      void saveLocalData(next);
      return next;
    });
    await syncPhotos(tobaccos, photosInFile(readPhotos(remote)), { edits, clean: false });
  }, []);

  const commit = useCallback(
    (updater: (prev: ShishaData) => ShishaData) => {
      setData((prev) => {
        const next = stampGrams(prev, updater(prev), deviceId());
        void saveLocalData(next);

        const { autoSyncEnabled, syncProvider } = next.settings;
        const byHand = syncProvider === 'localfile' && !isLocalFileSyncSupported();
        if (autoSyncEnabled && syncProvider !== 'none' && !byHand) {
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

  /** Doesn't count as an edit of the tobacco, so it can't win over a newer rating elsewhere. */
  const markPhotos = useCallback(
    (marks: Map<string, PhotoMark>) =>
      commit((prev) => ({
        ...prev,
        tobaccos: prev.tobaccos.map((t) => {
          const photo = marks.get(t.id);
          return photo ? { ...t, photo } : t;
        }),
      })),
    [commit],
  );

  const setTobaccoPhoto = useCallback(
    async (id: string, photo: Blob | null) => {
      const photoId = photo ? crypto.randomUUID() : '';
      notePhotoEdit(id);
      await storePhoto(id, photo, photoId);
      markPhotos(new Map([[id, { id: photoId, at: new Date().toISOString() }]]));
      // Again once the mark is in place, for a sync that started in between
      window.setTimeout(() => notePhotoEdit(id), 200);
    },
    [markPhotos],
  );

  // Photos from older versions: make them smaller and let them sync
  useEffect(() => {
    if (!loaded) return;
    void preparePhotos()
      .then((found) => {
        const marks = new Map<string, PhotoMark>();
        for (const t of dataRef.current.tobaccos) {
          const id = found.get(t.id);
          if (id && !t.photo && !t.deleted) marks.set(t.id, { id, at: UNTOUCHED });
        }
        if (marks.size > 0) markPhotos(marks);
      })
      .catch(() => undefined);
  }, [loaded, markPhotos]);

  const upsertTobacco: ShishaContextValue['upsertTobacco'] = useCallback(
    (input) => {
      const now = new Date().toISOString();
      const id = input.id ?? crypto.randomUUID();
      commit((prev) => {
        if (input.id) {
          return {
            ...prev,
            tobaccos: prev.tobaccos.map((t) =>
              t.id === id
                ? withRatingHistory(t, { ...t, ...input, id, updatedAt: now, deleted: false }, now)
                : t,
            ),
          };
        }
        const created: Tobacco = {
          ...input,
          id,
          createdAt: now,
          updatedAt: now,
        };
        return { ...prev, tobaccos: [created, ...prev.tobaccos] };
      });
      return id;
    },
    [commit],
  );

  const patchTobacco = useCallback(
    (id: string, patch: Partial<Tobacco>) => {
      const now = new Date().toISOString();
      commit((prev) => ({
        ...prev,
        tobaccos: prev.tobaccos.map((t) =>
          t.id === id ? withRatingHistory(t, { ...t, ...patch, id, updatedAt: now }, now) : t,
        ),
      }));
    },
    [commit],
  );

  const addTobaccos = useCallback(
    (list: NewTobacco[]) => {
      const now = new Date().toISOString();
      const created = list.map((t) => ({
        ...t,
        id: crypto.randomUUID(),
        createdAt: now,
        updatedAt: now,
      }));
      commit((prev) => ({ ...prev, tobaccos: [...created, ...prev.tobaccos] }));
    },
    [commit],
  );

  const recordDuel = useCallback(
    (winnerId: string, loserId: string) => {
      const now = new Date().toISOString();
      commit((prev) => {
        const winner = prev.tobaccos.find((t) => t.id === winnerId);
        const loser = prev.tobaccos.find((t) => t.id === loserId);
        if (!winner || !loser) return prev;
        const scores = duelResult(winner, loser);
        return {
          ...prev,
          tobaccos: prev.tobaccos.map((t) => {
            if (t.id !== winnerId && t.id !== loserId) return t;
            return {
              ...t,
              duelScore: t.id === winnerId ? scores.winner : scores.loser,
              duelCount: (t.duelCount ?? 0) + 1,
              updatedAt: now,
            };
          }),
        };
      });
    },
    [commit],
  );

  const changeGrams = useCallback(
    (deltas: Record<string, number>) => {
      const now = new Date().toISOString();
      const applied: Record<string, number> = {};
      for (const t of dataRef.current.tobaccos) {
        const delta = deltas[t.id];
        if (delta) applied[t.id] = Math.max(0, Math.round(t.grams + delta)) - t.grams;
      }
      commit((prev) => ({
        ...prev,
        tobaccos: prev.tobaccos.map((t) => {
          if (!applied[t.id]) return t;
          const grams = Math.max(0, t.grams + applied[t.id]);
          return {
            ...t,
            grams,
            inStash: grams > 0,
            wishlist: grams > 0 ? false : t.wishlist,
            updatedAt: now,
          };
        }),
      }));
      return applied;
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
            // Something in the stash is no longer just a wish
            wishlist: nextInStash ? false : t.wishlist,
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
            ? {
                ...t,
                grams: clamped,
                inStash: clamped > 0,
                wishlist: clamped > 0 ? false : t.wishlist,
                updatedAt: now,
              }
            : t,
        ),
      }));
    },
    [commit],
  );

  const upsertMix: ShishaContextValue['upsertMix'] = useCallback(
    (input, changeNote) => {
      const now = new Date().toISOString();
      commit((prev) => {
        if (input.id) {
          return {
            ...prev,
            mixes: prev.mixes.map((m) =>
              m.id === input.id
                ? withVersion(m, { ...m, ...input, id: m.id, updatedAt: now, deleted: false }, now, changeNote)
                : m,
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

  const patchMix = useCallback(
    (id: string, patch: Partial<Mix>) => {
      const now = new Date().toISOString();
      commit((prev) => ({
        ...prev,
        mixes: prev.mixes.map((m) => (m.id === id ? { ...m, ...patch, id, updatedAt: now } : m)),
      }));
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
      const id = input.id ?? crypto.randomUUID();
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
          id,
          updatedAt: now,
        };
        return { ...prev, timerPresets: [...prev.timerPresets, created] };
      });
      return id;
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

  const upsertSession = useCallback(
    (input: SessionInput, deduct: boolean) => {
      const now = new Date().toISOString();
      const id = input.id ?? crypto.randomUUID();
      commit((prev) => saveSession(prev, { ...input, id }, deduct, now));
      return id;
    },
    [commit],
  );

  const patchSession: ShishaContextValue['patchSession'] = useCallback(
    (id, patch) => {
      const now = new Date().toISOString();
      commit((prev) => ({
        ...prev,
        sessions: prev.sessions.map((s) => (s.id === id ? { ...s, ...patch, updatedAt: now } : s)),
      }));
    },
    [commit],
  );

  const deleteSession = useCallback(
    (id: string) => {
      const now = new Date().toISOString();
      commit((prev) => removeSession(prev, id, now));
    },
    [commit],
  );

  const upsertRoutine = useCallback(
    ({ id, name, steps }: Pick<Routine, 'name' | 'steps'> & { id?: string }) => {
      const saved: Routine = {
        id: id ?? crypto.randomUUID(),
        name,
        steps,
        updatedAt: new Date().toISOString(),
      };
      commit((prev) => ({
        ...prev,
        routines: prev.routines.some((r) => r.id === saved.id)
          ? prev.routines.map((r) => (r.id === saved.id ? saved : r))
          : [...prev.routines, saved],
      }));
    },
    [commit],
  );

  const deleteRoutine = useCallback(
    (id: string) => {
      const now = new Date().toISOString();
      commit((prev) => ({
        ...prev,
        routines: prev.routines.map((r) => (r.id === id ? { ...r, deleted: true, updatedAt: now } : r)),
      }));
    },
    [commit],
  );

  const updateSettings = useCallback(
    (patch: Partial<AppSettings>) => {
      const now = new Date().toISOString();
      commit((prev) => ({
        ...prev,
        settings: touchSettings(
          prev.settings,
          {
            ...prev.settings,
            ...patch,
            webdav: patch.webdav ? { ...prev.settings.webdav!, ...patch.webdav } : prev.settings.webdav,
            gdrive: patch.gdrive ? { ...prev.settings.gdrive!, ...patch.gdrive } : prev.settings.gdrive,
          },
          Object.keys(patch),
          now,
        ),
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

  const setRoutineProgress = useCallback(
    (progress: RoutineProgress | null) => {
      saveProgress(progress);
      const updatedAt = new Date().toISOString();
      commit((prev) => ({
        ...prev,
        routineState: { progress, updatedAt },
      }));
    },
    [commit],
  );

  const setActiveTimersState = useCallback(
    (timers: ActiveTimer[], updatedAt = new Date().toISOString()) => {
      const stripped = timers.map(({ undo: _undo, ...t }) => t);
      commit((prev) => ({
        ...prev,
        activeTimersState: { timers: stripped, updatedAt },
      }));
    },
    [commit],
  );

  // Pull live timer/routine updates from other devices while a session, timer, or routine is active
  const hasLiveActivity = Boolean(
    data.routineState?.progress ||
      (data.activeTimersState?.timers.length ?? 0) > 0 ||
      data.sessions.some((s) => !s.deleted && s.running),
  );
  useEffect(() => {
    if (!loaded) return;
    const { autoSyncEnabled, syncProvider, gdrive } = data.settings;
    if (!autoSyncEnabled || syncProvider === 'none') return;
    if (syncProvider === 'localfile' && !isLocalFileSyncSupported()) return;

    const canBackgroundSync = () => {
      if (document.visibilityState !== 'visible') return false;
      if (syncProvider === 'gdrive') {
        const clientId = gdrive?.clientId.trim() || builtInClientId();
        return googleTokenRemainingMs(clientId) > 0;
      }
      return true;
    };

    const pullQuietly = () => {
      if (canBackgroundSync()) void syncNow(false);
    };

    const onVis = () => {
      if (document.visibilityState === 'visible') pullQuietly();
    };
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('focus', pullQuietly);

    const pollId = hasLiveActivity ? window.setInterval(pullQuietly, 15_000) : null;
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('focus', pullQuietly);
      if (pollId !== null) window.clearInterval(pollId);
    };
  }, [
    loaded,
    hasLiveActivity,
    data.settings.autoSyncEnabled,
    data.settings.syncProvider,
    data.settings.gdrive?.clientId,
    syncNow,
  ]);

  const resetData = useCallback(
    (withSamples: boolean) => {
      saveProgress(null);
      commit(() => createInitialData(withSamples));
      void clearPhotos().catch(() => undefined);
    },
    [commit],
  );

  return {
    data,
    loaded,
    syncStatus,
    upsertTobacco,
    patchTobacco,
    addTobaccos,
    recordDuel,
    changeGrams,
    deleteTobacco,
    toggleTobaccoStash,
    adjustTobaccoGrams,
    upsertMix,
    patchMix,
    deleteMix,
    upsertTimerPreset,
    deleteTimerPreset,
    upsertSession,
    patchSession,
    deleteSession,
    upsertRoutine,
    deleteRoutine,
    setRoutineProgress,
    setActiveTimersState,
    updateSettings,
    importBundle,
    syncNow,
    mergeSyncFile,
    setTobaccoPhoto,
    resetData,
  };
}

export { ShishaContext };

export function useShishaStore(): ShishaContextValue {
  const ctx = useContext(ShishaContext);
  if (!ctx) throw new Error('useShishaStore must be used within ShishaContext.Provider');
  return ctx;
}
