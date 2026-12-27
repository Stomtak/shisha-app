import { useEffect, useState } from 'react';
import { Flame, Minus, Plus, Square } from 'lucide-react';
import { elapsedSeconds, endOf, runningSessions } from '../lib/runningSession';
import { onceOnly } from '../lib/undo';
import { useShishaStore } from '../store/useShishaStore';
import { formatSeconds } from '../store/useTimerStore';
import type { SmokeSession } from '../types/shisha';
import { EndSessionModal } from './EndSessionModal';

function Elapsed({ session }: { session: SmokeSession }) {
  const [, tick] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => tick((n) => n + 1), 1000);
    return () => window.clearInterval(id);
  }, []);
  return <>{formatSeconds(elapsedSeconds(session))}</>;
}

/** Sessions going on right now: how long, how many sets of coals, and the button to end them. */
export function RunningSessions() {
  const { data, patchSession } = useShishaStore();
  const [ending, setEnding] = useState<string | null>(null);
  const running = runningSessions(data.sessions);

  return (
    <>
      {running.length > 0 && (
        <ul aria-label="Running sessions" className="grid grid-cols-1 gap-2 lg:grid-cols-2">
          {running.map((s) => {
            const sets = s.coalSets ?? 1;
            return (
              <li key={s.id} className="space-y-3 rounded-2xl border border-rose-500/40 bg-rose-500/10 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-xs font-medium text-rose-300">
                      <Flame className="h-3.5 w-3.5" /> Smoking now
                    </div>
                    <div className="mt-0.5 break-words text-base font-semibold text-zinc-100">{s.title}</div>
                  </div>
                  <div className="shrink-0 text-2xl font-bold tabular-nums text-zinc-100">
                    <Elapsed session={s} />
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1 text-xs text-zinc-300">
                    <button
                      type="button"
                      disabled={sets <= 1}
                      onClick={() => patchSession(s.id, { coalSets: sets - 1 })}
                      aria-label="One set of coals less"
                      className="rounded-lg border border-zinc-700 bg-zinc-950 p-2 hover:bg-zinc-800 disabled:opacity-30"
                    >
                      <Minus className="h-4 w-4" />
                    </button>
                    <span aria-live="polite" className="min-w-24 text-center">
                      {sets === 1 ? '1 set of coals' : `${sets} sets of coals`}
                    </span>
                    <button
                      type="button"
                      onClick={() => patchSession(s.id, { coalSets: sets + 1 })}
                      aria-label="New set of coals"
                      className="rounded-lg border border-zinc-700 bg-zinc-950 p-2 hover:bg-zinc-800"
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onceOnly(() => {
                        patchSession(s.id, endOf(s));
                        setEnding(s.id);
                      })
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-rose-500"
                  >
                    <Square className="h-4 w-4" /> End session
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {ending && <EndSessionModal sessionId={ending} onClose={() => setEnding(null)} />}
    </>
  );
}
