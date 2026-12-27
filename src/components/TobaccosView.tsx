import {
  Check,
  CheckCircle2,
  Circle,
  Edit3,
  Flame,
  GitCompare,
  Library,
  Minus,
  Pin,
  Plus,
  ScanBarcode,
  Search,
  ShoppingCart,
  Sparkles,
  Trash2,
  Users,
  Dices,
  Swords,
  Zap,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { otherNames } from '../lib/aliases';
import { daysOpen, isStale } from '../lib/freshness';
import { isTobaccoInStash, isTobaccoLowStock } from '../lib/stash';
import { matchesWords, searchWords } from '../lib/textMatch';
import { offerUndo, onceOnly } from '../lib/undo';
import { useShishaStore } from '../store/useShishaStore';
import type { Tobacco } from '../types/shisha';
import { BrandBrowser } from './BrandBrowser';
import { CompareModal } from './CompareModal';
import { PackScanner } from './PackScanner';
import { RatingBadge, RatingText } from './Rating';
import { ShoppingListModal } from './ShoppingListModal';
import { useFeatures } from '../store/useFeatures';
import { DuelModal } from './DuelModal';
import { PrepareHookah } from './PrepareHookah';
import { QuickRateModal } from './QuickRateModal';
import { RunningSessions } from './RunningSessions';
import { RunningTimers } from './RunningTimers';
import { SmokeButton } from './SmokeButton';
import { SuggestModal } from './SuggestModal';
import { TasteFinder } from './TasteFinder';
import { TobaccoDetail } from './TobaccoDetail';
import { TobaccoModal } from './TobaccoModal';
import { TobaccoPhoto } from './TobaccoPhoto';

/** What a bought pack weighs when nobody said otherwise, same as the shopping list */
const PACK_GRAMS = 50;

const BADGE = 'rounded px-1.5 py-0.5 text-[11px] font-medium';

const openLabel = (days: number) =>
  days === 0 ? 'Opened today' : `Open ${days} ${days === 1 ? 'day' : 'days'}`;

export function TobaccoCard({
  tobacco,
  onEdit,
}: {
  tobacco: Tobacco;
  onEdit: (t: Tobacco) => void;
}) {
  const { data, patchTobacco, toggleTobaccoStash, adjustTobaccoGrams, deleteTobacco } = useShishaStore();
  const mode = data.settings.stashMode;
  const inStash = isTobaccoInStash(tobacco, mode);
  const lowStock = isTobaccoLowStock(tobacco, mode, data.settings.lowStockGrams);
  const [detailOpen, setDetailOpen] = useState(false);
  const name = `${tobacco.brand} ${tobacco.flavor}`;
  const opened = !tobacco.wishlist && inStash ? daysOpen(tobacco) : null;
  const stale = isStale(tobacco, data.settings.staleAfterDays);

  const gotIt = () =>
    onceOnly(() => {
      patchTobacco(tobacco.id, {
        wishlist: false,
        inStash: true,
        grams: tobacco.grams > 0 ? tobacco.grams : (tobacco.packGrams ?? PACK_GRAMS),
        openedAt: undefined, // a new pack, still closed
      });
      offerUndo(`${tobacco.flavor} is in your stash`, () => patchTobacco(tobacco.id, tobacco));
    });

  const remove = () =>
    onceOnly(() => {
      deleteTobacco(tobacco.id);
      offerUndo(`${tobacco.flavor} deleted`, () => patchTobacco(tobacco.id, { deleted: false }));
    });

  return (
    <div className="flex flex-col justify-between rounded-2xl border border-zinc-800/90 bg-zinc-900/70 p-4 transition hover:border-zinc-700">
      <div>
        <div className="flex items-start gap-3">
          <TobaccoPhoto
            tobaccoId={tobacco.id}
            alt=""
            className="h-14 w-14 shrink-0 rounded-xl border border-zinc-800 object-cover"
          />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-semibold uppercase tracking-wide text-rose-400">
                {tobacco.brand}
              </span>
              {tobacco.line && (
                <span className="rounded bg-zinc-800 px-1.5 py-0.5 text-[10px] text-zinc-400">
                  {tobacco.line}
                </span>
              )}
              {tobacco.leafType && (
                <span className="rounded bg-zinc-800/80 px-1.5 py-0.5 text-[10px] capitalize text-zinc-400">
                  {tobacco.leafType}
                </span>
              )}
            </div>
            <h3 className="mt-0.5 text-base font-semibold text-zinc-100">
              <button
                type="button"
                onClick={() => setDetailOpen(true)}
                className="break-words text-left hover:text-rose-300 hover:underline"
              >
                {tobacco.flavor}
              </button>
            </h3>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            {!tobacco.wishlist && <RatingBadge rating={tobacco.rating} />}
            <button
              type="button"
              onClick={() => patchTobacco(tobacco.id, { pinned: !tobacco.pinned })}
              aria-pressed={tobacco.pinned === true}
              aria-label={`Pin ${name}`}
              title={tobacco.pinned ? 'Unpin' : 'Pin to the top'}
              className={`rounded-lg p-1.5 hover:bg-zinc-800 ${
                tobacco.pinned ? 'text-rose-400' : 'text-zinc-500 hover:text-zinc-200'
              }`}
            >
              <Pin className={`h-4 w-4 ${tobacco.pinned ? 'fill-current' : ''}`} />
            </button>
          </div>
        </div>

        {(tobacco.wishlist || tobacco.buyAgain !== undefined || opened !== null) && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {tobacco.wishlist && (
              <span className={`${BADGE} bg-sky-500/15 text-sky-300`}>Want to try</span>
            )}
            {!tobacco.wishlist && tobacco.buyAgain === true && (
              <span className={`${BADGE} bg-emerald-500/15 text-emerald-300`}>Buy again</span>
            )}
            {!tobacco.wishlist && tobacco.buyAgain === false && (
              <span className={`${BADGE} bg-zinc-800 text-zinc-300`}>Won&apos;t buy again</span>
            )}
            {opened !== null && (
              <span
                className={`${BADGE} ${stale ? 'bg-amber-500/15 text-amber-300' : 'bg-zinc-800 text-zinc-400'}`}
              >
                {openLabel(opened)}
              </span>
            )}
          </div>
        )}

        {tobacco.notes && (
          <p className="mt-2 line-clamp-3 text-xs leading-relaxed text-zinc-400">{tobacco.notes}</p>
        )}

        {tobacco.tags.length > 0 && (
          <div className="mt-2.5 flex flex-wrap gap-1">
            {tobacco.tags.map((tag) => (
              <span
                key={tag}
                className="rounded-full border border-zinc-800 bg-zinc-950 px-2 py-0.5 text-[11px] text-zinc-400"
              >
                #{tag}
              </span>
            ))}
          </div>
        )}

        {(tobacco.strength || tobacco.heatResistance) && (
          <div className="mt-2.5 flex items-center gap-3 text-[11px] text-zinc-500">
            {tobacco.strength && <span>Strength: {tobacco.strength}/5</span>}
            {tobacco.heatResistance && (
              <span className="inline-flex items-center gap-0.5">
                <Flame className="h-3 w-3 text-amber-500" /> Heat: {tobacco.heatResistance}/5
              </span>
            )}
          </div>
        )}

        {tobacco.friendRatings && tobacco.friendRatings.length > 0 && (
          <div className="mt-2.5 space-y-1 rounded-xl border border-zinc-800/80 bg-zinc-950/70 p-2">
            <div className="flex items-center gap-1 text-[10px] font-medium uppercase tracking-wide text-zinc-500">
              <Users className="h-3 w-3" /> Friend Ratings
            </div>
            {tobacco.friendRatings.map((fr) => (
              <div key={fr.author} className="text-xs text-zinc-300">
                <span className="font-medium text-zinc-200">{fr.author}:</span>{' '}
                <span className="text-amber-400">{fr.rating > 0 ? <RatingText rating={fr.rating} /> : 'note'}</span>
                {fr.notes && <span className="text-zinc-400"> — {fr.notes}</span>}
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-zinc-800/80 pt-3">
        {tobacco.wishlist ? (
          <button
            type="button"
            onClick={gotIt}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500/15 px-2.5 py-1.5 text-xs font-medium text-emerald-300 hover:bg-emerald-500/25"
          >
            <Check className="h-4 w-4" /> Got it
          </button>
        ) : mode === 'checkmark' ? (
          <button
            type="button"
            onClick={() => toggleTobaccoStash(tobacco.id)}
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
              inStash
                ? 'bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                : 'bg-zinc-800 text-zinc-400 hover:bg-zinc-700 hover:text-zinc-200'
            }`}
          >
            {inStash ? <CheckCircle2 className="h-4 w-4" /> : <Circle className="h-4 w-4" />}
            {inStash ? 'In Stash' : 'Out of Stock'}
          </button>
        ) : (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => adjustTobaccoGrams(tobacco.id, tobacco.grams - 15)}
              className="rounded-lg border border-zinc-700 bg-zinc-950 p-1 text-zinc-300 hover:bg-zinc-800"
              title="Subtract 15g (1 bowl)"
              aria-label={`Subtract 15g of ${name}`}
            >
              <Minus className="h-3.5 w-3.5" />
            </button>
            <span
              className={`min-w-[3.5rem] rounded-lg px-2 py-1 text-center text-xs font-semibold ${
                !inStash
                  ? 'bg-zinc-800 text-zinc-500'
                  : lowStock
                    ? 'bg-amber-500/15 text-amber-300'
                    : 'bg-emerald-500/15 text-emerald-300'
              }`}
            >
              {tobacco.grams}g
            </span>
            <button
              type="button"
              onClick={() => adjustTobaccoGrams(tobacco.id, tobacco.grams + 25)}
              className="rounded-lg border border-zinc-700 bg-zinc-950 p-1 text-zinc-300 hover:bg-zinc-800"
              title="Add 25g"
              aria-label={`Add 25g of ${name}`}
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        <div className="ml-auto flex items-center gap-1">
          {!tobacco.wishlist && <SmokeButton tobacco={tobacco} />}
          <button
            type="button"
            onClick={() => onEdit(tobacco)}
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
            title="Edit"
            aria-label={`Edit ${name}`}
          >
            <Edit3 className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={remove}
            className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-800 hover:text-rose-400"
            title="Delete"
            aria-label={`Delete ${name}`}
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>

      {detailOpen && <TobaccoDetail tobaccoId={tobacco.id} onClose={() => setDetailOpen(false)} />}
    </div>
  );
}

type StashFilter = 'all' | 'stash' | 'want';
type Tool = 'gamba' | 'brands' | 'taste' | 'scan' | 'compare' | 'duels' | 'rate' | 'shopping';

const FILTERS: Array<{ value: StashFilter; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'stash', label: 'In stash' },
  { value: 'want', label: 'Want to try' },
];

const TOOLS: Array<{ id: Tool; label: string; icon: typeof Plus }> = [
  { id: 'gamba', label: 'What should I smoke?', icon: Dices },
  { id: 'brands', label: 'Browse brands', icon: Library },
  { id: 'taste', label: 'Find by taste', icon: Sparkles },
  { id: 'scan', label: 'Scan pack', icon: ScanBarcode },
  { id: 'compare', label: 'Compare', icon: GitCompare },
  { id: 'duels', label: 'Duels', icon: Swords },
  { id: 'rate', label: 'Quick rating', icon: Zap },
  { id: 'shopping', label: 'Shopping List', icon: ShoppingCart },
];

/** `home` when it is the first tab, which also starts the routine and shows running timers. */
export function TobaccosView({ home }: { home: boolean }) {
  const { data, upsertTobacco } = useShishaStore();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<StashFilter>('all');
  const [sortBy, setSortBy] = useState<'rating' | 'brand' | 'recent'>('rating');
  const [modalOpen, setModalOpen] = useState(false);
  const [tool, setTool] = useState<Tool | null>(null);
  const closeTool = () => setTool(null);
  const [editing, setEditing] = useState<Tobacco | undefined>();

  const mode = data.settings.stashMode;

  const filtered = useMemo(() => {
    const words = searchWords(search);
    return data.tobaccos
      .filter((t) => !t.deleted)
      .filter((t) => {
        if (filter === 'want') return t.wishlist;
        return filter === 'all' || (!t.wishlist && isTobaccoInStash(t, mode));
      })
      .filter((t) =>
        matchesWords(words, [
          t.brand,
          t.flavor,
          ...otherNames(t.brand, t.flavor),
          t.line,
          t.notes,
          ...t.tags,
        ]),
      )
      .sort((a, b) => {
        if (!a.pinned !== !b.pinned) return a.pinned ? -1 : 1;
        if (sortBy === 'rating') return b.rating - a.rating;
        if (sortBy === 'brand') return `${a.brand} ${a.flavor}`.localeCompare(`${b.brand} ${b.flavor}`);
        return b.updatedAt.localeCompare(a.updatedAt);
      });
  }, [data.tobaccos, mode, search, sortBy, filter]);

  const inStashCount = data.tobaccos.filter(
    (t) => !t.wishlist && isTobaccoInStash(t, mode),
  ).length;

  const on = useFeatures();
  // The first tab always has the gamba button, so it isn't here twice
  const tools = TOOLS.filter((t) => home || t.id !== 'gamba');

  return (
    <div className="space-y-4">
      {home && on.prepare && <PrepareHookah />}
      {home && on.sessions && <RunningSessions />}
      {home && <RunningTimers />}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-zinc-100">Tobacco Diary</h1>
          <p className="text-xs text-zinc-400">
            {filtered.length} shown · {inStashCount} in stash ({mode === 'grams' ? 'grams mode' : 'checkmark mode'})
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setEditing(undefined);
            setModalOpen(true);
          }}
          className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-2 text-sm font-medium text-white shadow hover:bg-rose-500"
        >
          <Plus className="h-4 w-4" /> Add Tobacco
        </button>
      </div>

      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0">
        {tools.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setTool(id)}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-zinc-700 px-3 py-2 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
          >
            <Icon className="h-4 w-4 text-zinc-400" /> {label}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Search tobaccos"
            placeholder="Search brand, flavor, tag, notes..."
            className="w-full rounded-xl border border-zinc-800 bg-zinc-900 py-2 pl-9 pr-3 text-sm text-zinc-100 focus:border-rose-500 focus:outline-none"
          />
        </div>
        <div
          role="group"
          aria-label="Show"
          className="flex rounded-xl border border-zinc-800 bg-zinc-900 p-0.5 text-xs"
        >
          {FILTERS.map(({ value, label }) => (
            <button
              key={value}
              type="button"
              aria-pressed={filter === value}
              onClick={() => setFilter(value)}
              className={`rounded-lg px-2.5 py-1.5 font-medium transition ${
                filter === value ? 'bg-zinc-800 text-zinc-100' : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <select
          aria-label="Sort"
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as 'rating' | 'brand' | 'recent')}
          className="rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-zinc-200 focus:border-rose-500 focus:outline-none"
        >
          <option value="rating">Sort: Rating</option>
          <option value="brand">Sort: A-Z</option>
          <option value="recent">Sort: Recent</option>
        </select>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-zinc-800 p-10 text-center text-sm text-zinc-500">
          {filter === 'want' && !search.trim()
            ? 'Nothing on your list yet. Add a tobacco and turn on "I want to try this".'
            : 'No tobaccos match your filter. Add one or clear your search.'}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((t) => (
            <TobaccoCard
              key={t.id}
              tobacco={t}
              onEdit={(item) => {
                setEditing(item);
                setModalOpen(true);
              }}
            />
          ))}
        </div>
      )}

      {tool === 'gamba' && <SuggestModal onClose={closeTool} />}
      {tool === 'duels' && <DuelModal onClose={closeTool} />}
      {tool === 'rate' && <QuickRateModal onClose={closeTool} />}
      {tool === 'brands' && <BrandBrowser onClose={closeTool} />}
      {tool === 'taste' && <TasteFinder onClose={closeTool} />}
      {tool === 'scan' && <PackScanner onClose={closeTool} />}
      {tool === 'compare' && <CompareModal onClose={closeTool} />}
      {tool === 'shopping' && <ShoppingListModal onClose={closeTool} />}

      {modalOpen && (
        <TobaccoModal
          initial={editing}
          stashMode={mode}
          onSave={upsertTobacco}
          onClose={() => setModalOpen(false)}
        />
      )}
    </div>
  );
}
