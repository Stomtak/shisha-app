import { useState } from 'react';
import { Flame } from 'lucide-react';
import type { RoutineBowl } from '../lib/routine';
import { nameOfPick } from '../lib/smokeSearch';
import { offerUndo, onceOnly } from '../lib/undo';
import { useLogBowls } from '../store/useLogBowl';
import { useShishaStore } from '../store/useShishaStore';

/** Several packed bowls: each gets its own session, some of them only once there are coals for it. */
export function RoutineBowls({ bowls, onDone }: { bowls: RoutineBowl[]; onDone: () => void }) {
  const { data } = useShishaStore();
  const logBowls = useLogBowls();
  const [later, setLater] = useState<number[]>([]);
  const now = bowls.length - later.length;

  const submit = () =>
    onceOnly(() => {
      const undo = logBowls(
        bowls.map((b, i) => ({ ...b, start: later.includes(i) ? 'later' : 'now' })),
      );
      offerUndo(now === 0 ? 'Bowls saved for later' : now === 1 ? 'Session started' : `${now} sessions started`, undo);
      onDone();
    });

  return (
    <div className="space-y-3 text-left">
      <p className="text-center text-sm text-zinc-300">Each bowl gets its own session.</p>
      <ul className="space-y-2">
        {bowls.map((bowl, i) => {
          const waits = later.includes(i);
          return (
            <li key={i} className="space-y-2 rounded-xl border border-zinc-800 bg-zinc-950 p-3">
              <div className="min-w-0">
                <div className="break-words text-sm font-semibold text-zinc-100">
                  {nameOfPick(bowl.pick, data)}
                </div>
                <div className="text-xs text-zinc-400">
                  {[bowl.setup.bowl, bowl.setup.pack, `${bowl.setup.gramsText}g`].filter(Boolean).join(' · ')}
                </div>
              </div>
              <div role="group" aria-label={`Bowl ${i + 1}`} className="flex rounded-lg border border-zinc-800 bg-zinc-900 p-0.5 text-xs">
                {[false, true].map((wait) => (
                  <button
                    key={String(wait)}
                    type="button"
                    aria-pressed={waits === wait}
                    onClick={() => setLater((all) => (wait ? [...all.filter((x) => x !== i), i] : all.filter((x) => x !== i)))}
                    className={`flex-1 rounded-md px-2 py-2 font-medium ${
                      waits === wait ? 'bg-zinc-700 text-zinc-100' : 'text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {wait ? 'Start later' : 'Start now'}
                  </button>
                ))}
              </div>
            </li>
          );
        })}
      </ul>
      <button
        type="button"
        onClick={submit}
        className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-amber-500 px-4 py-4 text-base font-semibold text-zinc-950 hover:bg-amber-400"
      >
        <Flame className="h-5 w-5" />
        {now === 0 ? 'Save all for later' : now === 1 ? 'Start 1 session' : `Start ${now} sessions`}
      </button>
    </div>
  );
}
