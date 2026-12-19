import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { alarmEngine } from '../lib/alarm';
import type { TimerCategory, TimerPreset } from '../types/shisha';
import { useShishaStore } from './useShishaStore';

export interface ActiveTimer {
  id: string;
  presetId?: string;
  name: string;
  category: TimerCategory;
  durationSeconds: number;
  remainingSeconds: number;
  endsAt: number | null; // epoch ms when running
  status: 'running' | 'paused' | 'ringing';
  autoRestartOnAck: boolean;
  nextPresetId?: string;
  round: number;
}

interface TimerContextValue {
  timers: ActiveTimer[];
  ringingTimers: ActiveTimer[];
  wakeLockActive: boolean;
  startFromPreset: (preset: TimerPreset) => void;
  startCustom: (name: string, durationSeconds: number, autoRestartOnAck: boolean) => void;
  pauseTimer: (id: string) => void;
  resumeTimer: (id: string) => void;
  acknowledgeTimer: (id: string) => void;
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
  const presetsRef = useRef(data.timerPresets);
  presetsRef.current = data.timerPresets;

  // Tick every 250ms using wall-clock endsAt for drift-free countdowns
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

  // Manage looping alarm sound & vibration
  useEffect(() => {
    if (ringingTimers.length > 0) {
      const title = ringingTimers.map((t) => `${t.name} (Round ${t.round})`).join(', ');
      alarmEngine.startRinging(
        settingsRef.current.alarmTone,
        settingsRef.current.alarmVolume,
        title,
      );
    } else {
      alarmEngine.stopRinging();
    }
  }, [ringingTimers.length]);

  // Manage Screen Wake Lock while any timer is active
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
    const now = Date.now();
    setTimers((prev) => [
      {
        id: crypto.randomUUID(),
        presetId: preset.id,
        name: preset.name,
        category: preset.category,
        durationSeconds: preset.durationSeconds,
        remainingSeconds: preset.durationSeconds,
        endsAt: now + preset.durationSeconds * 1000,
        status: 'running',
        autoRestartOnAck: preset.autoRestartOnAck,
        nextPresetId: preset.nextPresetId,
        round: 1,
      },
      ...prev,
    ]);
  }, []);

  const startCustom = useCallback(
    (name: string, durationSeconds: number, autoRestartOnAck: boolean) => {
      alarmEngine.unlock();
      const dur = Math.max(5, Math.round(durationSeconds));
      const now = Date.now();
      setTimers((prev) => [
        {
          id: crypto.randomUUID(),
          name: name.trim() || 'Custom Timer',
          category: 'custom',
          durationSeconds: dur,
          remainingSeconds: dur,
          endsAt: now + dur * 1000,
          status: 'running',
          autoRestartOnAck,
          round: 1,
        },
        ...prev,
      ]);
    },
    [],
  );

  const pauseTimer = useCallback((id: string) => {
    setTimers((prev) =>
      prev.map((t) => (t.id === id && t.status === 'running' ? { ...t, status: 'paused', endsAt: null } : t)),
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

  const acknowledgeTimer = useCallback((id: string) => {
    alarmEngine.unlock();
    const now = Date.now();
    setTimers((prev) => {
      const target = prev.find((t) => t.id === id);
      if (!target) return prev;

      // Case 1: Repeating timer -> start next round automatically
      if (target.autoRestartOnAck) {
        return prev.map((t) =>
          t.id === id
            ? {
                ...t,
                remainingSeconds: t.durationSeconds,
                endsAt: now + t.durationSeconds * 1000,
                status: 'running',
                round: t.round + 1,
              }
            : t,
        );
      }

      // Case 2: Chained next preset -> transition into next preset
      if (target.nextPresetId) {
        const nextPreset = presetsRef.current.find(
          (p) => !p.deleted && p.id === target.nextPresetId,
        );
        if (nextPreset) {
          return prev.map((t) =>
            t.id === id
              ? {
                  ...t,
                  presetId: nextPreset.id,
                  name: nextPreset.name,
                  category: nextPreset.category,
                  durationSeconds: nextPreset.durationSeconds,
                  remainingSeconds: nextPreset.durationSeconds,
                  endsAt: now + nextPreset.durationSeconds * 1000,
                  status: 'running',
                  autoRestartOnAck: nextPreset.autoRestartOnAck,
                  nextPresetId: nextPreset.nextPresetId,
                  round: 1,
                }
              : t,
          );
        }
      }

      // Case 3: One-shot timer -> remove when acknowledged
      return prev.filter((t) => t.id !== id);
    });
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
        acknowledgeTimer,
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
