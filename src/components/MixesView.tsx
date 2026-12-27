import {
  CheckCircle2,
  Dices,
  Edit3,
  FlaskConical,
  Lightbulb,
  Pin,
  Plus,
  Scale,
  Search,
  Trash2,
  Users,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { splitBowl } from '../lib/insights';
import { findSubstitutes, mixStrength, type SubstituteMatch } from '../lib/mixing';
import { checkMixAvailability } from '../lib/stash';
import { offerUndo, onceOnly } from '../lib/undo';
import { useShishaStore } from '../store/useShishaStore';
import type { Mix } from '../types/shisha';
import { BowlDrawing } from './BowlDrawing';
import { SmokeButton } from './SmokeButton';
import { MixDonut, MixSwatch } from './MixDonut';
import { MAX_BOWL_GRAMS, MixGrams } from './MixGrams';
import { MixIdeas } from './MixIdeas';
import { MixModal } from './MixModal';
import { RatingBadge, RatingText } from './Rating';

const DEFAULT_BOWL_GRAMS = 18;

export function MixCard({
  mix,
  onEdit,
  onTaken,
}: {
  mix: Mix;
  onEdit: (m: Mix) => void;
  /** Grams were taken from the stash, which can make the mix no longer makeable */
  onTaken?: () => void;
}) {
  const { data, deleteMix, patchMix, updateSettings, upsertMix } = useShishaStore();
  const [weighing, setWeighing] = useState(false);
  /** Only while the field is being edited */
  const [typedSize, setTypedSize] = useState<string | null>(null);
  const [swap, setSwap] = useState<Partial<Mix> | null>(null);

  const lastSize = data.settings.lastBowlGrams || DEFAULT_BOWL_GRAMS;
  const sizeText = typedSize ?? String(lastSize);
  const size = Math.min(MAX_BOWL_GRAMS, Math.max(0, Math.round(Number(sizeText) || 0)));
  const grams = splitBowl(
    mix.ingredients.map((i) => i.percentage),
    size,
  );
  const commitSize = (next: number) => {
    setTypedSize(null);
    if (next > 0 && next !== data.settings.lastBowlGrams) updateSettings({ lastBowlGrams: next });
  };

  const { availability, substitutes } = useMemo(() => {
    const found = checkMixAvailability(mix, data.tobaccos, data.settings.stashMode);
    return {
      availability: found,
      substitutes: findSubstitutes(found.missingIngredients, mix, data),
    };
  }, [mix, data]);

  const applySubstitute = ({ ingredient, tobacco }: SubstituteMatch) =>
    setSwap({
      ingredients: mix.ingredients.map((i) =>
        i === ingredient
          ? {
              tobaccoId: tobacco.id,
              brand: tobacco.brand,
              flavor: tobacco.flavor,
              percentage: i.percentage,
            }
          : i,
      ),
    });

  const shares = mix.ingredients.map((i) => ({ name: i.flavor, percentage: i.percentage }));
  const strength = mixStrength(mix.ingredients, data.tobaccos);
  const versionCount = (mix.versions?.length ?? 0) + 1;
  const details = [
    strength !== null && `Strength: about ${strength.toFixed(1)} / 5`,
    versionCount > 1 && `${versionCount} versions`,
    mix.bowl && `Bowl: ${mix.bowl}`,
    mix.pack && `Pack: ${mix.pack}`,
    mix.coals && `Coals: ${mix.coals}`,
  ].filter((d): d is string => Boolean(d));

  return (
    <div className="flex min-w-0 flex-col justify-between rounded-2xl border border-zinc-800/90 bg-zinc-900/70 p-4 transition hover:border-zinc-700">
      <div>
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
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
            <h3 className="mt-0.5 break-words text-base font-semibold text-zinc-100">{mix.name}</h3>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              aria-pressed={Boolean(mix.pinned)}
              aria-label={`Pin ${mix.name}`}
              title={mix.pinned ? 'Unpin' : 'Pin to the top'}
              onClick={() => patchMix(mix.id, { pinned: !mix.pinned })}
              className={`rounded-lg p-1.5 hover:bg-zinc-800 ${
                mix.pinned ? 'text-violet-300' : 'text-zinc-500 hover:text-zinc-100'
              }`}
            >
              <Pin className={`h-4 w-4 ${mix.pinned ? 'fill-current' : ''}`} />
            </button>
            <RatingBadge rating={mix.rating} />
          </div>
        </div>

        <div className="mt-3 flex items-center gap-4">
          <MixDonut shares={shares} size={88} />
          <ul className="min-w-0 flex-1 space-y-1.5 text-xs">
            {mix.ingredients.map((ing, i) => (
              <li key={i} className="flex items-center gap-2">
                <MixSwatch index={i} />
                <span className="min-w-0 flex-1 break-words text-zinc-200">
                  <span className="text-zinc-400">{ing.brand}</span> {ing.flavor}
                </span>
                {weighing && (
                  <span className="whitespace-nowrap font-semibold text-violet-200">
                    {grams[i]} g
                  </span>
                )}
                <span className="font-semibold text-zinc-100">{ing.percentage}%</span>
              </li>
            ))}
          </ul>
        </div>

        {(mix.packing === 'layers' || mix.packing === 'sections') && (
          <div className="mt-3 flex items-center gap-4 text-xs text-zinc-400">
            <BowlDrawing shares={shares} packing={mix.packing} bowl={mix.bowl} pack={mix.pack} />
            <p className="min-w-0 flex-1">
              {mix.packing === 'layers'
                ? `In layers, ${mix.ingredients[0]?.flavor ?? 'the first one'} at the bottom.`
                : 'In sections, seen from above.'}
            </p>
          </div>
        )}

        {weighing && (
          <MixGrams
            mix={mix}
            grams={grams}
            size={size}
            sizeText={sizeText}
            onType={setTypedSize}
            onCommit={commitSize}
            onTaken={onTaken}
          />
        )}

        {details.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5 text-[11px] text-zinc-400">
            {details.map((d) => (
              <span key={d} className="rounded-md bg-zinc-950 px-2 py-0.5">
                {d}
              </span>
            ))}
          </div>
        )}

        {availability.missingIngredients.length > 0 && (
          <div className="mt-3 space-y-2 rounded-xl border border-zinc-800/80 bg-zinc-950/70 p-2.5 text-xs">
            <p className="text-zinc-400">
              Not in your stash:{' '}
              <span className="text-zinc-200">
                {availability.missingIngredients.map((i) => `${i.brand} ${i.flavor}`).join(', ')}
              </span>
            </p>
            {substitutes.map((s) => (
              <div key={s.tobacco.id} className="flex items-center justify-between gap-2">
                <p className="min-w-0 text-zinc-300">
                  Instead of {s.ingredient.flavor}, try{' '}
                  <span className="font-medium text-zinc-100">{s.tobacco.flavor}</span> from your
                  stash.
                </p>
                <button
                  type="button"
                  aria-label={`Use it: ${s.tobacco.flavor} instead of ${s.ingredient.flavor}`}
                  onClick={() => applySubstitute(s)}
                  className="shrink-0 rounded-lg border border-zinc-700 px-2.5 py-1.5 font-medium text-zinc-200 hover:bg-zinc-800"
                >
                  Use it
                </button>
              </div>
            ))}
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
                <span className="text-amber-400">{fr.rating > 0 ? <RatingText rating={fr.rating} /> : 'note'}</span>
                {fr.notes && <span className="text-zinc-400"> — {fr.notes}</span>}
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-zinc-800/80 pt-3">
        <span
          className={`inline-flex whitespace-nowrap items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium ${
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

        <div className="ml-auto flex items-center gap-1">
          <SmokeButton mix={mix} />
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
            aria-label={`Edit ${mix.name}`}
            title="Edit"
          >
            <Edit3 className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() =>
              onceOnly(() => {
                deleteMix(mix.id);
                offerUndo(`${mix.name} deleted`, () => patchMix(mix.id, { deleted: false }));
              })
            }
            className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-800 hover:text-rose-400"
            aria-label={`Delete ${mix.name}`}
            title="Delete"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>

      {swap && (
        <MixModal
          initial={mix}
          draft={swap}
          tobaccos={data.tobaccos}
          onSave={upsertMix}
          onClose={() => setSwap(null)}
        />
      )}
    </div>
  );
}

export function MixesView() {
  const { data, upsertMix } = useShishaStore();
  const [search, setSearch] = useState('');
  const [makeableOnly, setMakeableOnly] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Mix | undefined>();
  const [draft, setDraft] = useState<Partial<Mix> | undefined>();
  const [ideas, setIdeas] = useState<'list' | 'surprise' | null>(null);
  /** Stays listed after its grams were taken, so that can still be undone */
  const [takenId, setTakenId] = useState<string | null>(null);

  const openEditor = (mix?: Mix, prefill?: Partial<Mix>) => {
    setEditing(mix);
    setDraft(prefill);
    setModalOpen(true);
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.mixes
      .filter((m) => !m.deleted)
      .filter((m) =>
        makeableOnly
          ? m.id === takenId ||
            checkMixAvailability(m, data.tobaccos, data.settings.stashMode).makeable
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
      .sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)) || b.rating - a.rating);
  }, [data.mixes, data.tobaccos, data.settings.stashMode, makeableOnly, search, takenId]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-zinc-100">Mixes &amp; Recipes</h1>
          <p className="text-xs text-zinc-400">
            {filtered.length} recipes · ratios, packing notes, and live stash check
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setIdeas('list')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 px-3 py-2 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
          >
            <Lightbulb className="h-3.5 w-3.5" /> Suggest mixes
          </button>
          <button
            type="button"
            onClick={() => setIdeas('surprise')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 px-3 py-2 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
          >
            <Dices className="h-3.5 w-3.5" /> Surprise me
          </button>
          <button
            type="button"
            onClick={() => openEditor()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 px-3 py-2 text-xs font-medium text-white shadow hover:bg-violet-500"
          >
            <Plus className="h-3.5 w-3.5" /> New Mix
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Search mixes"
            placeholder="Search mix name, ingredient, tag..."
            className="w-full rounded-xl border border-zinc-800 bg-zinc-900 py-2 pl-9 pr-3 text-sm text-zinc-100 focus:border-violet-500 focus:outline-none"
          />
        </div>
        <button
          type="button"
          aria-pressed={makeableOnly}
          onClick={() => {
            setTakenId(null);
            setMakeableOnly((v) => !v);
          }}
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
              onEdit={(item) => openEditor(item)}
              onTaken={() => setTakenId(m.id)}
            />
          ))}
        </div>
      )}

      {ideas && (
        <MixIdeas
          surprise={ideas === 'surprise'}
          onSave={(idea) => openEditor(undefined, idea)}
          onClose={() => setIdeas(null)}
        />
      )}

      {modalOpen && (
        <MixModal
          initial={editing}
          draft={draft}
          tobaccos={data.tobaccos}
          onSave={upsertMix}
          onClose={() => setModalOpen(false)}
        />
      )}
    </div>
  );
}
