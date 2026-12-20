import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { alarmEngine } from '../lib/alarm';
import type { TimerCategory, TimerPreset, TimerStep } from '../types/shisha';
import { useShishaStore } from './useShishaStore';

export interface ActiveTimer {
  id: string;
  presetId?: string;
  name: string;
  category: TimerCategory;
  steps: TimerStep[];
  stepIndex: number;
  durationSeconds: number;
  remainingSeconds: number;
  endsAt: number | null; // epoch ms when running
  status: 'running' | 'paused' | 'ringing';
  round: number;
}

export function getCurrentStep(timer: ActiveTimer): TimerStep {
  return timer.steps[timer.stepIndex] ?? timer.steps[0];
}

export function getNextStep(timer: ActiveTimer): TimerStep | undefined {
  return timer.steps[timer.stepIndex + 1];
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
  skipToNextStep: (id: string) => void;
  dismissTimer: (id: string) => void;
  resetTimer: (id: string) => void;
}

const TimerContext = createContext<TimerContextValue | null>(null);

export function TimerProvider({ children }: { children: React.ReactNode }) {
  const { data } = useShishaStore();
  const [timers, setTimers] = useState<ActiveTimer[]>([]);
  const [wakeLockActive, setWakeLockActive] = useState(false);

  const settingsRef = useRef(data.settings);
  settingsRef.current = data.settings;

  useEffect(() => {
    const id = window.setInterval(() => {
      const now = Date.now();
      setTimers((prev) => {
        let changed = false;
        const next = prev.map((t) => {
          if (t.status !== 'running' || !t.endsAt) return t;
          const rem = Math.max(0, Math.ceil((t.endsAt - now) / 1000));
          if (rem === 0) {
            changed = true;
            return { ...t, remainingSeconds: 0, endsAt: null, status: 'ringing' as const };
          }
          if (rem !== t.remainingSeconds) {
            changed = true;
            return { ...t, remainingSeconds: rem };
          }
          return t;
        });
        return changed ? next : prev;
      });
    }, 250);
    return () => window.clearInterval(id);
  }, []);

  const ringingTimers = timers.filter((t) => t.status === 'ringing');
  const hasActiveTimers = timers.some((t) => t.status === 'running' || t.status === 'ringing');

  useEffect(() => {
    if (ringingTimers.length > 0) {
      const title = ringingTimers
        .map((t) => {
          const step = getCurrentStep(t);
          return `${step.label} (Step ${t.stepIndex + 1}/${t.steps.length}, Round ${t.round})`;
        })
        .join(', ');
      alarmEngine.startRinging(
        settingsRef.current.alarmTone,
        settingsRef.current.alarmVolume,
        title,
      );
    } else {
      alarmEngine.stopRinging();
    }
  }, [ringingTimers.length]);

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
    const steps: TimerStep[] =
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
    const first = steps[0];
    const now = Date.now();
    setTimers((prev) => [
      {
        id: crypto.randomUUID(),
        presetId: preset.id,
        name: preset.name,
        category: preset.category,
        steps,
        stepIndex: 0,
        durationSeconds: first.durationSeconds,
        remainingSeconds: first.durationSeconds,
        endsAt: now + first.durationSeconds * 1000,
        status: 'running',
        round: 1,
      },
      ...prev,
    ]);
  }, []);

  const startCustom = useCallback((name: string, durationSeconds: number, loop: boolean) => {
    alarmEngine.unlock();
    const dur = Math.max(5, Math.round(durationSeconds));
    const label = name.trim() || 'Custom Timer';
    const now = Date.now();
    setTimers((prev) => [
      {
        id: crypto.randomUUID(),
        name: label,
        category: 'custom',
        steps: [{ id: crypto.randomUUID(), label, durationSeconds: dur, loop }],
        stepIndex: 0,
        durationSeconds: dur,
        remainingSeconds: dur,
        endsAt: now + dur * 1000,
        status: 'running',
        round: 1,
      },
      ...prev,
    ]);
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
          ? { ...t, status: 'running', endsAt: now + t.remainingSeconds * 1000 }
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
    alarmEngine.unlock();
    const now = Date.now();
    setTimers((prev) => {
      const target = prev.find((t) => t.id === id);
      if (!target) return prev;
      const step = getCurrentStep(target);

      // Repeat current step if loop is enabled
      if (step.loop) {
        return prev.map((t) =>
          t.id === id
            ? {
                ...t,
                remainingSeconds: step.durationSeconds,
                endsAt: now + step.durationSeconds * 1000,
                status: 'running',
                round: t.round + 1,
              }
            : t,
        );
      }

      // Advance to next step in chain
      const nextStep = getNextStep(target);
      if (nextStep) {
        return prev.map((t) =>
          t.id === id
            ? {
                ...t,
                stepIndex: t.stepIndex + 1,
                durationSeconds: nextStep.durationSeconds,
                remainingSeconds: nextStep.durationSeconds,
                endsAt: now + nextStep.durationSeconds * 1000,
                status: 'running',
                round: 1,
              }
            : t,
        );
      }

      // End of chain -> dismiss
      return prev.filter((t) => t.id !== id);
    });
  }, []);

  const skipToNextStep = useCallback((id: string) => {
    alarmEngine.unlock();
    const now = Date.now();
    setTimers((prev) =>
      prev.map((t) => {
        if (t.id !== id) return t;
        const nextStep = getNextStep(t);
        if (!nextStep) return t;
        return {
          ...t,
          stepIndex: t.stepIndex + 1,
          durationSeconds: nextStep.durationSeconds,
          remainingSeconds: nextStep.durationSeconds,
          endsAt: now + nextStep.durationSeconds * 1000,
          status: 'running',
          round: 1,
        };
      }),
    );
  }, []);

  const dismissTimer = useCallback((id: string) => {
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
        skipToNextStep,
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
