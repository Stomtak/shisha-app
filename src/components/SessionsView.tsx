import { useMemo, useState } from 'react';
import { Edit3, Plus, RotateCcw, Star, Trash2 } from 'lucide-react';
import { useFeatures } from '../store/useFeatures';
import { formatLength } from '../lib/runningSession';
import { recentTotals, sessionGrams, tookFromStash } from '../lib/sessions';
import { offerUndo, onceOnly } from '../lib/undo';
import { useShishaStore } from '../store/useShishaStore';
import type { SmokeSession } from '../types/shisha';
import { BowlDrawing } from './BowlDrawing';
import { MixSwatch } from './MixDonut';
import { RatingBadge } from './Rating';
import { RunningSessions } from './RunningSessions';
import { ScanSession } from './ScanSession';
import { SessionModal } from './SessionModal';
import { ShareSessionButton } from './ShareSessionButton';

const PAGE = 30;

const ICON_BUTTON = 'rounded-lg p-2 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100';

function SessionCard({
  session,
  onEdit,
  onAgain,
}: {
  session: SmokeSession;
  onEdit: () => void;
  onAgain: () => void;
}) {
  const { deleteSession, upsertSession } = useShishaStore();
  const total = sessionGrams(session);
  const when = new Date(session.smokedAt);
  const details = [
    session.bowl,
    session.pack,
    session.coals && `coals ${session.coals}`,
    session.coalSets && !session.running && !session.packed && `${session.coalSets} ${session.coalSets === 1 ? 'set' : 'sets'} of coals`,
    session.minutes && formatLength(session.minutes),
    session.company && `with ${session.company}`,
    session.packedBy && `packed by ${session.packedBy}`,
  ].filter(Boolean);

  const remove = () =>
    onceOnly(() => {
      deleteSession(session.id);
      offerUndo(`${session.title} session deleted`, () =>
        upsertSession(session, tookFromStash(session)),
      );
    });

  return (
    <li className="rounded-2xl border border-zinc-800/90 bg-zinc-900/70 p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="text-xs text-zinc-400">
            {when.toLocaleDateString('en-GB', {
              weekday: 'short',
              day: 'numeric',
              month: 'short',
              year: 'numeric',
            })}
            , {when.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}
          </div>
          <h2 className="mt-0.5 break-words text-base font-semibold text-zinc-100">{session.title}</h2>
          {details.length > 0 && (
            <p className="mt-0.5 break-words text-xs text-zinc-400">{details.join(' · ')}</p>
          )}
        </div>
        {session.running || session.packed ? (
          <span className="shrink-0 rounded-lg bg-rose-500/15 px-2.5 py-1.5 text-xs font-medium text-rose-300">
            {session.running ? 'Smoking now' : 'Packed'}
          </span>
        ) : session.rating > 0 ? (
          <RatingBadge rating={session.rating} />
        ) : (
          <button
            type="button"
            onClick={onEdit}
            className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-amber-500/15 px-2.5 py-1.5 text-xs font-medium text-amber-300 hover:bg-amber-500/25"
          >
            <Star className="h-3.5 w-3.5" /> Rate it
          </button>
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-4">
        {total > 0 && (
          <BowlDrawing
            shares={session.items.map((i) => ({
              name: i.flavor,
              percentage: (i.grams / total) * 100,
            }))}
            packing={session.packing ?? 'mixed'}
            bowl={session.bowl}
            pack={session.pack}
          />
        )}
        <ul className="min-w-[9rem] flex-1 space-y-1">
          {session.items.map((item, i) => (
            <li key={i} className="flex items-center justify-between gap-2 text-xs">
              <span className="flex min-w-0 items-center gap-2">
                <MixSwatch index={i} />
                <span className="truncate text-zinc-200">
                  <span className="text-zinc-400">{item.brand}</span> {item.flavor}
                </span>
              </span>
              <span className="shrink-0 tabular-nums text-zinc-300">{item.grams}g</span>
            </li>
          ))}
        </ul>
      </div>

      {session.notes && (
        <p className="mt-3 whitespace-pre-line break-words text-sm text-zinc-300">{session.notes}</p>
      )}

      <div className="mt-3 flex items-center justify-end gap-1 border-t border-zinc-800/80 pt-2">
        <button
          type="button"
          onClick={onAgain}
          className="mr-auto inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium text-zinc-300 hover:bg-zinc-800"
        >
          <RotateCcw className="h-3.5 w-3.5" /> Smoke again
        </button>
        <ShareSessionButton session={session} className={ICON_BUTTON} />
        <button type="button" onClick={onEdit} aria-label={`Edit ${session.title} session`} className={ICON_BUTTON}>
          <Edit3 className="h-4 w-4" />
        </button>
        <button type="button" onClick={remove} aria-label={`Delete ${session.title} session`} className={ICON_BUTTON}>
          <Trash2 className="h-4 w-4" />
        </button>
      </div>
    </li>
  );
}

type Open = { mode: 'new' } | { mode: 'edit' | 'again'; session: SmokeSession };

export function SessionsView() {
  const { sessions } = useShishaStore().data;
  const mixesOn = useFeatures().mixes;
  const [open, setOpen] = useState<Open | null>(null);
  const [shown, setShown] = useState(PAGE);
  const list = useMemo(
    () =>
      sessions
        .filter((s) => !s.deleted)
        .sort((a, b) => b.smokedAt.localeCompare(a.smokedAt)),
    [sessions],
  );
  const recent = recentTotals(sessions, 30);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-zinc-100">Sessions</h1>
          <p className="text-xs text-zinc-400">
            {recent.count > 0
              ? `Last 30 days: ${recent.count} ${recent.count === 1 ? 'session' : 'sessions'}, ${recent.grams}g of tobacco`
              : 'What you smoked, from which bowl and how it was packed'}
          </p>
        </div>
        <div className="flex gap-2">
          <ScanSession />
          <button
            type="button"
            onClick={() => setOpen({ mode: 'new' })}
            className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-2 text-sm font-medium text-white shadow hover:bg-rose-500"
          >
            <Plus className="h-4 w-4" /> New session
          </button>
        </div>
      </div>

      <RunningSessions />

      {list.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-zinc-800 p-10 text-center text-sm text-zinc-400">
          No sessions yet. Start one here, or press Smoke on any tobacco{mixesOn && ' or mix'}.
        </div>
      ) : (
        <ul className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {list.slice(0, shown).map((s) => (
            <SessionCard
              key={s.id}
              session={s}
              onEdit={() => setOpen({ mode: 'edit', session: s })}
              onAgain={() => setOpen({ mode: 'again', session: s })}
            />
          ))}
        </ul>
      )}
      {list.length > shown && (
        <button
          type="button"
          onClick={() => setShown((n) => n + PAGE)}
          className="w-full rounded-xl border border-zinc-800 py-2.5 text-sm font-medium text-zinc-300 hover:bg-zinc-900"
        >
          Show older ({list.length - shown})
        </button>
      )}

      {open && (
        <SessionModal
          session={open.mode === 'edit' ? open.session : undefined}
          again={open.mode === 'again' ? open.session : undefined}
          onClose={() => setOpen(null)}
        />
      )}
    </div>
  );
}
