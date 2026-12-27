import { useEffect, useMemo, useRef, useState } from 'react';
import { duelPool, duelRanking, nextDuel } from '../lib/duels';
import { useShishaStore } from '../store/useShishaStore';
import type { Tobacco } from '../types/shisha';
import { Modal } from './Modal';
import { TobaccoPicture } from './QuickRateModal';
import { RatingText } from './Rating';

/** The order says little until every tobacco has had this many duels */
const SETTLED_AFTER = 3;
/** The next pair appears under the same finger, so ignore a double tap */
const DOUBLE_TAP_MS = 300;

export type DuelTab = 'duel' | 'ranking';

export const duelCountText = (t: Tobacco) =>
  `${t.duelCount ?? 0} ${t.duelCount === 1 ? 'duel' : 'duels'}`;

function Contender({ tobacco, onPick }: { tobacco: Tobacco; onPick: () => void }) {
  return (
    <button
      type="button"
      onClick={onPick}
      className="flex min-w-0 flex-col overflow-hidden rounded-2xl border border-zinc-700 bg-zinc-950 text-center transition hover:border-rose-500 active:border-rose-500"
    >
      <TobaccoPicture tobaccoId={tobacco.id} className="h-36 w-full sm:h-52" />
      <span className="flex w-full flex-1 flex-col justify-center p-3">
        <span className="break-words text-xs text-zinc-400">
          {tobacco.brand}
          {tobacco.line && ` · ${tobacco.line}`}
        </span>
        <span className="mt-0.5 break-words text-base font-bold text-zinc-100">{tobacco.flavor}</span>
      </span>
    </button>
  );
}

function Duel() {
  const { data, recordDuel } = useShishaStore();
  const [round, setRound] = useState(0);
  const [lastWinner, setLastWinner] = useState<string | null>(null);
  const previous = useRef<{ pair: [string, string]; skipped: boolean } | null>(null);
  const shownAt = useRef(0);

  const pool = duelPool(data.tobaccos);
  const poolKey = pool.map((t) => t.id).join();
  const pair = useMemo(() => {
    const before = previous.current;
    // Neither of a skipped pair comes straight back when there are enough others
    const rested = before?.skipped ? pool.filter((t) => !before.pair.includes(t.id)) : [];
    return nextDuel(rested.length >= 2 ? rested : pool, before?.pair);
    // A new pair only for a new round, or when a tobacco was added or removed
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [round, poolKey]);

  useEffect(() => {
    shownAt.current = performance.now();
  }, [pair]);

  const goOn = (winner?: 0 | 1) => {
    if (!pair || performance.now() - shownAt.current < DOUBLE_TAP_MS) return;
    if (winner !== undefined) recordDuel(pair[winner].id, pair[1 - winner].id);
    setLastWinner(winner === undefined ? null : pair[winner].flavor);
    previous.current = { pair: [pair[0].id, pair[1].id], skipped: winner === undefined };
    setRound((n) => n + 1);
  };
  const goOnRef = useRef(goOn);
  goOnRef.current = goOn;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') || e.repeat) return;
      if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      e.preventDefault();
      goOnRef.current(e.key === 'ArrowLeft' ? 0 : 1);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  if (!pair) {
    return (
      <div className="py-10 text-center">
        <p className="text-sm font-semibold text-zinc-200">Not enough tobaccos yet</p>
        <p className="mt-1 text-sm text-zinc-400">
          Rate at least two tobaccos, then come back to compare them.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <p className="text-center text-sm text-zinc-300">Which one do you like more?</p>
      <div key={round} className="grid grid-cols-2 gap-3">
        <Contender tobacco={pair[0]} onPick={() => goOn(0)} />
        <Contender tobacco={pair[1]} onPick={() => goOn(1)} />
      </div>
      {pool.length > 2 ? (
        <button
          type="button"
          onClick={() => goOn()}
          className="w-full rounded-xl border border-zinc-700 px-4 py-2.5 text-sm font-medium text-zinc-200 hover:bg-zinc-800"
        >
          Skip
        </button>
      ) : (
        <p className="text-center text-xs text-zinc-400">Rate more tobaccos to get other pairs.</p>
      )}
      <p aria-live="polite" className="min-h-4 text-center text-xs text-zinc-400">
        {lastWinner && `You picked ${lastWinner}`}
      </p>
      <p className="hidden text-center text-xs text-zinc-500 sm:block">
        Arrow keys left and right work too.
      </p>
    </div>
  );
}

function Ranking() {
  const { data } = useShishaStore();
  const ranking = duelRanking(data.tobaccos);
  if (ranking.length === 0) {
    return (
      <p className="py-10 text-center text-sm text-zinc-400">
        No duels yet. Pick a few winners and your ranking shows up here.
      </p>
    );
  }
  return (
    <div className="space-y-3">
      {ranking.some((t) => (t.duelCount ?? 0) < SETTLED_AFTER) && (
        <p className="rounded-xl bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
          Still a rough order. It settles once each tobacco has had {SETTLED_AFTER} duels or more.
        </p>
      )}
      <ol className="divide-y divide-zinc-800">
        {ranking.map((t, i) => (
          <li key={t.id} className="flex items-center gap-3 py-2.5 text-sm">
            <span className="w-6 shrink-0 text-right font-semibold tabular-nums text-zinc-400">{i + 1}</span>
            <span className="min-w-0 flex-1">
              <span className="block break-words font-medium text-zinc-100">{t.flavor}</span>
              <span className="block text-xs text-zinc-400">
                {t.brand} · {duelCountText(t)}
              </span>
            </span>
            <span className="shrink-0 font-semibold tabular-nums text-zinc-100">
              <RatingText rating={t.rating} />
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}

export function DuelModal({
  onClose,
  initialTab = 'duel',
}: {
  onClose: () => void;
  initialTab?: DuelTab;
}) {
  const [tab, setTab] = useState<DuelTab>(initialTab);
  return (
    <Modal title="Duels" onClose={onClose}>
      <div className="mb-4 flex rounded-xl border border-zinc-800 bg-zinc-950 p-0.5 text-sm">
        {(['duel', 'ranking'] as const).map((t) => (
          <button
            key={t}
            type="button"
            aria-pressed={tab === t}
            onClick={() => setTab(t)}
            className={`flex-1 rounded-lg px-3 py-2 font-medium transition ${
              tab === t ? 'bg-zinc-800 text-zinc-100' : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            {t === 'duel' ? 'Duel' : 'Ranking'}
          </button>
        ))}
      </div>
      {tab === 'duel' ? <Duel /> : <Ranking />}
    </Modal>
  );
}
