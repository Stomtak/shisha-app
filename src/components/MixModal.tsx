import { ChevronDown, ChevronUp, Lightbulb, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { useId, useRef, useState } from 'react';
import { searchBrands, searchFlavors } from '../lib/catalog';
import { findClashes, mixStrength, normalizeShares, rebalance, tasteOf } from '../lib/mixing';
import { findMatchingTobacco } from '../lib/stash';
import { useCatalog } from '../lib/useCatalog';
import type { Mix, MixIngredient, MixVersion, Packing, Tobacco } from '../types/shisha';
import { BowlDrawing } from './BowlDrawing';
import { BowlPicker, PackingPicker, PACKINGS, PackPicker } from './BowlPicker';
import { MixDonut, MixSwatch } from './MixDonut';
import { Modal } from './Modal';
import { RatingSlider } from './Rating';
import { SuggestInput } from './SuggestInput';

interface MixModalProps {
  initial?: Mix;
  /** Filled into the form on top of `initial`, but not saved yet */
  draft?: Partial<Mix>;
  tobaccos: Tobacco[];
  onSave: (
    input: Omit<Mix, 'id' | 'createdAt' | 'updatedAt'> & { id?: string },
    changeNote?: string,
  ) => void;
  onClose: () => void;
}

interface Row extends MixIngredient {
  key: number;
}

const NEW_SHARE = 20;

const fieldClass =
  'w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-rose-500 focus:outline-none';
const smallFieldClass =
  'w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-100 focus:border-rose-500 focus:outline-none';
const iconButtonClass =
  'rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100 disabled:opacity-30 disabled:hover:bg-transparent';

const withShares = <T extends MixIngredient>(list: T[], shares: number[]): T[] =>
  list.map((item, i) => ({ ...item, percentage: shares[i] }));

const normalized = <T extends MixIngredient>(list: T[]): T[] =>
  withShares(list, normalizeShares(list.map((i) => Number(i.percentage) || 0)));

const totalOf = (list: MixIngredient[]) =>
  Math.round(list.reduce((sum, i) => sum + (Number(i.percentage) || 0), 0));

const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

export function MixModal({ initial, draft, tobaccos, onSave, onClose }: MixModalProps) {
  const formId = useId();
  const nextKey = useRef(0);
  const toRows = (list: MixIngredient[]): Row[] =>
    normalized(list).map((i) => ({ ...i, key: nextKey.current++ }));

  const catalog = useCatalog(tobaccos);
  const activeTobaccos = tobaccos.filter((t) => !t.deleted);
  const [start] = useState<Partial<Mix>>(() => ({ ...initial, ...draft }));
  const [name, setName] = useState(start.name ?? '');
  const [rating, setRating] = useState(start.rating ?? 8.5);
  const [bowl, setBowl] = useState(start.bowl ?? '');
  const [pack, setPack] = useState(start.pack ?? '');
  const [coals, setCoals] = useState(start.coals ?? '');
  const [tagsText, setTagsText] = useState((start.tags ?? []).join(', '));
  const [notes, setNotes] = useState(start.notes ?? '');
  const [changeNote, setChangeNote] = useState('');
  // Old mixes may not say how they were packed
  const [packing, setPacking] = useState<Packing | undefined>(
    start.packing ?? (initial ? undefined : 'mixed'),
  );
  const [rows, setRows] = useState<Row[]>(() =>
    toRows(
      start.ingredients?.length
        ? start.ingredients
        : [
            { brand: '', flavor: '', percentage: 60 },
            { brand: '', flavor: '', percentage: 40 },
          ],
    ),
  );
  const [message, setMessage] = useState(() => {
    const total = start.ingredients?.length ? totalOf(start.ingredients) : 100;
    return [
      draft && 'Filled in for you. Nothing is saved until you save the mix.',
      total !== 100 && `The shares added up to ${total}%, so they were scaled to 100%.`,
    ]
      .filter(Boolean)
      .join(' ');
  });
  /** What is being typed into one share field, so it can be empty for a moment */
  const [typing, setTyping] = useState<{ key: number; text: string } | null>(null);
  /** Shares before the current row was touched, so passing 98% doesn't flatten the others */
  const before = useRef<{ key: number; shares: number[] } | null>(null);

  const setIngredient = (index: number, patch: Partial<MixIngredient>) =>
    setRows((prev) => prev.map((row, i) => (i === index ? { ...row, ...patch } : row)));

  const replaceRows = (next: Row[]) => {
    before.current = null;
    setTyping(null);
    setRows(next);
  };

  const setShare = (index: number, value: number) => {
    const { key } = rows[index];
    if (before.current?.key !== key) {
      before.current = { key, shares: rows.map((r) => r.percentage) };
    }
    setRows(withShares(rows, rebalance(before.current.shares, index, value)));
  };

  const typeShare = (index: number, text: string) => {
    setTyping({ key: rows[index].key, text });
    const value = Number(text);
    if (text.trim() && Number.isFinite(value) && value > 0) setShare(index, value);
  };

  const selectTobacco = (index: number, tobaccoId: string) => {
    const found = activeTobaccos.find((t) => t.id === tobaccoId);
    setIngredient(
      index,
      found
        ? { tobaccoId: found.id, brand: found.brand, flavor: found.flavor }
        : { tobaccoId: undefined },
    );
  };

  const addRow = () => {
    const next = [
      ...rows,
      { key: nextKey.current++, brand: '', flavor: '', percentage: NEW_SHARE },
    ];
    const shares = rebalance(next.map((r) => r.percentage), next.length - 1, NEW_SHARE);
    replaceRows(withShares(next, shares));
  };

  const moveRow = (index: number, by: -1 | 1) => {
    const next = [...rows];
    [next[index], next[index + by]] = [next[index + by], next[index]];
    replaceRows(next);
  };

  const bringBack = (version: MixVersion, label: string) => {
    replaceRows(toRows(version.ingredients));
    setPacking(version.packing);
    setRating(version.rating);
    setNotes(version.notes);
    setChangeNote(`Back to ${label}`);
    setMessage(`${label} is in the form now. Save the mix to keep it.`);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const ingredients = normalized(
      rows
        .filter((r) => r.brand.trim() && r.flavor.trim())
        .map(({ key: _key, ...r }) => ({ ...r, brand: r.brand.trim(), flavor: r.flavor.trim() })),
    );
    if (!name.trim() || ingredients.length === 0) return;

    onSave(
      {
        id: initial?.id,
        name: name.trim(),
        ingredients,
        rating,
        tags: tagsText
          .split(',')
          .map((s) => s.trim().toLowerCase())
          .filter(Boolean),
        notes: notes.trim(),
        bowl: bowl.trim() || undefined,
        pack: pack.trim() || undefined,
        coals: coals.trim() || undefined,
        packing,
        createdBy: initial?.createdBy,
        friendRatings: initial?.friendRatings,
      },
      changeNote.trim() || undefined,
    );
    onClose();
  };

  const nameOf = (row: Row, index: number) => row.flavor.trim() || `Ingredient ${index + 1}`;
  const shares = rows.map((r, i) => ({ name: nameOf(r, i), percentage: r.percentage }));
  const warnings = findClashes(
    rows
      .filter((r) => r.flavor.trim())
      .map((r) => ({
        name: r.flavor.trim(),
        percentage: r.percentage,
        tags: tasteOf(findMatchingTobacco(r, tobaccos) ?? r),
      })),
  );
  const strength = mixStrength(rows, tobaccos);
  const versions = initial?.versions ?? [];

  return (
    <Modal
      title={initial ? 'Edit Mix Recipe' : 'Create Mix Recipe'}
      size="lg"
      onClose={onClose}
      footer={
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-zinc-700 px-4 py-2 text-sm font-medium text-zinc-300 hover:bg-zinc-800"
          >
            Cancel
          </button>
          <button
            type="submit"
            form={formId}
            className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-medium text-white hover:bg-rose-500"
          >
            {initial ? 'Save Mix' : 'Create Mix'}
          </button>
        </div>
      }
    >
      <form id={formId} onSubmit={handleSubmit} className="space-y-4">
        <div role="status">
          {message && (
            <p className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-zinc-300">
              {message}
            </p>
          )}
        </div>

        <label className="block">
          <span className="mb-1 block text-xs font-medium text-zinc-400">Mix Name *</span>
          <input
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Icy Pink Citrus"
            className={fieldClass}
          />
        </label>

        <div className="grid gap-4 sm:grid-cols-[10rem_minmax(0,1fr)]">
          <div className="flex items-center justify-around gap-4 sm:sticky sm:top-0 sm:flex-col sm:justify-start sm:self-start sm:pt-6">
            <MixDonut shares={shares} size={128} />
            <div className="flex min-w-0 flex-col items-center gap-2">
              {packing && <BowlDrawing shares={shares} packing={packing} bowl={bowl} pack={pack} />}
              {strength !== null && (
                <p className="text-center text-xs text-zinc-400">
                  Strength:{' '}
                  <span className="whitespace-nowrap font-semibold text-zinc-100">
                    about {strength.toFixed(1)} / 5
                  </span>
                </p>
              )}
            </div>
          </div>

          <fieldset className="min-w-0 space-y-2.5">
            <legend className="mb-1 text-xs font-medium text-zinc-400">
              Ingredients &amp; shares * (always 100% together)
            </legend>

            {rows.map((row, idx) => {
              const label = nameOf(row, idx);
              const most = 100 - (rows.length - 1);
              return (
                <div
                  key={row.key}
                  className="space-y-2 rounded-xl border border-zinc-800 bg-zinc-950/70 p-2.5"
                >
                  <div className="flex items-center gap-1">
                    <MixSwatch index={idx} />
                    <select
                      aria-label={`Ingredient ${idx + 1} from your diary`}
                      value={findMatchingTobacco(row, tobaccos)?.id ?? ''}
                      onChange={(e) => selectTobacco(idx, e.target.value)}
                      className="ml-1 min-w-0 flex-1 rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-200 focus:border-rose-500 focus:outline-none"
                    >
                      <option value="">Pick from diary, or type below</option>
                      {activeTobaccos.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.brand} - {t.flavor} {t.inStash ? '(In Stash)' : ''}
                        </option>
                      ))}
                    </select>
                    {rows.length > 1 && (
                      <>
                        <button
                          type="button"
                          aria-label={`Move ${label} up`}
                          disabled={idx === 0}
                          onClick={() => moveRow(idx, -1)}
                          className={iconButtonClass}
                        >
                          <ChevronUp className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Move ${label} down`}
                          disabled={idx === rows.length - 1}
                          onClick={() => moveRow(idx, 1)}
                          className={iconButtonClass}
                        >
                          <ChevronDown className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Remove ${label}`}
                          onClick={() => replaceRows(normalized(rows.filter((_, i) => i !== idx)))}
                          className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-800 hover:text-rose-400"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <SuggestInput
                      ariaLabel={`Ingredient ${idx + 1} brand`}
                      value={row.brand}
                      onChange={(brand) => setIngredient(idx, { brand, tobaccoId: undefined })}
                      suggestions={searchBrands(catalog, row.brand)}
                      onPick={(brand) => setIngredient(idx, { brand, tobaccoId: undefined })}
                      primary={(b) => b}
                      placeholder="Brand"
                      className={smallFieldClass}
                    />
                    <SuggestInput
                      ariaLabel={`Ingredient ${idx + 1} flavor`}
                      value={row.flavor}
                      onChange={(flavor) => setIngredient(idx, { flavor, tobaccoId: undefined })}
                      suggestions={searchFlavors(catalog, row.brand, row.flavor)}
                      onPick={({ brand, flavor }) =>
                        setIngredient(idx, { brand, flavor, tobaccoId: undefined })
                      }
                      primary={(f) => f.flavor}
                      secondary={(f) => [f.brand, f.line].filter(Boolean).join(' · ')}
                      placeholder="Flavor"
                      className={smallFieldClass}
                    />
                  </div>

                  <div className="flex items-center gap-2">
                    <input
                      type="range"
                      aria-label={`Share of ${label}`}
                      min={1}
                      max={most}
                      value={row.percentage}
                      disabled={rows.length === 1}
                      onChange={(e) => {
                        setTyping(null);
                        setShare(idx, Number(e.target.value));
                      }}
                      className="min-w-0 flex-1 accent-rose-500 disabled:opacity-40"
                    />
                    <input
                      type="number"
                      inputMode="numeric"
                      aria-label={`Share of ${label} in percent`}
                      min={1}
                      max={most}
                      value={typing?.key === row.key ? typing.text : row.percentage}
                      disabled={rows.length === 1}
                      onChange={(e) => typeShare(idx, e.target.value)}
                      onBlur={() => setTyping(null)}
                      className="w-16 rounded-lg border border-zinc-700 bg-zinc-900 px-2 py-1.5 text-right text-xs font-semibold text-zinc-100 focus:border-rose-500 focus:outline-none disabled:opacity-60"
                    />
                    <span className="text-xs text-zinc-400">%</span>
                  </div>
                </div>
              );
            })}

            <button
              type="button"
              onClick={addRow}
              className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-zinc-700 px-3 py-1.5 text-xs font-medium text-zinc-300 hover:border-rose-500 hover:text-rose-300"
            >
              <Plus className="h-3.5 w-3.5" /> Add Ingredient
            </button>

            <div role="status">
              {warnings.length > 0 && (
                <div className="flex gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
                  <Lightbulb className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <div className="space-y-1">
                    {warnings.map((w) => (
                      <p key={w}>{w}</p>
                    ))}
                    <p className="text-amber-200/70">Just a tip. If you like it, keep it.</p>
                  </div>
                </div>
              )}
            </div>
          </fieldset>
        </div>

        <BowlPicker value={bowl} onChange={(name) => setBowl(name)} />
        <PackPicker value={pack} onChange={setPack} />
        <PackingPicker value={packing} onChange={setPacking} />

        <label className="block">
          <span className="mb-1 block text-xs font-medium text-zinc-400">Coals</span>
          <input
            value={coals}
            onChange={(e) => setCoals(e.target.value)}
            placeholder="3x 26mm"
            className={fieldClass}
          />
        </label>

        <RatingSlider label="Rating" value={rating} onChange={setRating} />

        <label className="block">
          <span className="mb-1 block text-xs font-medium text-zinc-400">
            Tags (comma-separated)
          </span>
          <input
            value={tagsText}
            onChange={(e) => setTagsText(e.target.value)}
            placeholder="fruity, citrus, icy, dessert"
            className={fieldClass}
          />
        </label>

        <label className="block">
          <span className="mb-1 block text-xs font-medium text-zinc-400">Notes</span>
          <textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Flavor progression, heat, anything worth remembering..."
            className={fieldClass}
          />
        </label>

        {initial && (
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-zinc-400">
              What did you change?
            </span>
            <input
              value={changeNote}
              onChange={(e) => setChangeNote(e.target.value)}
              placeholder="e.g. Less mint, more berry"
              className={fieldClass}
            />
            <span className="mt-1 block text-xs text-zinc-500">
              Optional. Kept when the ingredients, shares or packing change.
            </span>
          </label>
        )}

        {versions.length > 0 && (
          <section>
            <h3 className="mb-1.5 text-xs font-medium text-zinc-400">Earlier versions</h3>
            <ol className="space-y-2">
              {versions
                .map((version, i) => ({ version, label: `v${i + 1}` }))
                .reverse()
                .map(({ version, label }) => (
                  <li
                    key={label}
                    className="flex items-start justify-between gap-3 rounded-xl border border-zinc-800 bg-zinc-950/70 p-3 text-xs"
                  >
                    <div className="min-w-0 space-y-1">
                      <p className="text-zinc-400">
                        <span className="font-semibold text-zinc-100">{label}</span> · until{' '}
                        {formatDate(version.savedAt)}
                        {version.packing &&
                          ` · ${PACKINGS.find((p) => p.id === version.packing)?.label}`}
                      </p>
                      <p className="text-zinc-200">
                        {version.ingredients
                          .map((i) => `${i.flavor} ${i.percentage}%`)
                          .join(', ')}
                      </p>
                      {version.changeNote && (
                        <p className="break-words text-zinc-400">
                          Changed after that: {version.changeNote}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      aria-label={`Bring back ${label}`}
                      onClick={() => bringBack(version, label)}
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-zinc-700 px-2.5 py-1.5 font-medium text-zinc-200 hover:bg-zinc-800"
                    >
                      <RotateCcw className="h-3.5 w-3.5" /> Bring back
                    </button>
                  </li>
                ))}
            </ol>
          </section>
        )}
      </form>
    </Modal>
  );
}
