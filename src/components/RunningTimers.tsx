import { BellRing, Check, Pause, Play, Square, Undo2 } from 'lucide-react';
import { doneLabel, formatSeconds, useTimers, type ActiveTimer } from '../store/useTimerStore';

const BUTTON =
  'inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold';

const SMALL =
  'inline-flex h-9 w-8 shrink-0 items-center justify-center rounded-lg text-zinc-300 hover:bg-zinc-800 hover:text-zinc-100';

/** Ringing first, then the one that ends soonest, paused ones last. */
const order = (t: ActiveTimer) =>
  t.status === 'ringing' ? -1 : t.status === 'running' ? t.remainingSeconds : Infinity;

/** The active timers on the home screen, with just what is needed during a session. */
export function RunningTimers() {
  const { timers, pauseTimer, resumeTimer, acknowledgeTimer, revertTimer, dismissTimer } =
    useTimers();
  if (timers.length === 0) return null;
  const sorted = [...timers].sort((a, b) => {
    const [x, y] = [order(a), order(b)];
    return x === y ? 0 : x - y;
  });

  return (
    <ul aria-label="Running timers" className="grid grid-cols-1 gap-2 lg:grid-cols-2">
      {sorted.map((t) => {
        const ringing = t.status === 'ringing';
        const paused = t.status === 'paused';
        const elapsed =
          t.durationSeconds > 0
            ? ((t.durationSeconds - t.remainingSeconds) / t.durationSeconds) * 100
            : 100;
        return (
          <li
            key={t.id}
            className={`overflow-hidden rounded-xl border ${
              ringing ? 'border-rose-500/70 bg-rose-950/40' : 'border-zinc-800 bg-zinc-900/70'
            }`}
          >
            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 py-2 pl-3 pr-2 sm:flex-nowrap">
              {ringing && <BellRing className="h-4 w-4 shrink-0 text-rose-400" />}
              <span className="min-w-0 flex-1 basis-32">
                <span className="block truncate text-sm font-medium text-zinc-100">{t.step.label}</span>
                {(paused || t.round > 1) && (
                  <span className="block text-xs text-zinc-400">
                    {[paused && 'Paused', t.round > 1 && `Round ${t.round}`]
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
                {formatSeconds(t.remainingSeconds)}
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
                  <button
                    type="button"
                    onClick={() => acknowledgeTimer(t.id)}
                    aria-label={`Done: ${t.step.label}`}
                    className={`${BUTTON} bg-emerald-600 text-white hover:bg-emerald-500`}
                  >
                    <Check className="h-4 w-4" /> Done
                  </button>
                  <button
                    type="button"
                    onClick={() => dismissTimer(t.id)}
                    aria-label={`Stop ${t.step.label}`}
                    className={`${BUTTON} text-rose-100 hover:bg-rose-900`}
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
                  <button
                    type="button"
                    onClick={() => acknowledgeTimer(t.id)}
                    aria-label={`Done: ${t.step.label}`}
                    title={doneLabel(t)}
                    className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-600/20 text-emerald-300 hover:bg-emerald-600/40"
                  >
                    <Check className="h-5 w-5" />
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
