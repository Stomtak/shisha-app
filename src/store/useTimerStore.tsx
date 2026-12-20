import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { alarmEngine } from '../lib/alarm';
import type { TimerPreset, TimerStep } from '../types/shisha';
import { useShishaStore } from './useShishaStore';

const ACTIVE_TIMERS_KEY = 'shisha-active-timers-v1';

export interface ActiveTimer {
  id: string;
  presetName?: string;
  step: TimerStep;
  durationSeconds: number;
  remainingSeconds: number;
  endsAt: number | null; // epoch ms when running
  finishedAt?: number | null; // epoch ms when it reached 0
  status: 'running' | 'paused' | 'ringing';
  round: number;
  spawnedBranches: boolean;
}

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
    return reconcileTimersAt(valid, now);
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

function makeActiveFromStep(step: TimerStep, presetName?: string, now = Date.now()): ActiveTimer {
  const dur = Math.max(5, Math.round(step.durationSeconds));
  return {
    id: crypto.randomUUID(),
    presetName,
    step,
    durationSeconds: dur,
    remainingSeconds: dur,
    endsAt: now + dur * 1000,
    finishedAt: null,
    status: 'running',
    round: 1,
    spawnedBranches: false,
  };
}

interface TimerContextValue {
  timers: ActiveTimer[];
  ringingTimers: ActiveTimer[];
  wakeLockActive: boolean;
  startFromPreset: (preset: TimerPreset) => void;
  startCustom: (name: string, durationSeconds: number, loop: boolean) => void;
  pauseTimer: (id: string) => void;
  resumeTimer: (id: string) => void;
  adjustTimerSeconds: (id: string, deltaSeconds: number) => void;
  acknowledgeTimer: (id: string) => void;
  triggerNextSteps: (id: string) => void;
  dismissTimer: (id: string) => void;
  resetTimer: (id: string) => void;
}

const TimerContext = createContext<TimerContextValue | null>(null);

export function TimerProvider({ children }: { children: React.ReactNode }) {
  const { data } = useShishaStore();
  const [timers, setTimers] = useState<ActiveTimer[]>(() => loadPersistedTimers());
  const [wakeLockActive, setWakeLockActive] = useState(false);

  const settingsRef = useRef(data.settings);
  settingsRef.current = data.settings;
  const timersRef = useRef(timers);
  timersRef.current = timers;

  // Persist active timers to localStorage whenever list structure or status changes
  const persistenceKey = timers
    .map((t) => `${t.id}:${t.status}:${t.endsAt ?? ''}:${t.finishedAt ?? ''}:${t.round}:${t.remainingSeconds}:${t.spawnedBranches}`)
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
  const hasActiveTimers = timers.some((t) => t.status === 'running' || t.status === 'ringing');

  useEffect(() => {
    if (ringingTimers.length > 0) {
      const title = ringingTimers
        .map((t) => `${t.step.label} (Round ${t.round})`)
        .join(', ');
      alarmEngine.startRinging(
        settingsRef.current.alarmTone,
        settingsRef.current.alarmVolume,
        title,
      );
      const unlockOnGesture = () => alarmEngine.unlock();
      window.addEventListener('pointerdown', unlockOnGesture, { once: true });
      return () => {
        window.removeEventListener('pointerdown', unlockOnGesture);
      };
    }
    alarmEngine.stopRinging();
    return undefined;
  }, [ringingTimers.length]);

  useEffect(() => () => alarmEngine.stopRinging(), []);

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

  const startFromPreset = useCallback((preset: TimerPreset) => {
    alarmEngine.unlock();
    const roots: TimerStep[] =
      preset.steps && preset.steps.length > 0
        ? preset.steps
        : [
            {
              id: `${preset.id}-s1`,
              label: preset.name,
              durationSeconds: Math.max(5, preset.durationSeconds ?? 15 * 60),
              loop: Boolean(preset.autoRestartOnAck),
            },
          ];
    const now = Date.now();
    const spawned = roots.map((step) => makeActiveFromStep(step, preset.name, now));
    setTimers((prev) => [...spawned, ...prev]);
  }, []);

  const startCustom = useCallback((name: string, durationSeconds: number, loop: boolean) => {
    alarmEngine.unlock();
    const step: TimerStep = {
      id: crypto.randomUUID(),
      label: name.trim() || 'Custom Timer',
      durationSeconds: Math.max(5, Math.round(durationSeconds)),
      loop,
    };
    setTimers((prev) => [makeActiveFromStep(step), ...prev]);
  }, []);

  const pauseTimer = useCallback((id: string) => {
    setTimers((prev) =>
      prev.map((t) =>
        t.id === id && t.status === 'running' ? { ...t, status: 'paused', endsAt: null } : t,
      ),
    );
  }, []);

  const resumeTimer = useCallback((id: string) => {
    alarmEngine.unlock();
    const now = Date.now();
    setTimers((prev) =>
      prev.map((t) =>
        t.id === id && t.status === 'paused'
          ? { ...t, status: 'running', endsAt: now + t.remainingSeconds * 1000, finishedAt: null }
          : t,
      ),
    );
  }, []);

  const adjustTimerSeconds = useCallback((id: string, deltaSeconds: number) => {
    const now = Date.now();
    setTimers((prev) =>
      prev.map((t) => {
        if (t.id !== id || t.status === 'ringing') return t;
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
  }, []);

  const acknowledgeTimer = useCallback((id: string) => {
    alarmEngine.stopRinging();
    alarmEngine.unlock();
    const now = Date.now();
    setTimers((prev) => {
      const idx = prev.findIndex((t) => t.id === id);
      if (idx === -1) return prev;
      const target = prev[idx];
      const children = target.step.nextSteps ?? [];
      const spawned =
        !target.spawnedBranches && children.length > 0
          ? children.map((child) => makeActiveFromStep(child, target.presetName, now))
          : [];

      const nextList = [...prev];
      if (target.step.loop) {
        nextList[idx] = {
          ...target,
          remainingSeconds: target.durationSeconds,
          endsAt: now + target.durationSeconds * 1000,
          finishedAt: null,
          status: 'running',
          round: target.round + 1,
          spawnedBranches: target.spawnedBranches || spawned.length > 0,
        };
        if (spawned.length > 0) {
          nextList.splice(idx + 1, 0, ...spawned);
        }
      } else {
        nextList.splice(idx, 1, ...spawned);
      }
      return nextList;
    });
  }, []);

  const triggerNextSteps = useCallback((id: string) => {
    alarmEngine.unlock();
    const now = Date.now();
    setTimers((prev) => {
      const idx = prev.findIndex((t) => t.id === id);
      if (idx === -1) return prev;
      const target = prev[idx];
      const children = target.step.nextSteps ?? [];
      if (children.length === 0) return prev;
      const spawned = children.map((child) => makeActiveFromStep(child, target.presetName, now));
      const nextList = [...prev];
      nextList.splice(idx, 1, ...spawned);
      return nextList;
    });
  }, []);

  const dismissTimer = useCallback((id: string) => {
    alarmEngine.stopRinging();
    setTimers((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const resetTimer = useCallback((id: string) => {
    alarmEngine.unlock();
    const now = Date.now();
    setTimers((prev) =>
      prev.map((t) =>
        t.id === id
          ? {
              ...t,
              remainingSeconds: t.durationSeconds,
              endsAt: now + t.durationSeconds * 1000,
              finishedAt: null,
              status: 'running',
            }
          : t,
      ),
    );
  }, []);

  return (
    <TimerContext.Provider
      value={{
        timers,
        ringingTimers,
        wakeLockActive,
        startFromPreset,
        startCustom,
        pauseTimer,
        resumeTimer,
        adjustTimerSeconds,
        acknowledgeTimer,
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
