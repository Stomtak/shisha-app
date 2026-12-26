import { Dices, FlaskConical, Leaf, Plus, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { checkMixAvailability, isTobaccoInStash } from '../lib/stash';
import { useShishaStore } from '../store/useShishaStore';
import type { Mix, Tobacco } from '../types/shisha';
import { MixCard } from './MixesView';
import { MixModal } from './MixModal';
import { SuggestModal } from './SuggestModal';
import { TobaccoCard } from './TobaccosView';
import { TobaccoModal } from './TobaccoModal';

type UnifiedEntry =
  | { kind: 'tobacco'; item: Tobacco; rating: number; updatedAt: string }
  | { kind: 'mix'; item: Mix; rating: number; updatedAt: string };

export function CatalogView() {
  const { data, upsertTobacco, upsertMix } = useShishaStore();
  const [search, setSearch] = useState('');
  const [availableOnly, setAvailableOnly] = useState(false);
  const [kindFilter, setKindFilter] = useState<'all' | 'tobacco' | 'mix'>('all');
  const [editingTobacco, setEditingTobacco] = useState<Tobacco | null | undefined>(undefined);
  const [editingMix, setEditingMix] = useState<Mix | null | undefined>(undefined);

  const [suggesting, setSuggesting] = useState(false);

  const mode = data.settings.stashMode;

  const entries = useMemo<UnifiedEntry[]>(() => {
    const q = search.trim().toLowerCase();
    const list: UnifiedEntry[] = [];

    if (kindFilter !== 'mix') {
      for (const t of data.tobaccos) {
        if (t.deleted) continue;
        if (availableOnly && !isTobaccoInStash(t, mode)) continue;
        if (
          q &&
          !(
            t.brand.toLowerCase().includes(q) ||
            t.flavor.toLowerCase().includes(q) ||
            t.notes.toLowerCase().includes(q) ||
            t.tags.some((tag) => tag.toLowerCase().includes(q))
          )
        ) {
          continue;
        }
        list.push({ kind: 'tobacco', item: t, rating: t.rating, updatedAt: t.updatedAt });
      }
    }

    if (kindFilter !== 'tobacco') {
      for (const m of data.mixes) {
        if (m.deleted) continue;
        if (availableOnly && !checkMixAvailability(m, data.tobaccos, mode).makeable) continue;
        if (
          q &&
          !(
            m.name.toLowerCase().includes(q) ||
            m.notes.toLowerCase().includes(q) ||
            m.tags.some((tag) => tag.toLowerCase().includes(q)) ||
            m.ingredients.some(
              (i) => i.brand.toLowerCase().includes(q) || i.flavor.toLowerCase().includes(q),
            )
          )
        ) {
          continue;
        }
        list.push({ kind: 'mix', item: m, rating: m.rating, updatedAt: m.updatedAt });
      }
    }

    return list.sort((a, b) => b.rating - a.rating || b.updatedAt.localeCompare(a.updatedAt));
  }, [availableOnly, data.mixes, data.tobaccos, kindFilter, mode, search]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-zinc-100">All Tobaccos &amp; Mixes</h1>
          <p className="text-xs text-zinc-400">
            Combined view of your individual tobaccos and mix recipes ({entries.length} items)
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSuggesting(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 px-3 py-2 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
          >
            <Dices className="h-3.5 w-3.5" /> What should I smoke?
          </button>
          <button
            type="button"
            onClick={() => setEditingTobacco(null)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3 py-2 text-xs font-medium text-white hover:bg-rose-500"
          >
            <Plus className="h-3.5 w-3.5" /> Tobacco
          </button>
          <button
            type="button"
            onClick={() => setEditingMix(null)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 px-3 py-2 text-xs font-medium text-white hover:bg-violet-500"
          >
            <Plus className="h-3.5 w-3.5" /> Mix
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search all tobaccos & mixes..."
            className="w-full rounded-xl border border-zinc-800 bg-zinc-900 py-2 pl-9 pr-3 text-sm text-zinc-100 focus:border-rose-500 focus:outline-none"
          />
        </div>

        <div className="flex rounded-xl border border-zinc-800 bg-zinc-900 p-0.5 text-xs">
          {(['all', 'tobacco', 'mix'] as const).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setKindFilter(k)}
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 font-medium capitalize transition ${
                kindFilter === k ? 'bg-zinc-800 text-zinc-100' : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {k === 'tobacco' && <Leaf className="h-3 w-3 text-rose-400" />}
              {k === 'mix' && <FlaskConical className="h-3 w-3 text-violet-400" />}
              {k === 'all' ? 'All' : k === 'tobacco' ? 'Tobaccos' : 'Mixes'}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setAvailableOnly((v) => !v)}
          className={`rounded-xl border px-3 py-2 text-xs font-medium transition ${
            availableOnly
              ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
              : 'border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-zinc-200'
          }`}
        >
          Ready to Smoke
        </button>
      </div>

      {entries.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-zinc-800 p-10 text-center text-sm text-zinc-500">
          Nothing matches your filter.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {entries.map((entry) =>
            entry.kind === 'tobacco' ? (
              <TobaccoCard
                key={`t-${entry.item.id}`}
                tobacco={entry.item}
                onEdit={(t) => setEditingTobacco(t)}
              />
            ) : (
              <MixCard
                key={`m-${entry.item.id}`}
                mix={entry.item}
                onEdit={(m) => setEditingMix(m)}
              />
            ),
          )}
        </div>
      )}

      {suggesting && <SuggestModal onClose={() => setSuggesting(false)} />}

      {editingTobacco !== undefined && (
        <TobaccoModal
          initial={editingTobacco ?? undefined}
          stashMode={mode}
          onSave={upsertTobacco}
          onClose={() => setEditingTobacco(undefined)}
        />
      )}

      {editingMix !== undefined && (
        <MixModal
          initial={editingMix ?? undefined}
          tobaccos={data.tobaccos}
          onSave={upsertMix}
          onClose={() => setEditingMix(undefined)}
        />
      )}
    </div>
  );
}
