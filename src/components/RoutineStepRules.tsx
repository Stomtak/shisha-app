import { useState } from 'react';
import { ChevronDown, ChevronRight, Lock } from 'lucide-react';
import { possibleWaits } from '../lib/routine';
import type { RoutineStep, RoutineWait } from '../types/shisha';

/** What a step waits for and whether it can be skipped. Folded away, because most steps need neither. */
export function RoutineStepRules({
  step,
  steps,
  timersOn,
  onChange,
}: {
  step: RoutineStep;
  steps: RoutineStep[];
  timersOn: boolean;
  onChange: (patch: Partial<RoutineStep>) => void;
}) {
  const [open, setOpen] = useState(false);
  const waits = step.waitFor ?? [];
  const nameOf = (s: RoutineStep) => s.label.trim() || `Step ${steps.indexOf(s) + 1}`;
  const label = nameOf(step);
  const options = possibleWaits(step, steps);
  const hasTimer = (s: RoutineStep) => timersOn && s.action === 'timer';

  const setWait = (stepId: string, until: RoutineWait['until'] | null) => {
    const others = waits.filter((w) => w.stepId !== stepId);
    onChange({ waitFor: until ? [...others, { stepId, until }] : others });
  };

  const summary = [
    ...steps.flatMap((s) => {
      const wait = waits.find((w) => w.stepId === s.id);
      return wait ? [`${nameOf(s)}${wait.until === 'timer' && hasTimer(s) ? ' (timer)' : ''}`] : [];
    }),
  ].join(', ');
  const Arrow = open ? ChevronDown : ChevronRight;

  return (
    <div className="pl-6">
      <button
        type="button"
        aria-expanded={open}
        aria-label={`Rules for ${label}`}
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-start gap-1.5 rounded-lg py-1 text-left text-xs text-zinc-400 hover:text-zinc-200"
      >
        <Arrow className="mt-px h-3.5 w-3.5 shrink-0" />
        <span className="min-w-0 break-words">
          {summary ? (
            <>
              <Lock className="mr-1 inline h-3 w-3 text-amber-300" />
              Waits for {summary}
            </>
          ) : (
            'Can be done any time'
          )}
          {step.required && ' · can\'t be skipped'}
        </span>
      </button>
      {open && (
        <div className="mt-2 space-y-3 rounded-lg border border-zinc-800 bg-zinc-950 p-3">
          <fieldset>
            <legend className="mb-1.5 text-xs font-medium text-zinc-300">Wait until these are done</legend>
            {options.length === 0 ? (
              <p className="text-xs text-zinc-400">All other steps already wait for this one.</p>
            ) : (
              <ul className="space-y-1.5">
                {options.map((s) => {
                  const wait = waits.find((w) => w.stepId === s.id);
                  return (
                    <li key={s.id}>
                      <label className="flex cursor-pointer items-start gap-2 text-sm text-zinc-200">
                        <input
                          type="checkbox"
                          checked={wait !== undefined}
                          onChange={(e) => setWait(s.id, e.target.checked ? (hasTimer(s) ? 'timer' : 'done') : null)}
                          className="mt-0.5 h-4 w-4 shrink-0 accent-amber-500"
                        />
                        <span className="min-w-0 break-words">{nameOf(s)}</span>
                      </label>
                      {wait && hasTimer(s) && (
                        <select
                          aria-label={`Until when ${label} waits for ${nameOf(s)}`}
                          value={wait.until}
                          onChange={(e) => setWait(s.id, e.target.value as RoutineWait['until'])}
                          className="ml-6 mt-1 rounded-lg border border-zinc-700 bg-zinc-950 px-2 py-1.5 text-xs text-zinc-100 focus:border-amber-500 focus:outline-none"
                        >
                          <option value="timer">until its timer rings</option>
                          <option value="done">only until its timer is started</option>
                        </select>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </fieldset>
          <label className="flex cursor-pointer items-center gap-2 border-t border-zinc-800 pt-3 text-sm text-zinc-200">
            <input
              type="checkbox"
              checked={!step.required}
              onChange={(e) => onChange({ required: e.target.checked ? undefined : true })}
              className="h-4 w-4 accent-amber-500"
            />
            Can be skipped
          </label>
        </div>
      )}
    </div>
  );
}
