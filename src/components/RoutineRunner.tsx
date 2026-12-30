import { useEffect, useState } from 'react';
import { ArrowLeft, Check, CheckCircle2, Circle, Dices, Edit3, Flame, Lock, Play, SkipForward } from 'lucide-react';
import { deviceId } from '../lib/gramsSync';
import {
  blocksOf,
  currentStep,
  finishStep,
  nextUp,
  openSteps,
  packedBowls,
  previousStep,
  reopenStep,
  type Block,
  type RoutineProgress,
} from '../lib/routine';
import { nameOfPick } from '../lib/smokeSearch';
import { onceOnly } from '../lib/undo';
import { useShishaStore } from '../store/useShishaStore';
import { useFeatures } from '../store/useFeatures';
import { formatSeconds, useTimers } from '../store/useTimerStore';
import type { Routine } from '../types/shisha';
import { Modal } from './Modal';
import { RoutineBowls } from './RoutineBowls';
import { RoutinePack } from './RoutinePack';
import { RunningSessions } from './RunningSessions';
import { SessionModal } from './SessionModal';
import { SuggestModal } from './SuggestModal';

const BIG =
  'inline-flex w-full items-center justify-center gap-2 rounded-2xl px-4 py-4 text-base font-semibold';
const PRIMARY = `${BIG} bg-amber-500 text-zinc-950 hover:bg-amber-400`;
const QUIET =
  'inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium text-zinc-300 hover:bg-zinc-800';

const blockText = ({ step, seconds }: Block) =>
  seconds === undefined ? `After: ${step.label}` : `${step.label}: ${formatSeconds(seconds)} left`;

/** Leads through one routine, a single step at a time. Steps that don't wait can be done in any order. */
export function RoutineRunner({
  routine,
  progress,
  onProgress,
  onEdit,
  onFinish,
  onClose,
}: {
  routine: Routine;
  progress: RoutineProgress;
  onProgress: (progress: RoutineProgress) => void;
  onEdit: () => void;
  /** Done or given up: forget the progress */
  onFinish: () => void;
  /** Only hides it, the routine can be continued later */
  onClose: () => void;
}) {
  const { data } = useShishaStore();
  const { timers, startFromPreset } = useTimers();
  const sessionsOn = useFeatures().sessions;
  const [open, setOpen] = useState<'gamba' | 'session' | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const thisDevice = deviceId();

  const hasRemoteTimer = Object.entries(progress.runs ?? {}).some(
    ([id, r]) =>
      !progress.rung?.includes(id) &&
      r.endsAt &&
      r.endsAt > nowMs &&
      r.device &&
      r.device !== thisDevice,
  );
  useEffect(() => {
    if (!hasRemoteTimer) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [hasRemoteTimer]);

  const step = currentStep(routine, progress, timers, nowMs, thisDevice);
  const left = openSteps(routine, progress);
  const waiting = step ? undefined : nextUp(routine, progress, timers, nowMs, thisDevice)?.step;
  const handledCount = routine.steps.length - left.length;
  const before = previousStep(routine, progress);
  const finish = (how: 'done' | 'skipped' = 'done') => {
    if (step) onProgress(finishStep(progress, step.id, how));
  };

  const bowls = packedBowls(progress);
  const pickName = [...(progress.bowls ?? []).map((b) => b.pick), progress.pick ?? '']
    .map((pick) => nameOfPick(pick, data))
    .filter(Boolean)
    .join(', ');
  const preset =
    step?.action === 'timer'
      ? data.timerPresets.find((p) => p.id === step.timerId && !p.deleted)
      : undefined;

  return (
    <>
      <Modal
        title={routine.name}
        subtitle={left.length > 0 ? `${handledCount} of ${routine.steps.length} done` : undefined}
        size="sm"
        onClose={onClose}
        footer={
          left.length > 0 && (
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                disabled={!before}
                onClick={() => before && onProgress(reopenStep(progress, before.id))}
                className={`${QUIET} disabled:opacity-30`}
              >
                <ArrowLeft className="h-4 w-4" /> Back
              </button>
              <button type="button" onClick={onEdit} className={QUIET}>
                <Edit3 className="h-4 w-4" /> Edit
              </button>
              <button
                type="button"
                disabled={!step || step.required}
                title={step?.required ? 'This step can\'t be skipped' : undefined}
                onClick={() => onceOnly(() => finish('skipped'))}
                className={`${QUIET} disabled:opacity-30`}
              >
                Skip <SkipForward className="h-4 w-4" />
              </button>
            </div>
          )
        }
      >
        <div
          role="progressbar"
          aria-label="Routine progress"
          aria-valuemin={0}
          aria-valuemax={routine.steps.length}
          aria-valuenow={handledCount}
          className="h-1.5 overflow-hidden rounded-full bg-zinc-800"
        >
          <div
            className="h-full bg-amber-500 transition-all"
            style={{ width: `${(handledCount / Math.max(1, routine.steps.length)) * 100}%` }}
          />
        </div>

        <div aria-live="polite" className={`text-center ${
            step?.action === 'pack' || (step?.action === 'session' && bowls.length > 1) ? 'py-4' : 'py-8'
          }`}>
          <h3 className="break-words text-2xl font-bold text-zinc-100">
            {step ? step.label : waiting ? 'Nothing to do right now' : 'Ready. Enjoy!'}
          </h3>
          {pickName && (
            <p className="mt-2 text-sm text-zinc-300">
              Smoking: <span className="font-semibold text-amber-300">{pickName}</span>
            </p>
          )}
        </div>

        <div className="space-y-2">
          {waiting && (
            <div className="space-y-3">
              <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-4 text-center">
                <p className="break-words text-sm text-zinc-300">
                  Next: <span className="font-semibold text-zinc-100">{waiting.label}</span>
                </p>
                <ul className="mt-2 space-y-1">
                  {blocksOf(waiting, routine, progress, timers, nowMs, thisDevice).map((b) => (
                    <li key={b.step.id} className="text-sm text-amber-300">
                      <Lock className="mr-1.5 inline h-3.5 w-3.5" />
                      {blockText(b)}
                    </li>
                  ))}
                </ul>
              </div>
              <button
                type="button"
                onClick={() =>
                  onProgress({ ...progress, forced: [...(progress.forced ?? []), waiting.id], focus: waiting.id })
                }
                className={`${QUIET} w-full justify-center`}
              >
                Don&apos;t wait, do it now
              </button>
            </div>
          )}
          {left.length === 0 && (
            <button type="button" onClick={() => onceOnly(onFinish)} className={PRIMARY}>
              <Check className="h-5 w-5" /> Finish
            </button>
          )}
          {step?.action === 'check' && (
            <button type="button" onClick={() => onceOnly(() => finish())} className={PRIMARY}>
              <Check className="h-5 w-5" /> Done
            </button>
          )}
          {step?.action === 'timer' &&
            (preset ? (
              <button
                type="button"
                onClick={() =>
                  onceOnly(() => {
                    const run = startFromPreset(preset);
                    const firstStep = preset.steps[0];
                    const next = finishStep(progress, step.id, 'done');
                    onProgress({
                      ...next,
                      runs: {
                        ...next.runs,
                        [step.id]: {
                          run,
                          first: firstStep?.id,
                          endsAt: firstStep
                            ? Date.now() + Math.max(5, Math.round(firstStep.durationSeconds)) * 1000
                            : undefined,
                          device: thisDevice,
                        },
                      },
                    });
                  })
                }
                className={PRIMARY}
              >
                <Play className="h-5 w-5 shrink-0" />
                <span className="min-w-0">Start {preset.name}</span>
              </button>
            ) : (
              <div className="space-y-2 text-center">
                <p className="text-sm text-amber-300">The timer for this step no longer exists.</p>
                <button type="button" onClick={onEdit} className={PRIMARY}>
                  <Edit3 className="h-5 w-5" /> Pick another timer
                </button>
              </div>
            ))}
          {step?.action === 'gamba' && (
            <>
              <button type="button" onClick={() => onceOnly(() => setOpen('gamba'))} className={PRIMARY}>
                <Dices className="h-5 w-5" /> Spin
              </button>
              <button
                type="button"
                onClick={() => onceOnly(() => finish())}
                className={`${BIG} border border-zinc-700 text-zinc-200 hover:bg-zinc-800`}
              >
                {pickName ? `Keep ${pickName}` : 'I already know'}
              </button>
            </>
          )}
          {step?.action === 'pack' && (
            <RoutinePack
              key={step.id}
              state={{ bowls: progress.bowls ?? [], pick: progress.pick ?? '', setup: progress.setup }}
              onChange={({ pick, ...rest }) =>
                onProgress({ ...progress, ...rest, pick: pick || undefined })
              }
              onDone={({ pick, ...rest }) =>
                onProgress({
                  ...finishStep(progress, step.id, 'done'),
                  ...rest,
                  pick: pick || undefined,
                })
              }
            />
          )}
          {step?.action === 'session' && bowls.length > 1 && (
            <RoutineBowls key={step.id} bowls={bowls} onDone={() => finish()} />
          )}
          {step?.action === 'session' && bowls.length <= 1 && (
            <button type="button" onClick={() => onceOnly(() => setOpen('session'))} className={PRIMARY}>
              <Flame className="h-5 w-5" /> Start the session
            </button>
          )}
        </div>

        {sessionsOn && (
          <div className="mt-4">
            <RunningSessions />
          </div>
        )}

        {timers.length > 0 && (
          <ul className="mt-4 space-y-1.5" aria-label="Running timers">
            {timers.map((t) => (
              <li
                key={t.id}
                className="flex items-center justify-between gap-3 rounded-xl bg-zinc-950 px-3 py-2 text-sm"
              >
                <span className="min-w-0 truncate text-zinc-300">{t.step.label}</span>
                <span className="shrink-0 font-semibold tabular-nums text-amber-300">
                  {t.status === 'ringing'
                    ? 'Finished'
                    : t.status === 'in_progress'
                      ? 'In progress'
                      : formatSeconds(t.remainingSeconds)}
                </span>
              </li>
            ))}
          </ul>
        )}

        <ol className="mt-6 space-y-0.5 border-t border-zinc-800 pt-3">
          {routine.steps.map((s) => {
            const done = progress.done.includes(s.id);
            const skipped = progress.skipped.includes(s.id);
            const now = s === step;
            const open = !done && !skipped;
            const blocks = open ? blocksOf(s, routine, progress, timers, nowMs, thisDevice) : [];
            const locked = blocks.length > 0;
            return (
              <li key={s.id} aria-current={now ? 'step' : undefined} className="flex items-start gap-1">
                <button
                  type="button"
                  disabled={locked}
                  aria-pressed={done}
                  aria-label={`${s.label}: done`}
                  onClick={() =>
                    onProgress(open ? finishStep(progress, s.id, 'done') : reopenStep(progress, s.id))
                  }
                  className="shrink-0 rounded-lg p-2 enabled:hover:bg-zinc-800"
                >
                  {done ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                  ) : locked ? (
                    <Lock className="h-4 w-4 text-zinc-500" />
                  ) : (
                    <Circle className={`h-4 w-4 ${now ? 'text-amber-400' : 'text-zinc-500'}`} />
                  )}
                </button>
                <button
                  type="button"
                  disabled={!open || locked || now}
                  onClick={() => onProgress({ ...progress, focus: s.id })}
                  className="min-w-0 flex-1 rounded-lg px-1.5 py-1.5 text-left text-sm enabled:hover:bg-zinc-800"
                >
                  <span
                    className={`block break-words ${
                      now
                        ? 'font-semibold text-zinc-100'
                        : done
                          ? 'text-zinc-400 line-through'
                          : locked
                            ? 'text-zinc-400'
                            : 'text-zinc-300'
                    }`}
                  >
                    {s.label}
                  </span>
                  {locked && <span className="block text-xs text-zinc-400">{blocks.map(blockText).join(' · ')}</span>}
                </button>
                {skipped && <span className="shrink-0 py-2 pr-2 text-xs text-zinc-400">skipped</span>}
              </li>
            );
          })}
        </ol>
        {left.length > 0 && (
          <button
            type="button"
            onClick={onFinish}
            className="mt-3 w-full rounded-lg py-2 text-xs font-medium text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
          >
            Stop this routine
          </button>
        )}
      </Modal>

      {open === 'gamba' && (
        <SuggestModal
          onPick={(s) => {
            if (step) {
              onProgress({
                ...finishStep(progress, step.id, 'done'),
                pick: s.mix ? `mix:${s.mix.id}` : `tobacco:${s.tobacco?.id}`,
              });
            }
            setOpen(null);
          }}
          onClose={() => setOpen(null)}
        />
      )}
      {open === 'session' && (
        <SessionModal
          pick={bowls[0]?.pick ?? progress.pick}
          setup={bowls[0]?.setup ?? progress.setup}
          onSaved={() => finish()}
          onClose={() => setOpen(null)}
        />
      )}
    </>
  );
}
