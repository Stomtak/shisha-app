import { useEffect, useState } from 'react';
import { ChevronRight, Edit3, ListChecks, Plus, Star, Trash2 } from 'lucide-react';
import { visibleRoutine } from '../lib/features';
import { deviceId } from '../lib/gramsSync';
import { useFeatures } from '../store/useFeatures';
import {
  currentStep,
  newlyRung,
  nextUp,
  startRoutine,
} from '../lib/routine';
import { offerUndo, onceOnly } from '../lib/undo';
import { formatSeconds, useTimers } from '../store/useTimerStore';
import { useShishaStore } from '../store/useShishaStore';
import type { Routine } from '../types/shisha';
import { Modal } from './Modal';
import { RoutineEditor } from './RoutineEditor';
import { RoutineRunner } from './RoutineRunner';

const HASH = '#prepare';

/** The big button on the home screen, the list of routines and the routine itself. */
export function PrepareHookah() {
  const { data, deleteRoutine, setRoutineProgress, updateSettings, upsertRoutine } = useShishaStore();
  const on = useFeatures();
  const routines = data.routines.filter((r) => !r.deleted);
  const progress = data.routineState?.progress ?? null;
  const setProgress = setRoutineProgress;
  const [view, setView] = useState<'list' | 'run' | null>(null);
  const [editing, setEditing] = useState<Routine | 'new' | null>(null);
  const [now, setNow] = useState(() => Date.now());

  const saved = progress ? routines.find((r) => r.id === progress.routineId) : undefined;
  const active = saved && visibleRoutine(saved, on);
  const { timers } = useTimers();
  const thisDevice = deviceId();
  const step = active && progress ? currentStep(active, progress, timers, now, thisDevice) : undefined;
  const waiting =
    active && progress && !step ? nextUp(active, progress, timers, now, thisDevice)?.block : undefined;

  // Keep remote-device timer countdowns ticking even when no local timer is running
  const hasRemoteTimer = Boolean(
    progress &&
      Object.entries(progress.runs ?? {}).some(
        ([id, r]) =>
          !progress.rung?.includes(id) &&
          r.endsAt &&
          r.endsAt > now &&
          r.device &&
          r.device !== thisDevice,
      ),
  );
  useEffect(() => {
    if (!hasRemoteTimer) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [hasRemoteTimer]);

  // Remember timers that have rung, also while the routine is hidden
  useEffect(() => {
    if (!progress) return;
    const rung = newlyRung(progress, timers, now, thisDevice);
    if (rung.length > 0) setProgress({ ...progress, rung: [...(progress.rung ?? []), ...rung] });
  }, [progress, timers, now, thisDevice, setProgress]);

  const stepCount = (r: Routine) => {
    const { length } = visibleRoutine(r, on).steps;
    return `${length} ${length === 1 ? 'step' : 'steps'}`;
  };

  // With a single routine there is nothing to choose between
  const preferred =
    routines.find((r) => r.id === data.settings.defaultRoutineId) ??
    (routines.length === 1 ? routines[0] : undefined);

  const run = (routine: Routine) => {
    if (progress?.routineId !== routine.id) setProgress(startRoutine(routine));
    setView('run');
  };
  const open = () => {
    if (active) setView('run');
    else if (preferred) run(preferred);
    else setView('list');
  };

  // The shortcut on the phone's home screen opens the app with #prepare
  useEffect(() => {
    const check = () => {
      if (window.location.hash !== HASH) return;
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
      open();
    };
    check();
    window.addEventListener('hashchange', check);
    return () => window.removeEventListener('hashchange', check);
  });

  return (
    <>
      <div className="flex items-stretch gap-2">
        <button
          type="button"
          onClick={open}
          className="flex min-w-0 flex-1 items-center gap-3 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 text-left hover:bg-amber-500/20"
        >
          <ListChecks className="h-7 w-7 shrink-0 text-amber-300" />
          <span className="min-w-0 flex-1">
            <span className="block text-base font-semibold text-zinc-100">
              {active ? 'Continue preparing' : 'Prepare a hookah'}
            </span>
            <span className="block truncate text-xs text-zinc-300">
              {active
                ? step
                  ? `Next: ${step.label}`
                  : waiting
                    ? `Waiting for ${waiting.step.label}${waiting.seconds === undefined ? '' : `, ${formatSeconds(waiting.seconds)}`}`
                    : 'Everything is done'
                : preferred && routines.length > 1
                  ? preferred.name
                  : `Step by step, with ${on.timers ? 'timers and ' : ''}a pick of what to smoke`}
            </span>
          </span>
          <ChevronRight className="h-5 w-5 shrink-0 text-zinc-400" />
        </button>
        <button
          type="button"
          onClick={() => setView('list')}
          aria-label="My routines"
          className="shrink-0 rounded-2xl border border-zinc-800 px-4 text-zinc-300 hover:bg-zinc-900 hover:text-zinc-100"
        >
          <Edit3 className="h-5 w-5" />
        </button>
      </div>

      {view === 'list' && (
        <Modal
          title="My routines"
          subtitle="Pick one to start. The one with a star starts from the home screen."
          size="sm"
          onClose={() => setView(null)}
        >
          <ul className="space-y-2">
            {routines.map((r) => (
              <li key={r.id} className="flex items-center gap-1 rounded-xl border border-zinc-800 bg-zinc-950/60 p-2">
                <button
                  type="button"
                  onClick={() => run(r)}
                  className="min-w-0 flex-1 rounded-lg px-2 py-1.5 text-left hover:bg-zinc-800"
                >
                  <span className="block break-words text-sm font-semibold text-zinc-100">{r.name}</span>
                  <span className="block text-xs text-zinc-400">
                    {stepCount(r)}
                    {r.id === preferred?.id && ' · default'}
                    {r.id === active?.id && ' · in progress'}
                  </span>
                </button>
                <button
                  type="button"
                  aria-pressed={r.id === preferred?.id}
                  onClick={() =>
                    updateSettings({
                      defaultRoutineId: r.id === data.settings.defaultRoutineId ? '' : r.id,
                    })
                  }
                  aria-label={`Default routine: ${r.name}`}
                  title={r.id === preferred?.id ? 'Default routine' : 'Make this the default'}
                  className="rounded-lg p-2 text-zinc-400 hover:bg-zinc-800 hover:text-amber-300"
                >
                  <Star
                    className={`h-4 w-4 ${r.id === preferred?.id ? 'fill-amber-400 text-amber-400' : ''}`}
                  />
                </button>
                <button
                  type="button"
                  onClick={() => setEditing(r)}
                  aria-label={`Edit ${r.name}`}
                  className="rounded-lg p-2 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
                >
                  <Edit3 className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onceOnly(() => {
                      deleteRoutine(r.id);
                      if (progress?.routineId === r.id) setProgress(null);
                      const kept = progress;
                      offerUndo(`${r.name} deleted`, () => {
                        upsertRoutine(r);
                        if (kept?.routineId === r.id) setProgress(kept);
                      });
                    })
                  }
                  aria-label={`Delete ${r.name}`}
                  className="rounded-lg p-2 text-zinc-400 hover:bg-zinc-800 hover:text-rose-400"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
          <button
            type="button"
            onClick={() => setEditing('new')}
            className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-zinc-700 px-4 py-3 text-sm font-medium text-zinc-300 hover:border-amber-500 hover:text-amber-200"
          >
            <Plus className="h-4 w-4" /> New routine
          </button>
        </Modal>
      )}

      {view === 'run' && active && progress && (
        <RoutineRunner
          routine={active}
          progress={progress}
          onProgress={setProgress}
          onEdit={() => setEditing(saved ?? null)}
          onFinish={() => {
            setProgress(null);
            setView(null);
          }}
          onClose={() => setView(null)}
        />
      )}

      {editing && (
        <RoutineEditor
          routine={editing === 'new' ? undefined : editing}
          onClose={() => setEditing(null)}
        />
      )}
    </>
  );
}
