import { Fragment, useDeferredValue, useMemo, useState } from 'react';
import { Ban, Check, Plus } from 'lucide-react';
import { flavorKey } from '../lib/aliases';
import { closestTags, rankByTaste } from '../lib/tasteRank';
import { withOwnDetails } from '../lib/tasteSearch';
import { useCatalog } from '../lib/useCatalog';
import { useShishaStore } from '../store/useShishaStore';
import type { LeafPreference } from '../types/shisha';
import { LeafFilter } from './LeafFilter';
import { Modal } from './Modal';
import { StateBadge, useFlavorActions, useListState, WantButton } from './SimilarFlavors';

const PAGE = 60;

const TASTES = [
  'berry', 'strawberry', 'raspberry', 'blueberry', 'cherry', 'citrus', 'lemon', 'lime', 'orange',
  'grapefruit', 'tropical', 'mango', 'pineapple', 'passion fruit', 'banana', 'coconut', 'melon',
  'watermelon', 'peach', 'apple', 'pear', 'grape', 'mint', 'icy', 'sweet', 'sour', 'creamy',
  'vanilla', 'caramel', 'chocolate', 'dessert', 'candy', 'nutty', 'coffee', 'tea', 'cola',
  'cocktail', 'spicy', 'cinnamon', 'anise', 'floral', 'herbal',
];

type Choice = 'want' | 'avoid';

const CHIP: Record<Choice | 'off', string> = {
  want: 'border-emerald-500/60 bg-emerald-500/15 text-emerald-200',
  avoid: 'border-rose-500/60 bg-rose-500/15 text-rose-200 line-through',
  off: 'border-zinc-700 bg-zinc-950 text-zinc-300 hover:bg-zinc-800',
};

const SPOKEN: Record<Choice | 'off', string> = { want: 'want', avoid: 'avoid', off: 'not used' };

export function TasteFinder({ onClose }: { onClose: () => void }) {
  const { tobaccos, settings } = useShishaStore().data;
  const catalog = useCatalog(tobaccos);
  const listState = useListState();
  const { stateOf, add } = useFlavorActions();
  const [choices, setChoices] = useState<Record<string, Choice>>({});
  const [leaf, setLeaf] = useState<LeafPreference>(settings.leafPreference);
  const [shown, setShown] = useState(PAGE);

  const searchable = useMemo(() => withOwnDetails(catalog, tobaccos), [catalog, tobaccos]);

  // The whole list is searched, so the chips react first and the results follow
  const searched = useDeferredValue(choices);
  const pick = (from: Record<string, Choice>, choice: Choice) =>
    Object.keys(from).filter((taste) => from[taste] === choice);
  const results = useMemo(
    () =>
      rankByTaste(
        searchable,
        pick(searched, 'want'),
        pick(searched, 'avoid'),
        leaf === 'all' ? undefined : leaf,
      ),
    [searchable, searched, leaf],
  );
  const wanted = pick(searched, 'want');
  const wantsAny = wanted.length > 0;
  const exactCount = results.filter((r) => r.exact).length;
  const chosen = Object.keys(choices).length;

  const cycle = (taste: string) => {
    setShown(PAGE);
    setChoices(({ [taste]: now, ...rest }) =>
      now === 'avoid' ? rest : { ...rest, [taste]: now === 'want' ? 'avoid' : 'want' },
    );
  };

  return (
    <Modal
      title="Find by taste"
      subtitle="Tap once for a taste you want, twice for one to avoid, a third time to clear it."
      size="lg"
      onClose={onClose}
    >
      <div className="flex flex-wrap gap-1.5">
        {TASTES.map((taste) => {
          const state = choices[taste] ?? 'off';
          return (
            <button
              key={taste}
              type="button"
              onClick={() => cycle(taste)}
              aria-label={`${taste}: ${SPOKEN[state]}`}
              className={`inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-xs font-medium ${CHIP[state]}`}
            >
              {state === 'want' && <Check className="h-3.5 w-3.5" />}
              {state === 'avoid' && <Ban className="h-3.5 w-3.5" />}
              {taste}
            </button>
          );
        })}
      </div>

      <div className="mt-4">
        <LeafFilter
          value={leaf}
          onChange={(next) => {
            setLeaf(next);
            setShown(PAGE);
          }}
        />
      </div>

      <div className="mt-3 flex items-center justify-between gap-3 border-t border-zinc-800 pt-3">
        <p role="status" className="text-sm font-medium text-zinc-200">
          {wantsAny
            ? `${exactCount} with ${wanted.join(' + ')}, ${results.length - exactCount} similar`
            : 'Pick at least one taste you want.'}
        </p>
        {chosen > 0 && (
          <button
            type="button"
            onClick={() => {
              setChoices({});
              setShown(PAGE);
            }}
            className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
          >
            Clear all
          </button>
        )}
      </div>

      {listState === 'failed' && (
        <p className="mt-2 text-xs text-amber-300">
          The built-in list could not be loaded, so only your own entries are searched. Check your
          connection and open this again.
        </p>
      )}
      {listState === 'loading' && (
        <p className="mt-2 text-xs text-zinc-400">Loading the built-in list...</p>
      )}

      {wantsAny && results.length === 0 && listState !== 'loading' && (
        <div className="mt-3 rounded-2xl border border-dashed border-zinc-800 p-6 text-center text-sm text-zinc-400">
          Nothing we know of comes close to this. Try removing a taste. Some flavors have no known
          taste yet, so they never show up here.
        </div>
      )}

      <ul className="mt-1 divide-y divide-zinc-800">
        {results.slice(0, shown).map(({ flavor, tags, exact }, i) => {
          const state = stateOf(flavor);
          return (
            <Fragment key={flavorKey(flavor.brand, flavor.flavor)}>
            {i === exactCount && (
              <li className="pb-2 pt-5 text-sm font-semibold text-zinc-200">
                Similar tastes, closest first
              </li>
            )}
            <li
              className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0">
                <div className="text-sm font-medium text-zinc-100">
                  <span className="text-zinc-400">{flavor.brand}</span> {flavor.flavor}
                </div>
                <div className="mt-0.5 text-xs text-zinc-400">
                  {flavor.line && `${flavor.line} · `}
                  {tags.join(', ')}
                </div>
                {!exact && (
                  <div className="mt-0.5 text-xs text-zinc-300">
                    Close because of {closestTags(wanted, tags).join(', ')}
                  </div>
                )}
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-2">
                <StateBadge state={state} />
                {state === 'none' && (
                  <WantButton flavor={flavor} onClick={() => add([flavor], 'wishlist')} />
                )}
                {state !== 'tried' && (
                  <button
                    type="button"
                    onClick={() => add([flavor], 'diary')}
                    aria-label={`Add to diary: ${flavor.brand} ${flavor.flavor}`}
                    className="inline-flex items-center gap-1 rounded-lg border border-zinc-700 px-2.5 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
                  >
                    <Plus className="h-3.5 w-3.5" /> Add to diary
                  </button>
                )}
              </div>
            </li>
            </Fragment>
          );
        })}
      </ul>
      {results.length > shown && (
        <button
          type="button"
          onClick={() => setShown((n) => n + PAGE)}
          className="mt-2 w-full rounded-xl border border-zinc-700 px-4 py-2.5 text-sm font-medium text-zinc-200 hover:bg-zinc-800"
        >
          Show more ({results.length - shown} left)
        </button>
      )}
    </Modal>
  );
}
