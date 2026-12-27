import { Dices, Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { pickWeighted } from '../lib/insights';
import { suggestMixes, tasteOf, tasteWeights, type MixIdea } from '../lib/mixing';
import { formatRatingLong } from '../lib/rating';
import { findMatchingTobacco, isTobaccoInStash } from '../lib/stash';
import { useShishaStore } from '../store/useShishaStore';
import type { Mix, ShishaData } from '../types/shisha';
import { MixDonut, MixSwatch } from './MixDonut';
import { Modal } from './Modal';

const PAGE = 5;
const LIKED = 0.1;
const GOOD_RATING = 7;

function reasonFor(idea: MixIdea, liked: Map<string, number>, data: ShishaData): string {
  const tastes = idea.tags
    // Cooling is added to most ideas, so it says little about this one
    .filter((tag) => tag !== 'mixer' && tag !== 'icy' && (liked.get(tag) ?? 0) > LIKED)
    .sort((a, b) => liked.get(b)! - liked.get(a)!)
    .slice(0, 2);
  const [first, second] = idea.ingredients.map((i) => findMatchingTobacco(i, data.tobaccos));
  const rated = [second, first].find((t) => t && t.rating >= GOOD_RATING);
  const ratedText =
    rated &&
    `you rated ${rated.flavor} ${formatRatingLong(rated.rating, data.settings.ratingScale)}`;
  if (tastes.length > 0) {
    return `You tend to like ${tastes.join(' and ')}${ratedText ? `, and ${ratedText}` : ''}.`;
  }
  if (ratedText) return `${ratedText[0].toUpperCase()}${ratedText.slice(1)}.`;
  return 'These tastes usually go well together.';
}

function IdeaCard({
  idea,
  reason,
  saved,
  onSave,
}: {
  idea: MixIdea;
  reason: string;
  saved: boolean;
  onSave: () => void;
}) {
  return (
    <article className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-3">
      <h3 className="break-words text-sm font-semibold text-zinc-100">{idea.name}</h3>
      <div className="mt-2 flex items-center gap-3">
        <MixDonut
          shares={idea.ingredients.map((i) => ({ name: i.flavor, percentage: i.percentage }))}
          size={72}
        />
        <ul className="min-w-0 flex-1 space-y-1 text-xs">
          {idea.ingredients.map((ing, i) => (
            <li key={i} className="flex items-center gap-2">
              <MixSwatch index={i} />
              <span className="min-w-0 flex-1 text-zinc-200">
                <span className="text-zinc-400">{ing.brand}</span> {ing.flavor}
              </span>
              <span className="font-semibold text-zinc-100">{ing.percentage}%</span>
            </li>
          ))}
        </ul>
      </div>
      <div className="mt-2 flex flex-wrap gap-1">
        {idea.tags.map((tag) => (
          <span
            key={tag}
            className="rounded-full border border-zinc-800 px-2 py-0.5 text-[11px] text-zinc-400"
          >
            #{tag}
          </span>
        ))}
      </div>
      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
        <p className="min-w-0 flex-1 basis-40 text-xs text-zinc-400">{reason}</p>
        {saved ? (
          <span className="py-1.5 text-xs font-medium text-emerald-300">Saved to your mixes</span>
        ) : (
          <button
            type="button"
            aria-label={`Save this mix: ${idea.name}`}
            onClick={onSave}
            className="inline-flex items-center gap-1 rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-violet-500"
          >
            <Plus className="h-3.5 w-3.5" /> Save this mix
          </button>
        )}
      </div>
    </article>
  );
}

function NoIdeas({ data }: { data: ShishaData }) {
  const stash = data.tobaccos.filter((t) => isTobaccoInStash(t, data.settings.stashMode));
  const untagged = stash.filter((t) => tasteOf(t).length === 0).map((t) => t.flavor);
  return (
    <div className="space-y-2 rounded-xl border border-dashed border-zinc-700 p-6 text-center text-sm text-zinc-400">
      <p className="font-medium text-zinc-200">
        {stash.length < 2 ? 'Not enough in your stash yet' : 'Nothing new to combine right now'}
      </p>
      <p>
        {stash.length === 0 && 'Your stash is empty. '}
        {stash.length === 1 && `Only ${stash[0].flavor} is in your stash. `}
        {stash.length < 2
          ? 'Mark at least two tobaccos with different tastes as in stash and ideas will show up here.'
          : 'Add a tobacco with a different taste to your stash, for example something citrusy, creamy or minty.'}
      </p>
      {untagged.length > 0 && (
        <p>
          No taste tags yet: {untagged.slice(0, 3).join(', ')}
          {untagged.length > 3 && ` and ${untagged.length - 3} more`}. Add some tags so they can be
          matched.
        </p>
      )}
    </div>
  );
}

/** Mixes the stash can make right now: a list, or one at random. */
export function MixIdeas({
  surprise = false,
  onSave,
  onClose,
}: {
  surprise?: boolean;
  onSave: (draft: Partial<Mix>) => void;
  onClose: () => void;
}) {
  const { data } = useShishaStore();
  const ideas = useMemo(() => suggestMixes(data), [data]);
  const liked = useMemo(() => tasteWeights(data.tobaccos), [data.tobaccos]);
  const [visible, setVisible] = useState(PAGE);
  const [picked, setPicked] = useState(() => (surprise ? pickWeighted(ideas) : undefined));

  const others = ideas.filter((i) => i.key !== picked?.key);
  const shown = surprise ? (picked ? [picked] : []) : ideas.slice(0, visible);

  return (
    <Modal
      title={surprise ? 'Surprise me' : 'Suggested mixes'}
      subtitle={
        shown.length > 0 ? 'Everything here can be made from your stash right now' : undefined
      }
      onClose={onClose}
    >
      <div className="space-y-3" aria-live={surprise ? 'polite' : undefined}>
        {shown.length === 0 && <NoIdeas data={data} />}
        {shown.map((idea) => (
          <IdeaCard
            key={idea.key}
            idea={idea}
            reason={reasonFor(idea, liked, data)}
            saved={!ideas.some((i) => i.key === idea.key)}
            onSave={() =>
              onSave({
                name: idea.name,
                ingredients: idea.ingredients,
                tags: idea.tags,
                packing: 'mixed',
                rating: 0,
              })
            }
          />
        ))}
      </div>

      {surprise && picked && others.length > 0 && (
        <button
          type="button"
          onClick={() => setPicked(pickWeighted(others))}
          className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-zinc-700 px-3 py-2 text-sm font-medium text-zinc-200 hover:bg-zinc-800"
        >
          <Dices className="h-4 w-4" /> Another one
        </button>
      )}
      {!surprise && ideas.length > visible && (
        <button
          type="button"
          onClick={() => setVisible((n) => n + PAGE)}
          className="mt-3 w-full rounded-xl border border-zinc-700 px-3 py-2 text-sm font-medium text-zinc-200 hover:bg-zinc-800"
        >
          Show more
        </button>
      )}
    </Modal>
  );
}
