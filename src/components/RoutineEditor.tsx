import { useId, useState } from 'react';
import { ChevronDown, ChevronUp, Plus, Timer, Trash2 } from 'lucide-react';
import { useFeatures } from '../store/useFeatures';
import { ROUTINE_ACTIONS } from '../lib/routine';
import { useShishaStore } from '../store/useShishaStore';
import type { Routine, RoutineAction, RoutineStep } from '../types/shisha';
import { Modal } from './Modal';
import { RoutineStepRules } from './RoutineStepRules';

const FIELD =
  'w-full min-w-0 rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-amber-500 focus:outline-none';
const ICON =
  'rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100 disabled:opacity-30 disabled:hover:bg-transparent';

const newStep = (action: RoutineAction = 'check'): RoutineStep => ({
  id: crypto.randomUUID(),
  label: '',
  action,
});

const NEW_TIMER = 'new';
const MAX_MINUTES = 240;

/** A timer made while editing. It becomes a real one when the routine is saved. */
interface TimerDraft {
  minutes: string;
  loop: boolean;
}

export function RoutineEditor({ routine, onClose }: { routine?: Routine; onClose: () => void }) {
  const formId = useId();
  const { data, upsertRoutine, upsertTimerPreset } = useShishaStore();
  const on = useFeatures();
  const actions = ROUTINE_ACTIONS.filter(
    (a) => (on.timers || a.id !== 'timer') && (on.sessions || a.id !== 'session'),
  );
  const presets = data.timerPresets.filter((p) => !p.deleted);
  const [name, setName] = useState(routine?.name ?? '');
  const [steps, setSteps] = useState<RoutineStep[]>(() =>
    routine && routine.steps.length > 0 ? routine.steps : [newStep()],
  );

  const [drafts, setDrafts] = useState<Record<string, TimerDraft>>({});

  const change = (id: string, patch: Partial<RoutineStep>) =>
    setSteps((all) => all.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  // Steps of a part that is turned off stay in the routine, they are only not shown
  const shown = steps.filter((s) => on.sessions || s.action !== 'session');
  const move = (from: number, by: number) => {
    const [step, other] = [shown[from], shown[from + by]];
    setSteps((all) => all.map((s) => (s === step ? other : s === other ? step : s)));
  };

  const pickTimer = (step: RoutineStep, value: string) => {
    change(step.id, { timerId: value === NEW_TIMER ? undefined : value });
    setDrafts(({ [step.id]: _old, ...rest }) =>
      value === NEW_TIMER ? { ...rest, [step.id]: { minutes: '', loop: false } } : rest,
    );
  };

  const addTimer = () => {
    const step = newStep('timer');
    setSteps((all) => [...all, step]);
    setDrafts((all) => ({ ...all, [step.id]: { minutes: '', loop: false } }));
  };

  /** Creates the timer drafted for this step, if there is one. */
  const withTimer = (step: RoutineStep): RoutineStep => {
    const draft = step.action === 'timer' ? drafts[step.id] : undefined;
    if (!draft) return step;
    const timerId = upsertTimerPreset({
      name: step.label,
      steps: [
        {
          id: crypto.randomUUID(),
          label: step.label,
          durationSeconds: Math.max(5, Math.round(Number(draft.minutes) * 60)),
          loop: draft.loop,
        },
      ],
    });
    return { ...step, timerId };
  };

  return (
    <Modal
      title={routine ? 'Edit routine' : 'New routine'}
      subtitle="The steps you go through every time. Those that don't wait can be done in any order."
      onClose={onClose}
      footer={
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-zinc-700 px-4 py-2 text-sm font-medium text-zinc-300 hover:bg-zinc-800"
          >
            Cancel
          </button>
          <button
            type="submit"
            form={formId}
            className="rounded-lg bg-amber-500 px-4 py-2 text-sm font-semibold text-zinc-950 hover:bg-amber-400"
          >
            Save routine
          </button>
        </div>
      }
    >
      <form
        id={formId}
        onSubmit={(e) => {
          e.preventDefault();
          const named = steps
            .map((s) => ({ ...s, label: s.label.trim() }))
            .filter((s) => s.label !== '');
          // Nobody waits for a step that is gone
          const cleaned = named.map((s) => {
            const waitFor = s.waitFor?.filter((w) => named.some((x) => x.id === w.stepId));
            return { ...s, waitFor: waitFor?.length ? waitFor : undefined };
          });
          if (!name.trim() || cleaned.length === 0) return;
          upsertRoutine({ id: routine?.id, name: name.trim(), steps: cleaned.map(withTimer) });
          onClose();
        }}
        className="space-y-4"
      >
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-zinc-400">Name</span>
          <input
            required
            maxLength={60}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Friday evening"
            className={FIELD}
          />
        </label>

        <ol className="space-y-2">
          {shown.map((step, i) => {
            const label = step.label.trim() || `step ${i + 1}`;
            return (
              <li key={step.id} className="space-y-2 rounded-xl border border-zinc-800 bg-zinc-950/60 p-3">
                <div className="flex items-center gap-1.5">
                  <span className="w-5 shrink-0 text-sm font-semibold tabular-nums text-zinc-400">
                    {i + 1}
                  </span>
                  <input
                    required
                    maxLength={120}
                    aria-label={`Step ${i + 1}`}
                    value={step.label}
                    onChange={(e) => change(step.id, { label: e.target.value })}
                    placeholder="What to do"
                    className={FIELD}
                  />
                  <button type="button" disabled={i === 0} onClick={() => move(i, -1)} aria-label={`Move ${label} up`} className={ICON}>
                    <ChevronUp className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    disabled={i === shown.length - 1}
                    onClick={() => move(i, 1)}
                    aria-label={`Move ${label} down`}
                    className={ICON}
                  >
                    <ChevronDown className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    disabled={shown.length === 1}
                    onClick={() => setSteps((all) => all.filter((s) => s.id !== step.id))}
                    aria-label={`Remove ${label}`}
                    className={ICON}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
                <div className="grid grid-cols-1 gap-2 pl-6 sm:grid-cols-2">
                  <select
                    aria-label={`What ${label} does`}
                    // A timer step is only checked off while timers are off, and stays a timer step
                    value={step.action === 'timer' && !on.timers ? 'check' : step.action}
                    onChange={(e) => {
                      const action = e.target.value as RoutineAction;
                      change(step.id, {
                        action,
                        timerId: action === 'timer' ? (step.timerId ?? presets[0]?.id) : undefined,
                      });
                    }}
                    className={FIELD}
                  >
                    {actions.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.label}
                      </option>
                    ))}
                  </select>
                  {on.timers && step.action === 'timer' && (
                    <select
                      required
                      aria-label={`Timer for ${label}`}
                      value={
                        drafts[step.id]
                          ? NEW_TIMER
                          : presets.some((p) => p.id === step.timerId)
                            ? step.timerId
                            : ''
                      }
                      onChange={(e) => pickTimer(step, e.target.value)}
                      className={FIELD}
                    >
                      <option value="">Pick a timer</option>
                      <option value={NEW_TIMER}>New timer</option>
                      {presets.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  )}
                  {on.timers && step.action === 'timer' && drafts[step.id] && (
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-zinc-300 sm:col-span-2">
                      <label className="flex items-center gap-2">
                        <input
                          type="number"
                          inputMode="decimal"
                          required
                          min={0.1}
                          max={MAX_MINUTES}
                          step="any"
                          aria-label={`Minutes for ${label}`}
                          value={drafts[step.id].minutes}
                          onChange={(e) =>
                            setDrafts((all) => ({
                              ...all,
                              [step.id]: { ...all[step.id], minutes: e.target.value },
                            }))
                          }
                          placeholder="15"
                          className="w-24 rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-right text-sm text-zinc-100 focus:border-amber-500 focus:outline-none"
                        />
                        minutes
                      </label>
                      <label className="flex cursor-pointer items-center gap-2">
                        <input
                          type="checkbox"
                          checked={drafts[step.id].loop}
                          onChange={(e) =>
                            setDrafts((all) => ({
                              ...all,
                              [step.id]: { ...all[step.id], loop: e.target.checked },
                            }))
                          }
                          className="h-4 w-4 accent-amber-500"
                        />
                        Repeat until I stop it
                      </label>
                    </div>
                  )}
                </div>
                <RoutineStepRules
                  step={step}
                  steps={shown}
                  timersOn={on.timers}
                  onChange={(patch) => change(step.id, patch)}
                />
              </li>
            );
          })}
        </ol>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setSteps((all) => [...all, newStep()])}
            className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-zinc-700 px-3 py-2 text-xs font-medium text-zinc-300 hover:border-amber-500 hover:text-amber-200"
          >
            <Plus className="h-3.5 w-3.5" /> Add a step
          </button>
          {on.timers && (
            <button
              type="button"
              onClick={addTimer}
              className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-zinc-700 px-3 py-2 text-xs font-medium text-zinc-300 hover:border-amber-500 hover:text-amber-200"
            >
              <Timer className="h-3.5 w-3.5" /> Add a timer
            </button>
          )}
        </div>
      </form>
    </Modal>
  );
}
