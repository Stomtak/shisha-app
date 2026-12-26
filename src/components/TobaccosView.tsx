import { CheckCircle2, Circle, Edit3, Flame, Minus, Plus, Search, ShoppingCart, Star, Trash2, Users } from 'lucide-react';
import { useMemo, useState } from 'react';
import { isTobaccoInStash, isTobaccoLowStock } from '../lib/stash';
import { useShishaStore } from '../store/useShishaStore';
import type { Tobacco } from '../types/shisha';
import { ShoppingListModal } from './ShoppingListModal';
import { TobaccoModal } from './TobaccoModal';

export function TobaccoCard({
  tobacco,
  onEdit,
}: {
  tobacco: Tobacco;
  onEdit: (t: Tobacco) => void;
}) {
  const { data, toggleTobaccoStash, adjustTobaccoGrams, deleteTobacco } = useShishaStore();
  const mode = data.settings.stashMode;
  const inStash = isTobaccoInStash(tobacco, mode);
  const lowStock = isTobaccoLowStock(tobacco, mode, data.settings.lowStockGrams);

  return (
    <div className="flex flex-col justify-between rounded-2xl border border-zinc-800/90 bg-zinc-900/70 p-4 transition hover:border-zinc-700">
      <div>
        <div className="flex items-start justify-between gap-2">
          <div>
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
            <h3 className="mt-0.5 text-base font-semibold text-zinc-100">{tobacco.flavor}</h3>
          </div>

          <div className="flex items-center gap-1 rounded-lg bg-zinc-950 px-2 py-1 text-xs font-semibold">
            <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
            <span className="text-zinc-100">
              {tobacco.rating > 0 ? tobacco.rating.toFixed(1) : '—'}
            </span>
          </div>
        </div>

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
                <span className="text-amber-400">{fr.rating > 0 ? `${fr.rating}/10` : 'note'}</span>
                {fr.notes && <span className="text-zinc-400"> — {fr.notes}</span>}
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="mt-4 flex items-center justify-between gap-2 border-t border-zinc-800/80 pt-3">
        {mode === 'checkmark' ? (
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
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onEdit(tobacco)}
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
            title="Edit"
          >
            <Edit3 className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => deleteTobacco(tobacco.id)}
            className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-800 hover:text-rose-400"
            title="Delete"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}

export function TobaccosView() {
  const { data, upsertTobacco } = useShishaStore();
  const [search, setSearch] = useState('');
  const [stashOnly, setStashOnly] = useState(false);
  const [sortBy, setSortBy] = useState<'rating' | 'brand' | 'recent'>('rating');
  const [modalOpen, setModalOpen] = useState(false);
  const [shoppingOpen, setShoppingOpen] = useState(false);
  const [editing, setEditing] = useState<Tobacco | undefined>();

  const mode = data.settings.stashMode;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.tobaccos
      .filter((t) => !t.deleted)
      .filter((t) => (stashOnly ? isTobaccoInStash(t, mode) : true))
      .filter((t) => {
        if (!q) return true;
        return (
          t.brand.toLowerCase().includes(q) ||
          t.flavor.toLowerCase().includes(q) ||
          (t.line ?? '').toLowerCase().includes(q) ||
          t.notes.toLowerCase().includes(q) ||
          t.tags.some((tag) => tag.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => {
        if (sortBy === 'rating') return b.rating - a.rating;
        if (sortBy === 'brand') return `${a.brand} ${a.flavor}`.localeCompare(`${b.brand} ${b.flavor}`);
        return b.updatedAt.localeCompare(a.updatedAt);
      });
  }, [data.tobaccos, mode, search, sortBy, stashOnly]);

  const inStashCount = data.tobaccos.filter((t) => !t.deleted && isTobaccoInStash(t, mode)).length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-zinc-100">Tobacco Diary</h1>
          <p className="text-xs text-zinc-400">
            {filtered.length} shown · {inStashCount} in stash ({mode === 'grams' ? 'grams mode' : 'checkmark mode'})
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShoppingOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 px-3.5 py-2 text-sm font-medium text-zinc-200 hover:bg-zinc-800"
          >
            <ShoppingCart className="h-4 w-4" /> Shopping List
          </button>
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
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search brand, flavor, tag, notes..."
            className="w-full rounded-xl border border-zinc-800 bg-zinc-900 py-2 pl-9 pr-3 text-sm text-zinc-100 focus:border-rose-500 focus:outline-none"
          />
        </div>
        <button
          type="button"
          onClick={() => setStashOnly((v) => !v)}
          className={`rounded-xl border px-3 py-2 text-xs font-medium transition ${
            stashOnly
              ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
              : 'border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-zinc-200'
          }`}
        >
          In Stash Only
        </button>
        <select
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
          No tobaccos match your filter. Add one or clear your search.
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

      {shoppingOpen && <ShoppingListModal onClose={() => setShoppingOpen(false)} />}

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
