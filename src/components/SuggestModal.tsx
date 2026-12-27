import { useMemo, useState } from 'react';
import { useFeatures } from '../store/useFeatures';
import { smokeSuggestions, type Suggestion } from '../lib/insights';
import { useShishaStore } from '../store/useShishaStore';
import { Gamba, TIERS, type GambaItem, type Tier } from './Gamba';
import { SessionModal } from './SessionModal';
import { RatingText } from './Rating';

type Kind = 'any' | 'mix' | 'tobacco';

const KINDS: Array<{ id: Kind; label: string }> = [
  { id: 'any', label: 'Anything' },
  { id: 'mix', label: 'Mixes' },
  { id: 'tobacco', label: 'Tobaccos' },
];

const ratingOf = (s: Suggestion) => s.mix?.rating ?? s.tobacco?.rating ?? 0;
const nameOf = (s: Suggestion) => s.mix?.name ?? s.tobacco?.flavor ?? '';
const makerOf = (s: Suggestion) => (s.mix ? 'Mix' : (s.tobacco?.brand ?? ''));
const idOf = (s: Suggestion) => s.mix?.id ?? s.tobacco?.id ?? '';

function tierOf(s: Suggestion): Tier {
  const rating = ratingOf(s);
  if (rating <= 0) return TIERS.mystery;
  if (rating >= 9) return TIERS.legendary;
  if (rating >= 8) return TIERS.epic;
  if (rating >= 7) return TIERS.rare;
  return TIERS.common;
}

/** The star scale already comes with its own star. */
function Score({ rating }: { rating: number }) {
  const { ratingScale } = useShishaStore().data.settings;
  return (
    <>
      {ratingScale !== 'stars' && '★ '}
      <RatingText rating={rating} />
    </>
  );
}

export function SuggestModal({
  onPick,
  onClose,
}: {
  /** Takes the winner instead of opening a new session with it */
  onPick?: (pick: Suggestion) => void;
  onClose: () => void;
}) {
  const { data } = useShishaStore();
  const on = useFeatures();
  const all = useMemo(() => smokeSuggestions(data), [data]);
  const [kind, setKind] = useState<Kind>('any');
  const [logging, setLogging] = useState<Suggestion | null>(null);

  const suggestionOf = (item: GambaItem) => all.find((s) => idOf(s) === item.id);
  const items = all
    .filter((s) => kind === 'any' || s.kind === kind)
    .map((s): GambaItem => ({
      id: idOf(s),
      top: makerOf(s),
      name: nameOf(s),
      bottom: ratingOf(s) > 0 ? <Score rating={ratingOf(s)} /> : '???',
      tier: tierOf(s),
      weight: s.weight,
    }));

  if (logging) {
    return <SessionModal mix={logging.mix} tobacco={logging.tobacco} onClose={onClose} />;
  }

  return (
    <Gamba
      key={kind}
      title="What should I smoke?"
      items={items}
      hint="Higher ratings have better odds."
      empty="Nothing in your stash fits. Mark some tobaccos as in stash first."
      filter={(spinning) => (
        <div
          className={`${on.mixes ? 'flex' : 'hidden'} rounded-xl border border-amber-400/25 bg-black/50 p-0.5 text-xs`}
        >
          {KINDS.map((k) => (
            <button
              key={k.id}
              type="button"
              disabled={spinning}
              onClick={() => setKind(k.id)}
              className={`flex-1 rounded-lg px-2.5 py-2 font-semibold transition disabled:cursor-not-allowed ${
                kind === k.id
                  ? 'bg-amber-400 text-zinc-950'
                  : 'text-zinc-300 hover:text-white disabled:opacity-50'
              }`}
            >
              {k.label}
            </button>
          ))}
        </div>
      )}
      details={(item) => {
        const won = suggestionOf(item);
        const text = won?.mix
          ? won.mix.ingredients.map((i) => `${i.flavor} ${i.percentage}%`).join(' · ')
          : won?.tobacco?.notes;
        return (
          <>
            {won && ratingOf(won) > 0 && (
              <div className="mt-0.5 text-sm text-zinc-300">
                <Score rating={ratingOf(won)} />
              </div>
            )}
            {text && <p className="mx-auto mt-2 line-clamp-3 max-w-sm text-sm text-zinc-400">{text}</p>}
          </>
        );
      }}
      takeLabel="Smoke this"
      onTake={(item) => {
        const won = suggestionOf(item);
        if (!won) return;
        if (onPick) onPick(won);
        else if (on.sessions) setLogging(won);
        else onClose();
      }}
      onClose={onClose}
    />
  );
}
