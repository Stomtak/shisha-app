import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useReducer,
  useRef,
  useState,
} from 'react';
import { alarmEngine } from '../lib/alarm';
import { stepsAfter } from '../lib/timerChain';
import { offerUndo } from '../lib/undo';
import type { ActiveTimer, TimerPreset, TimerStep } from '../types/shisha';
import { useShishaStore } from './useShishaStore';

export type { ActiveTimer };

const ACTIVE_TIMERS_KEY = 'shisha-active-timers-v1';

const DOUBLE_CLICK_MS = 450;

/** How many steps back can be taken. Each one is stored inside the next. */
const MAX_UNDO = 5;

const limitUndo = (t: ActiveTimer, depth: number): ActiveTimer => {
  if (!t.undo) return t;
  if (depth <= 0) return { ...t, undo: undefined };
  return {
    ...t,
    undo: { ...t.undo, before: t.undo.before.map((b) => limitUndo(b, depth - 1)) },
  };
};

export function reconcileTimersAt(timers: ActiveTimer[], now: number): ActiveTimer[] {
  let changed = false;
  const next = timers.map((t) => {
    if (t.status !== 'running' || !t.endsAt) return t;
    const rem = Math.max(0, Math.ceil((t.endsAt - now) / 1000));
    if (rem === 0) {
      changed = true;
      return {
        ...t,
        remainingSeconds: 0,
        finishedAt: t.endsAt,
        endsAt: null,
        status: 'ringing' as const,
      };
    }
    if (rem !== t.remainingSeconds) {
      changed = true;
      return { ...t, remainingSeconds: rem };
    }
    return t;
  });
  return changed ? next : timers;
}

export function loadPersistedTimers(now = Date.now()): ActiveTimer[] {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(ACTIVE_TIMERS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const valid = parsed.filter(
      (t): t is ActiveTimer =>
        Boolean(t && typeof t.id === 'string' && t.step && typeof t.step.label === 'string'),
    );
    return reconcileTimersAt(
      valid.map((t) => (t.chain && !Array.isArray(t.chain) ? { ...t, chain: undefined } : t)),
      now,
    );
  } catch {
    return [];
  }
}

function savePersistedTimers(timers: ActiveTimer[]): void {
  try {
    if (typeof localStorage === 'undefined') return;
    if (timers.length === 0) {
      localStorage.removeItem(ACTIVE_TIMERS_KEY);
    } else {
      localStorage.setItem(ACTIVE_TIMERS_KEY, JSON.stringify(timers));
    }
  } catch {
    // Ignore storage quota errors
  }
}

function makeActive(
  step: TimerStep,
  run: Pick<ActiveTimer, 'presetName' | 'chain' | 'runId' | 'rounds'>,
  now: number,
): ActiveTimer {
  const dur = Math.max(5, Math.round(step.durationSeconds));
  return {
    ...run,
    id: crypto.randomUUID(),
    step,
    durationSeconds: dur,
    remainingSeconds: dur,
    endsAt: now + dur * 1000,
    finishedAt: null,
    status: 'running',
    round: run.rounds?.[step.id] ?? 1,
    spawnedBranches: false,
  };
}

/** Starts the first steps of a chain. */
export function startChain(chain: TimerStep[], now: number, presetName?: string): ActiveTimer[] {
  const rounds = Object.fromEntries(chain.map((step) => [step.id, 1]));
  const run = { presetName, chain, runId: crypto.randomUUID(), rounds };
  return chain.map((step) => makeActive(step, run, now));
}

/** The steps that start once this timer is confirmed, not counting its own repeat. */
export function upcomingSteps(timer: ActiveTimer): TimerStep[] {
  // A repeating timer starts its next steps only after the first round
  if (timer.spawnedBranches) return [];
  if (timer.step.loop) return timer.step.nextSteps ?? [];
  return stepsAfter(timer.step, timer.chain ?? [timer.step]);
}

/** True when confirming this timer starts another step or round. */
export function hasFollowUp(timer: ActiveTimer): boolean {
  return timer.step.loop || upcomingSteps(timer).length > 0;
}

/** Ringing first, then in progress, then the one that ends soonest, paused ones last. */
export function timerOrder(t: ActiveTimer): number {
  if (t.status === 'ringing') return -2;
  if (t.status === 'in_progress') return -1;
  return t.status === 'running' ? t.remainingSeconds : Infinity;
}

/** The earlier step this timer goes back to, if any. */
export function backStep(timer: ActiveTimer): TimerStep | undefined {
  if (timer.step.loop || !timer.step.backTo) return undefined;
  return upcomingSteps(timer).find((s) => s.id === timer.step.backTo);
}

export function doneLabel(timer: ActiveTimer): string {
  const back = backStep(timer);
  const next = upcomingSteps(timer).filter((s) => s !== back);
  const parts: string[] = [];
  if (timer.step.loop) parts.push(`round ${timer.round + 1}`);
  if (back) parts.push(`back to ${back.label}`);
  if (next.length === 1) parts.push(`start ${next[0].label}`);
  if (next.length > 1) parts.push(`start ${next.length} timers`);
  return parts.length > 0 ? `Done, ${parts.join(' and ')}` : 'Done';
}

function advance(timers: ActiveTimer[], target: ActiveTimer, repeat: boolean, now: number) {
  const starting = upcomingSteps(target);
  const sameRun = (t: ActiveTimer) => t.runId !== undefined && t.runId === target.runId;

  const rounds = { ...(target.rounds ?? { [target.step.id]: target.round }) };
  for (const step of starting) rounds[step.id] = (rounds[step.id] ?? 0) + 1;
  if (repeat) rounds[target.step.id] = target.round + 1;

  const run = {
    presetName: target.presetName,
    chain: target.chain,
    runId: target.runId ?? crypto.randomUUID(),
    rounds,
  };
  // A step that comes round again restarts its timer. Otherwise an endless chain
  // would add one more copy of every repeating step in each round.
  const replaced = timers.filter(
    (t) => t.id !== target.id && sameRun(t) && starting.some((step) => step.id === t.step.id),
  );
  const undo = {
    group: crypto.randomUUID(),
    before: [target, ...replaced].map((t) => limitUndo(t, MAX_UNDO - 1)),
  };
  const started = starting.map((step) => ({ ...makeActive(step, run, now), undo }));

  return timers.flatMap((t): ActiveTimer[] => {
    if (t.id === target.id) {
      if (!repeat) return started;
      const { inProgressSince: _ips, ...rest } = t;
      const again: ActiveTimer = {
        ...rest,
        ...run,
        remainingSeconds: t.durationSeconds,
        endsAt: now + t.durationSeconds * 1000,
        finishedAt: null,
        status: 'running',
        round: t.round + 1,
        spawnedBranches: t.spawnedBranches || started.length > 0,
        undo,
      };
      return [again, ...started];
    }
    if (!sameRun(t)) return [t];
    if (replaced.includes(t)) return [];
    return [{ ...t, rounds }];
  });
}

/** Moves a timer to the between-step before starting what comes next. */
export function markInProgressAt(timers: ActiveTimer[], id: string, now: number): ActiveTimer[] {
  const target = timers.find((t) => t.id === id);
  if (!target || target.status === 'in_progress' || !hasFollowUp(target)) return timers;
  // Early in-progress can revert to the running/paused clock; silencing a ringing alarm should not re-ring on undo.
  const undo =
    target.status === 'ringing'
      ? target.undo
      : { group: crypto.randomUUID(), before: [limitUndo(target, MAX_UNDO - 1)] };
  return timers.map((t) =>
    t.id === id
      ? {
          ...t,
          remainingSeconds: 0,
          endsAt: null,
          finishedAt: t.finishedAt ?? now,
          inProgressSince: now,
          status: 'in_progress' as const,
          undo,
        }
      : t,
  );
}

/** "Done", also before the time is up. */
export function acknowledgeAt(timers: ActiveTimer[], id: string, now: number): ActiveTimer[] {
  const target = timers.find((t) => t.id === id);
  if (!target) return timers;
  return advance(timers, target, target.step.loop, now);
}

/** Takes back the "Done" that started this timer, with everything that followed from it. */
export function revertAt(timers: ActiveTimer[], id: string, now: number): ActiveTimer[] {
  const from = timers.find((t) => t.id === id);
  if (!from?.undo) return timers;
  const { group, before } = from.undo;
  const [target] = before;
  const cameFrom = (t: ActiveTimer): boolean =>
    t.undo !== undefined && (t.undo.group === group || t.undo.before.some(cameFrom));

  const at = timers.findIndex(cameFrom);
  const kept = timers
    .filter((t) => !cameFrom(t))
    .map((t) => {
      if (t.runId === undefined || t.runId !== from.runId || !t.rounds) return t;
      // The steps that never happened don't count as rounds
      return { ...t, rounds: { ...t.rounds, ...target.rounds } };
    });
  const index = timers.slice(0, at).filter((t) => !cameFrom(t)).length;
  // Their clocks went on, so one that has ended since then rings
  return reconcileTimersAt([...kept.slice(0, index), ...before, ...kept.slice(index)], now);
}

/** "Next" on a timer that has not finished yet. */
export function skipAheadAt(timers: ActiveTimer[], id: string, now: number): ActiveTimer[] {
  const target = timers.find((t) => t.id === id);
  if (!target || upcomingSteps(target).length === 0) return timers;
  return advance(timers, target, false, now);
}

/** Copies steps under new ids. Links back to an earlier step point to the copy. */
export function cloneSteps(steps: TimerStep[]): TimerStep[] {
  const newIds = new Map<string, string>();
  const collect = (list: TimerStep[]) => {
    for (const s of list) {
      newIds.set(s.id, crypto.randomUUID());
      collect(s.nextSteps ?? []);
    }
  };
  collect(steps);
  const copy = (list: TimerStep[]): TimerStep[] =>
    list.map((s) => ({
      ...s,
      id: newIds.get(s.id)!,
      backTo: s.backTo && newIds.get(s.backTo),
      ...(s.nextSteps ? { nextSteps: copy(s.nextSteps) } : {}),
    }));
  return copy(steps);
}

interface TimerContextValue {
  timers: ActiveTimer[];
  ringingTimers: ActiveTimer[];
  inProgressTimers: ActiveTimer[];
  wakeLockActive: boolean;
  startFromPreset: (preset: Pick<TimerPreset, 'name' | 'steps'> & Partial<TimerPreset>) => string;
  /** Removes everything one start of a preset has running. */
  stopRun: (runId: string) => void;
  stopAll: () => void;
  startCustom: (name: string, durationSeconds: number, loop: boolean) => void;
  pauseTimer: (id: string) => void;
  resumeTimer: (id: string) => void;
  adjustTimerSeconds: (id: string, deltaSeconds: number) => void;
  markInProgress: (id: string) => void;
  acknowledgeTimer: (id: string) => void;
  /** Goes back to the step before this timer. Only for timers with `undo`. */
  revertTimer: (id: string) => void;
  triggerNextSteps: (id: string) => void;
  dismissTimer: (id: string) => void;
  resetTimer: (id: string) => void;
}

const TimerContext = createContext<TimerContextValue | null>(null);

export function TimerProvider({ children }: { children: React.ReactNode }) {
  const { data, setActiveTimersState } = useShishaStore();
  const [timers, setTimers] = useState<ActiveTimer[]>(() => loadPersistedTimers());
  const [wakeLockActive, setWakeLockActive] = useState(false);

  const settingsRef = useRef(data.settings);
  settingsRef.current = data.settings;
  const timersRef = useRef(timers);
  timersRef.current = timers;
  const lastSyncedAtRef = useRef<string | undefined>(undefined);

  const updateAndSync = useCallback(
    (updater: (prev: ActiveTimer[]) => ActiveTimer[]) => {
      const next = updater(timersRef.current);
      if (next === timersRef.current) return;
      timersRef.current = next;
      setTimers(next);
      savePersistedTimers(next);
      const ts = new Date().toISOString();
      lastSyncedAtRef.current = ts;
      setActiveTimersState(next, ts);
    },
    [setActiveTimersState],
  );

  // Persist active timers to localStorage whenever list structure or status changes
  const persistenceKey = timers
    .map(
      (t) =>
        `${t.id}:${t.status}:${t.endsAt ?? ''}:${t.finishedAt ?? ''}:${t.inProgressSince ?? ''}:${t.round}:${t.remainingSeconds}:${t.spawnedBranches}`,
    )
    .join('|');

  useEffect(() => {
    savePersistedTimers(timersRef.current);
  }, [persistenceKey]);

  // Reconcile immediately on interval, visibility return, and window focus
  useEffect(() => {
    const syncNow = () => {
      const now = Date.now();
      setTimers((prev) => reconcileTimersAt(prev, now));
    };

    const id = window.setInterval(syncNow, 250);
    const onVis = () => {
      if (document.visibilityState === 'visible') {
        syncNow();
      } else {
        savePersistedTimers(timersRef.current);
      }
    };
    const onPageHide = () => savePersistedTimers(timersRef.current);

    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('focus', syncNow);
    window.addEventListener('pagehide', onPageHide);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('focus', syncNow);
      window.removeEventListener('pagehide', onPageHide);
    };
  }, []);

  const ringingTimers = timers.filter((t) => t.status === 'ringing');
  const inProgressTimers = timers.filter((t) => t.status === 'in_progress');
  const hasActiveTimers = timers.some(
    (t) => t.status === 'running' || t.status === 'ringing' || t.status === 'in_progress',
  );

  // Done and Stop silence everything at once, then whatever still rings starts again
  const [ringRestarts, restartRinging] = useReducer((n: number) => n + 1, 0);

  // Apply timer state changes pulled from another device via cloud sync
  const syncedTimersAt = data.activeTimersState?.updatedAt;
  useEffect(() => {
    const remote = data.activeTimersState;
    if (!remote || !remote.updatedAt) return;
    if (lastSyncedAtRef.current && remote.updatedAt <= lastSyncedAtRef.current) return;
    lastSyncedAtRef.current = remote.updatedAt;
    const reconciled = reconcileTimersAt(remote.timers, Date.now());
    alarmEngine.stopRinging();
    timersRef.current = reconciled;
    setTimers(reconciled);
    savePersistedTimers(reconciled);
    restartRinging();
  }, [syncedTimersAt]);
  const ringingRef = useRef(ringingTimers);
  ringingRef.current = ringingTimers;
  const ringingKey = ringingTimers.map((t) => `${t.id}:${t.round}`).join('|');

  useEffect(() => {
    if (!ringingKey) {
      alarmEngine.stopRinging();
      return undefined;
    }
    const ringing = ringingRef.current;
    const { alarmTone, alarmVolume, speakAlarms, speechLanguage } = settingsRef.current;
    alarmEngine.startRinging({
      tones: ringing.map((t) => t.step.tone ?? alarmTone),
      volume: alarmVolume,
      title: ringing.map((t) => `${t.step.label} (Round ${t.round})`).join(', '),
      speech: speakAlarms
        ? { text: ringing.map((t) => t.step.label).join('. '), language: speechLanguage }
        : undefined,
    });
    const unlockOnGesture = () => alarmEngine.unlock();
    window.addEventListener('pointerdown', unlockOnGesture, { once: true });
    return () => {
      window.removeEventListener('pointerdown', unlockOnGesture);
      alarmEngine.stopRinging();
    };
  }, [ringingKey, ringRestarts]);

  // Have the user's own sound decoded before the first alarm needs it
  useEffect(() => void alarmEngine.loadCustomSound(), []);

  useEffect(() => {
    let active = true;
    const syncWakeLock = async () => {
      if (hasActiveTimers && data.settings.keepScreenAwake) {
        const ok = await alarmEngine.acquireWakeLock();
        if (active) setWakeLockActive(ok);
      } else {
        await alarmEngine.releaseWakeLock();
        if (active) setWakeLockActive(false);
      }
    };
    void syncWakeLock();

    const onVis = () => {
      if (document.visibilityState === 'visible') void syncWakeLock();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      active = false;
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [hasActiveTimers, data.settings.keepScreenAwake]);

  const startFromPreset: TimerContextValue['startFromPreset'] = useCallback(
    (preset) => {
      alarmEngine.unlock();
      const roots: TimerStep[] =
        preset.steps && preset.steps.length > 0
          ? preset.steps
          : [
              {
                id: crypto.randomUUID(),
                label: preset.name,
                durationSeconds: Math.max(5, preset.durationSeconds ?? 15 * 60),
                loop: Boolean(preset.autoRestartOnAck),
              },
            ];
      const now = Date.now();
      const spawned = startChain(roots, now, preset.name);
      updateAndSync((prev) => [...spawned, ...prev]);
      return spawned[0]?.runId ?? '';
    },
    [updateAndSync],
  );

  const stopAll = useCallback(() => {
    alarmEngine.stopRinging();
    updateAndSync(() => []);
  }, [updateAndSync]);

  const stopRun = useCallback(
    (runId: string) => {
      alarmEngine.stopRinging();
      updateAndSync((prev) => prev.filter((t) => t.runId !== runId));
      restartRinging();
    },
    [updateAndSync],
  );

  const startCustom = useCallback(
    (name: string, durationSeconds: number, loop: boolean) => {
      alarmEngine.unlock();
      const step: TimerStep = {
        id: crypto.randomUUID(),
        label: name.trim() || 'Custom Timer',
        durationSeconds: Math.max(5, Math.round(durationSeconds)),
        loop,
      };
      const spawned = startChain([step], Date.now());
      updateAndSync((prev) => [...spawned, ...prev]);
    },
    [updateAndSync],
  );

  const pauseTimer = useCallback(
    (id: string) => {
      updateAndSync((prev) =>
        prev.map((t) =>
          t.id === id && t.status === 'running' ? { ...t, status: 'paused', endsAt: null } : t,
        ),
      );
    },
    [updateAndSync],
  );

  const resumeTimer = useCallback(
    (id: string) => {
      alarmEngine.unlock();
      const now = Date.now();
      updateAndSync((prev) =>
        prev.map((t) =>
          t.id === id && t.status === 'paused'
            ? { ...t, status: 'running', endsAt: now + t.remainingSeconds * 1000, finishedAt: null }
            : t,
        ),
      );
    },
    [updateAndSync],
  );

  const adjustTimerSeconds = useCallback(
    (id: string, deltaSeconds: number) => {
      const now = Date.now();
      updateAndSync((prev) =>
        prev.map((t) => {
          if (t.id !== id || t.status === 'ringing' || t.status === 'in_progress') return t;
          const nextRemaining = Math.max(5, t.remainingSeconds + deltaSeconds);
          const nextDuration = Math.max(t.durationSeconds, nextRemaining);
          return {
            ...t,
            durationSeconds: nextDuration,
            remainingSeconds: nextRemaining,
            endsAt: t.status === 'running' ? now + nextRemaining * 1000 : null,
          };
        }),
      );
    },
    [updateAndSync],
  );

  /** Brings a finished or removed timer back. Its clock went on in the meantime. */
  const putBack = useCallback(
    (timer: ActiveTimer) =>
      updateAndSync((prev) =>
        prev.some((t) => t.id === timer.id) ? prev : reconcileTimersAt([timer, ...prev], Date.now()),
      ),
    [updateAndSync],
  );

  const lastClickRef = useRef(-Infinity);
  /** The next timer slides under the pointer. The second half of a double click must not hit it. */
  const isDoubleClick = () => {
    const now = performance.now();
    if (now - lastClickRef.current < DOUBLE_CLICK_MS) return true;
    lastClickRef.current = now;
    return false;
  };

  const markInProgress = useCallback(
    (id: string) => {
      if (isDoubleClick()) return;
      const now = Date.now();
      alarmEngine.stopRinging();
      alarmEngine.unlock();
      updateAndSync((prev) => markInProgressAt(prev, id, now));
      restartRinging();
    },
    [updateAndSync],
  );

  const acknowledgeTimer = useCallback(
    (id: string) => {
      const now = Date.now();
      const target = timersRef.current.find((t) => t.id === id);
      if (isDoubleClick()) return;

      alarmEngine.stopRinging();
      alarmEngine.unlock();
      updateAndSync((prev) => acknowledgeAt(prev, id, now));
      restartRinging();
      // Nothing follows that could carry the way back
      if (target && !target.step.loop && upcomingSteps(target).length === 0) {
        offerUndo(`${target.step.label} done`, () => putBack(target));
      }
    },
    [updateAndSync, putBack],
  );

  const revertTimer = useCallback(
    (id: string) => {
      alarmEngine.stopRinging();
      alarmEngine.unlock();
      const now = Date.now();
      updateAndSync((prev) => revertAt(prev, id, now));
      restartRinging();
    },
    [updateAndSync],
  );

  const triggerNextSteps = useCallback(
    (id: string) => {
      alarmEngine.unlock();
      const now = Date.now();
      updateAndSync((prev) => skipAheadAt(prev, id, now));
    },
    [updateAndSync],
  );

  const dismissTimer = useCallback(
    (id: string) => {
      if (isDoubleClick()) return;
      const target = timersRef.current.find((t) => t.id === id);
      alarmEngine.stopRinging();
      updateAndSync((prev) => prev.filter((t) => t.id !== id));
      restartRinging();
      if (target) offerUndo(`${target.step.label} stopped`, () => putBack(target));
    },
    [updateAndSync, putBack],
  );

  const resetTimer = useCallback(
    (id: string) => {
      alarmEngine.unlock();
      const now = Date.now();
      updateAndSync((prev) =>
        prev.map((t) => {
          if (t.id !== id) return t;
          const { inProgressSince: _ips, ...rest } = t;
          return {
            ...rest,
            remainingSeconds: t.durationSeconds,
            endsAt: now + t.durationSeconds * 1000,
            finishedAt: null,
            status: 'running',
          };
        }),
      );
    },
    [updateAndSync],
  );

  return (
    <TimerContext.Provider
      value={{
        timers,
        ringingTimers,
        inProgressTimers,
        wakeLockActive,
        startFromPreset,
        stopRun,
        stopAll,
        startCustom,
        pauseTimer,
        resumeTimer,
        adjustTimerSeconds,
        markInProgress,
        acknowledgeTimer,
        revertTimer,
        triggerNextSteps,
        dismissTimer,
        resetTimer,
      }}
    >
      {children}
    </TimerContext.Provider>
  );
}

export function useTimers(): TimerContextValue {
  const ctx = useContext(TimerContext);
  if (!ctx) throw new Error('useTimers must be used within TimerProvider');
  return ctx;
}

export function useTimerClock(active: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [active]);
  return now;
}

export function formatSeconds(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(clamped / 3600);
  const mins = Math.floor((clamped % 3600) / 60);
  const secs = clamped % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function countTreeSteps(steps: TimerStep[]): number {
  let total = 0;
  for (const s of steps) {
    total += 1 + (s.nextSteps ? countTreeSteps(s.nextSteps) : 0);
  }
  return total;
}
