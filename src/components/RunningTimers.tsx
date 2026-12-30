import { BellRing, Check, Hourglass, Pause, Play, Square, Undo2 } from 'lucide-react';
import {
  doneLabel,
  formatSeconds,
  hasFollowUp,
  timerOrder,
  useTimerClock,
  useTimers,
} from '../store/useTimerStore';

const BUTTON =
  'inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold';

const SMALL =
  'inline-flex h-9 w-8 shrink-0 items-center justify-center rounded-lg text-zinc-300 hover:bg-zinc-800 hover:text-zinc-100';

/** The active timers on the home screen, with just what is needed during a session. */
export function RunningTimers() {
  const {
    timers,
    inProgressTimers,
    pauseTimer,
    resumeTimer,
    markInProgress,
    acknowledgeTimer,
    revertTimer,
    dismissTimer,
  } = useTimers();
  const now = useTimerClock(inProgressTimers.length > 0);
  if (timers.length === 0) return null;
  const sorted = [...timers].sort((a, b) => {
    const [x, y] = [timerOrder(a), timerOrder(b)];
    return x === y ? 0 : x - y;
  });

  return (
    <ul aria-label="Running timers" className="grid grid-cols-1 gap-2 lg:grid-cols-2">
      {sorted.map((t) => {
        const ringing = t.status === 'ringing';
        const inProgress = t.status === 'in_progress';
        const paused = t.status === 'paused';
        const follows = hasFollowUp(t);
        const elapsed = inProgress
          ? 100
          : t.durationSeconds > 0
            ? ((t.durationSeconds - t.remainingSeconds) / t.durationSeconds) * 100
            : 100;
        return (
          <li
            key={t.id}
            className={`overflow-hidden rounded-xl border ${
              ringing
                ? 'border-rose-500/70 bg-rose-950/40'
                : inProgress
                  ? 'border-amber-500/70 bg-amber-950/30'
                  : 'border-zinc-800 bg-zinc-900/70'
            }`}
          >
            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 py-2 pl-3 pr-2 sm:flex-nowrap">
              {ringing && <BellRing className="h-4 w-4 shrink-0 text-rose-400" />}
              {inProgress && <Hourglass className="h-4 w-4 shrink-0 text-amber-400" />}
              <span className="min-w-0 flex-1 basis-32">
                <span className="block truncate text-sm font-medium text-zinc-100">{t.step.label}</span>
                {(inProgress || paused || t.round > 1) && (
                  <span className={`block text-xs ${inProgress ? 'text-amber-300' : 'text-zinc-400'}`}>
                    {[inProgress && 'In progress', paused && 'Paused', t.round > 1 && `Round ${t.round}`]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                )}
              </span>
              <span
                className={`shrink-0 text-lg font-bold tabular-nums ${
                  ringing ? 'text-rose-300' : paused ? 'text-zinc-400' : 'text-amber-300'
                }`}
              >
                {inProgress
                  ? t.inProgressSince !== undefined
                    ? `+${formatSeconds(Math.max(0, Math.floor((now - t.inProgressSince) / 1000)))}`
                    : 'In progress'
                  : formatSeconds(t.remainingSeconds)}
              </span>
              <span className="ml-auto flex shrink-0 items-center gap-1">
              {t.undo && (
                <button
                  type="button"
                  onClick={() => revertTimer(t.id)}
                  aria-label={`Back to ${t.undo.before[0].step.label}`}
                  title={`Not done yet: back to ${t.undo.before[0].step.label}`}
                  className={SMALL}
                >
                  <Undo2 className="h-4 w-4" />
                </button>
              )}
              {ringing ? (
                <>
                  {follows ? (
                    <button
                      type="button"
                      onClick={() => markInProgress(t.id)}
                      aria-label={`In progress: ${t.step.label}`}
                      className={`${BUTTON} bg-amber-500 text-zinc-950 hover:bg-amber-400`}
                    >
                      <Hourglass className="h-4 w-4" /> In progress
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => acknowledgeTimer(t.id)}
                      aria-label={`Done: ${t.step.label}`}
                      className={`${BUTTON} bg-emerald-600 text-white hover:bg-emerald-500`}
                    >
                      <Check className="h-4 w-4" /> Done
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => dismissTimer(t.id)}
                    aria-label={`Stop ${t.step.label}`}
                    className={`${BUTTON} text-rose-100 hover:bg-rose-900`}
                  >
                    <Square className="h-4 w-4" />
                  </button>
                </>
              ) : inProgress ? (
                <>
                  <button
                    type="button"
                    onClick={() => acknowledgeTimer(t.id)}
                    aria-label={`Done: ${t.step.label}`}
                    title={doneLabel(t)}
                    className={`${BUTTON} bg-emerald-600 text-white hover:bg-emerald-500`}
                  >
                    <Check className="h-4 w-4" /> Done
                  </button>
                  <button
                    type="button"
                    onClick={() => dismissTimer(t.id)}
                    aria-label={`Stop ${t.step.label}`}
                    title="Stop for good"
                    className={`${SMALL} hover:text-rose-400`}
                  >
                    <Square className="h-4 w-4" />
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => (paused ? resumeTimer(t.id) : pauseTimer(t.id))}
                    aria-label={`${paused ? 'Resume' : 'Pause'} ${t.step.label}`}
                    className={SMALL}
                  >
                    {paused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
                  </button>
                  {follows ? (
                    <button
                      type="button"
                      onClick={() => markInProgress(t.id)}
                      aria-label={`In progress: ${t.step.label}`}
                      title="In progress"
                      className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-500/20 text-amber-300 hover:bg-amber-500/35"
                    >
                      <Hourglass className="h-4 w-4" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => acknowledgeTimer(t.id)}
                      aria-label={`Done: ${t.step.label}`}
                      title={doneLabel(t)}
                      className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-600/20 text-emerald-300 hover:bg-emerald-600/40"
                    >
                      <Check className="h-5 w-5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => dismissTimer(t.id)}
                    aria-label={`Stop ${t.step.label}`}
                    title="Stop for good"
                    className={`${SMALL} hover:text-rose-400`}
                  >
                    <Square className="h-4 w-4" />
                  </button>
                </>
              )}
              </span>
            </div>
            <div aria-hidden="true" className="h-1 bg-zinc-800">
              <div
                className={`h-full ${ringing ? 'bg-rose-500' : paused ? 'bg-zinc-500' : 'bg-amber-500'}`}
                style={{ width: `${Math.min(100, Math.max(0, elapsed))}%` }}
              />
            </div>
          </li>
        );
      })}
    </ul>
  );
}
