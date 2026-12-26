import { CheckCircle2, Edit3, FlaskConical, Plus, Scale, Search, Star, Trash2, Users } from 'lucide-react';
import { useMemo, useState } from 'react';
import { splitBowl } from '../lib/insights';
import { checkMixAvailability } from '../lib/stash';
import { useShishaStore } from '../store/useShishaStore';
import type { Mix } from '../types/shisha';
import { MixModal } from './MixModal';

const DEFAULT_BOWL_GRAMS = 18;

export function MixCard({ mix, onEdit }: { mix: Mix; onEdit: (m: Mix) => void }) {
  const { data, deleteMix } = useShishaStore();
  const [weighing, setWeighing] = useState(false);
  const [bowlGramsText, setBowlGramsText] = useState(String(DEFAULT_BOWL_GRAMS));
  const grams = splitBowl(
    mix.ingredients.map((i) => i.percentage),
    Number(bowlGramsText) || 0,
  );
  const availability = checkMixAvailability(mix, data.tobaccos, data.settings.stashMode);

  return (
    <div className="flex flex-col justify-between rounded-2xl border border-zinc-800/90 bg-zinc-900/70 p-4 transition hover:border-zinc-700">
      <div>
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="flex items-center gap-1.5">
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-violet-400">
                <FlaskConical className="h-3 w-3" /> Mix
              </span>
              {mix.createdBy && (
                <span className="rounded bg-zinc-800 px-1.5 py-0.5 text-[10px] text-zinc-400">
                  by {mix.createdBy}
                </span>
              )}
            </div>
            <h3 className="mt-0.5 text-base font-semibold text-zinc-100">{mix.name}</h3>
          </div>

          <div className="flex items-center gap-1 rounded-lg bg-zinc-950 px-2 py-1 text-xs font-semibold">
            <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
            <span className="text-zinc-100">{mix.rating > 0 ? mix.rating.toFixed(1) : '—'}</span>
          </div>
        </div>

        <div className="mt-3 space-y-1.5">
          {mix.ingredients.map((ing, i) => (
            <div key={i} className="space-y-0.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-zinc-200">
                  <span className="text-zinc-400">{ing.brand}</span> {ing.flavor}
                </span>
                <span className="font-semibold text-violet-300">
                  {weighing && <span className="mr-2 text-zinc-100">{grams[i]}g</span>}
                  {ing.percentage}%
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-rose-500 to-violet-500"
                  style={{ width: `${Math.min(100, ing.percentage)}%` }}
                />
              </div>
            </div>
          ))}
        </div>

        {weighing && (
          <label className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-300">
            Bowl size in grams
            <input
              type="number"
              min={1}
              max={200}
              value={bowlGramsText}
              onChange={(e) => setBowlGramsText(e.target.value)}
              className="w-20 rounded-lg border border-zinc-700 bg-zinc-900 px-2 py-1 text-right text-sm text-zinc-100 focus:border-violet-500 focus:outline-none"
            />
          </label>
        )}

        {(mix.bowl || mix.pack || mix.coals) && (
          <div className="mt-3 flex flex-wrap gap-1.5 text-[11px] text-zinc-400">
            {mix.bowl && <span className="rounded-md bg-zinc-950 px-2 py-0.5">Bowl: {mix.bowl}</span>}
            {mix.pack && <span className="rounded-md bg-zinc-950 px-2 py-0.5">Pack: {mix.pack}</span>}
            {mix.coals && <span className="rounded-md bg-zinc-950 px-2 py-0.5">Coals: {mix.coals}</span>}
          </div>
        )}

        {mix.notes && (
          <p className="mt-2.5 text-xs leading-relaxed text-zinc-400">{mix.notes}</p>
        )}

        {mix.tags.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1">
            {mix.tags.map((tag) => (
              <span
                key={tag}
                className="rounded-full border border-zinc-800 bg-zinc-950 px-2 py-0.5 text-[11px] text-zinc-400"
              >
                #{tag}
              </span>
            ))}
          </div>
        )}

        {mix.friendRatings && mix.friendRatings.length > 0 && (
          <div className="mt-2.5 space-y-1 rounded-xl border border-zinc-800/80 bg-zinc-950/70 p-2">
            <div className="flex items-center gap-1 text-[10px] font-medium uppercase tracking-wide text-zinc-500">
              <Users className="h-3 w-3" /> Friend Ratings
            </div>
            {mix.friendRatings.map((fr) => (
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
        <span
          className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium ${
            availability.makeable
              ? 'bg-emerald-500/15 text-emerald-300'
              : 'bg-zinc-800 text-zinc-400'
          }`}
        >
          {availability.makeable && <CheckCircle2 className="h-3.5 w-3.5" />}
          {availability.makeable
            ? 'Makeable Now'
            : `${availability.availableCount}/${availability.totalCount} in stash`}
        </span>

        <div className="flex items-center gap-1">
          <button
            type="button"
            aria-pressed={weighing}
            onClick={() => setWeighing((v) => !v)}
            className={`inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium ${
              weighing
                ? 'bg-violet-500/20 text-violet-200'
                : 'text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100'
            }`}
            title="Show grams per ingredient"
          >
            <Scale className="h-4 w-4" /> Grams
          </button>
          <button
            type="button"
            onClick={() => onEdit(mix)}
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
            title="Edit"
          >
            <Edit3 className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => deleteMix(mix.id)}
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

export function MixesView() {
  const { data, upsertMix } = useShishaStore();
  const [search, setSearch] = useState('');
  const [makeableOnly, setMakeableOnly] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Mix | undefined>();

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.mixes
      .filter((m) => !m.deleted)
      .filter((m) =>
        makeableOnly
          ? checkMixAvailability(m, data.tobaccos, data.settings.stashMode).makeable
          : true,
      )
      .filter((m) => {
        if (!q) return true;
        return (
          m.name.toLowerCase().includes(q) ||
          m.notes.toLowerCase().includes(q) ||
          m.tags.some((t) => t.toLowerCase().includes(q)) ||
          m.ingredients.some(
            (i) => i.brand.toLowerCase().includes(q) || i.flavor.toLowerCase().includes(q),
          )
        );
      })
      .sort((a, b) => b.rating - a.rating);
  }, [data.mixes, data.tobaccos, data.settings.stashMode, makeableOnly, search]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-zinc-100">Mixes &amp; Recipes</h1>
          <p className="text-xs text-zinc-400">
            {filtered.length} recipes · ratios, packing notes, and live stash check
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setEditing(undefined);
            setModalOpen(true);
          }}
          className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 px-3.5 py-2 text-sm font-medium text-white shadow hover:bg-violet-500"
        >
          <Plus className="h-4 w-4" /> New Mix
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search mix name, ingredient, tag..."
            className="w-full rounded-xl border border-zinc-800 bg-zinc-900 py-2 pl-9 pr-3 text-sm text-zinc-100 focus:border-violet-500 focus:outline-none"
          />
        </div>
        <button
          type="button"
          onClick={() => setMakeableOnly((v) => !v)}
          className={`rounded-xl border px-3 py-2 text-xs font-medium transition ${
            makeableOnly
              ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
              : 'border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-zinc-200'
          }`}
        >
          Makeable From Stash
        </button>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-zinc-800 p-10 text-center text-sm text-zinc-500">
          No mixes match your filter. Create a recipe or ask your AI agent via MCP to cook one from your stash.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((m) => (
            <MixCard
              key={m.id}
              mix={m}
              onEdit={(item) => {
                setEditing(item);
                setModalOpen(true);
              }}
            />
          ))}
        </div>
      )}

      {modalOpen && (
        <MixModal
          initial={editing}
          tobaccos={data.tobaccos}
          onSave={upsertMix}
          onClose={() => setModalOpen(false)}
        />
      )}
    </div>
  );
}
