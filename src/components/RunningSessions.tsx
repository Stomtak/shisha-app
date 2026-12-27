import { useEffect, useState } from 'react';
import { Flame, Minus, Play, Plus, Square } from 'lucide-react';
import { elapsedSeconds, endOf, packedSessions, runningSessions, startOf } from '../lib/runningSession';
import { onceOnly } from '../lib/undo';
import { useShishaStore } from '../store/useShishaStore';
import { formatSeconds } from '../store/useTimerStore';
import type { SmokeSession } from '../types/shisha';
import { EndSessionModal } from './EndSessionModal';
import { ShareSessionButton } from './ShareSessionButton';

const SHARE = 'rounded-xl border border-zinc-700 bg-zinc-950 p-2.5 text-zinc-200 hover:bg-zinc-800';

function Elapsed({ session }: { session: SmokeSession }) {
  const [, tick] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => tick((n) => n + 1), 1000);
    return () => window.clearInterval(id);
  }, []);
  return <>{formatSeconds(elapsedSeconds(session))}</>;
}

/** Sessions going on right now, and packed bowls that still wait for their coals. */
export function RunningSessions() {
  const { data, patchSession } = useShishaStore();
  const [ending, setEnding] = useState<string | null>(null);
  const running = runningSessions(data.sessions);
  const packed = packedSessions(data.sessions);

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
                    {s.packedBy && <div className="text-xs text-zinc-400">Packed by {s.packedBy}</div>}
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
                  <div className="ml-auto flex items-center gap-2">
                    <ShareSessionButton session={s} className={SHARE} />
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
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {packed.length > 0 && (
        <ul aria-label="Packed bowls" className={`grid grid-cols-1 gap-2 lg:grid-cols-2 ${running.length > 0 ? 'mt-2' : ''}`}>
          {packed.map((s) => (
            <li key={s.id} className="flex items-center justify-between gap-3 rounded-2xl border border-zinc-800 bg-zinc-900/70 p-4">
              <div className="min-w-0">
                <div className="text-xs font-medium text-zinc-400">
                  Packed at{' '}
                  {new Date(s.smokedAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}, not
                  started
                </div>
                <div className="mt-0.5 break-words text-sm font-semibold text-zinc-100">{s.title}</div>
                {(s.bowl || s.packedBy) && (
                  <div className="text-xs text-zinc-400">
                    {[s.bowl, s.packedBy && `packed by ${s.packedBy}`].filter(Boolean).join(' · ')}
                  </div>
                )}
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <ShareSessionButton session={s} className={SHARE} />
                <button
                  type="button"
                  onClick={() => onceOnly(() => patchSession(s.id, startOf()))}
                  aria-label={`Start ${s.title}`}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-rose-500/50 bg-rose-500/10 px-4 py-2.5 text-sm font-semibold text-rose-200 hover:bg-rose-500/20"
                >
                  <Play className="h-4 w-4" /> Start
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {ending && <EndSessionModal sessionId={ending} onClose={() => setEnding(null)} />}
    </>
  );
}
