import { useMemo, useState, type ReactNode } from 'react';
import { ArrowUp, Equal, Plus, X } from 'lucide-react';
import { useShishaStore } from '../store/useShishaStore';
import type { SubRatings, Tobacco } from '../types/shisha';
import { Modal } from './Modal';
import { RatingText } from './Rating';

const MAX_COLUMNS = 6;

const SUB_RATINGS: Array<[keyof SubRatings, string]> = [
  ['taste', 'Taste'],
  ['smoke', 'Smoke'],
  ['longevity', 'How long it lasts'],
  ['aroma', 'Aroma'],
];

const pricePerGram = (t: Tobacco) =>
  t.packPrice && t.packGrams ? Math.round((t.packPrice / t.packGrams) * 100) / 100 : undefined;

const Missing = () => <span className="text-zinc-500">—</span>;

/** Equal columns that never get too narrow to read. Wider than the dialog, it scrolls sideways. */
const columns = (count: number) => ({
  gridTemplateColumns: `repeat(${count}, minmax(8.75rem, 1fr))`,
});

/** One cell per column. A column without a chosen tobacco stays empty. */
function CompareRow({
  label,
  tobaccos,
  cell,
}: {
  label: string;
  tobaccos: Array<Tobacco | undefined>;
  cell: (tobacco: Tobacco) => ReactNode;
}) {
  return (
    <div role="row" className="border-t border-zinc-800 py-2.5">
      <div role="rowheader" className="sticky left-0 mb-1 w-fit text-xs font-medium text-zinc-400">
        {label}
      </div>
      <div
        role="presentation"
        className="grid gap-3 text-sm text-zinc-100"
        style={columns(tobaccos.length)}
      >
        {tobaccos.map((t, i) => (
          <div key={i} role="cell" className="min-w-0 break-words">
            {t && cell(t)}
          </div>
        ))}
      </div>
    </div>
  );
}

/** Marks the highest number, unless they are all the same or there is only one. */
function NumberRow({
  label,
  tobaccos,
  value,
  show,
}: {
  label: string;
  tobaccos: Array<Tobacco | undefined>;
  value: (tobacco: Tobacco) => number | undefined;
  show: (value: number) => ReactNode;
}) {
  const known = tobaccos.flatMap((t) => (t && value(t) ? [value(t)!] : []));
  if (known.length === 0) return null;
  const highest = Math.max(...known);
  const differs = known.some((v) => v !== highest);
  return (
    <CompareRow
      label={label}
      tobaccos={tobaccos}
      cell={(t) => {
        const v = value(t);
        if (!v) return <Missing />;
        const top = differs && v === highest;
        return (
          <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className={top ? 'font-semibold' : ''}>{show(v)}</span>
            {top && (
              <span className="inline-flex items-center gap-0.5 rounded bg-zinc-800 px-1.5 py-0.5 text-[11px] font-medium text-zinc-200">
                <ArrowUp className="h-3 w-3" /> Highest
              </span>
            )}
          </span>
        );
      }}
    />
  );
}

/** Tags found in every column come first with "=", those in some columns show how many. */
function Tags({ own, all }: { own: string[]; all: Tobacco[] }) {
  if (own.length === 0) return <Missing />;
  const counted = own
    .map((tag) => ({ tag, count: all.filter((t) => t.tags.includes(tag)).length }))
    .sort((a, b) => b.count - a.count);
  return (
    <span className="flex flex-wrap gap-1">
      {counted.map(({ tag, count }) => {
        const everywhere = all.length > 1 && count === all.length;
        return (
          <span
            key={tag}
            className={`inline-flex max-w-full items-center gap-1 rounded-2xl border px-2 py-0.5 text-[11px] ${
              everywhere
                ? 'border-emerald-500/50 bg-emerald-500/15 font-semibold text-emerald-200'
                : 'border-zinc-800 bg-zinc-950 text-zinc-400'
            }`}
          >
            {everywhere && <Equal className="h-3 w-3" aria-label="In all:" />}
            <span className="min-w-0 break-words">{tag}</span>
            {!everywhere && count > 1 && (
              <span className="font-semibold text-zinc-200" aria-label={`in ${count} of ${all.length}`}>
                {count}×
              </span>
            )}
          </span>
        );
      })}
    </span>
  );
}

function Friends({ tobacco }: { tobacco: Tobacco }) {
  const ratings = tobacco.friendRatings ?? [];
  if (ratings.length === 0) return <Missing />;
  return (
    <ul className="space-y-1.5 text-xs">
      {ratings.map((r) => (
        <li key={`${r.author}${r.importedAt}`}>
          <span className="font-medium text-zinc-200">{r.author}:</span>{' '}
          <span className="text-amber-400">
            {r.rating > 0 ? <RatingText rating={r.rating} /> : 'note'}
          </span>
          {r.notes && <span className="block text-zinc-400">{r.notes}</span>}
        </li>
      ))}
    </ul>
  );
}

export function CompareModal({ firstId, onClose }: { firstId?: string; onClose: () => void }) {
  const { data } = useShishaStore();
  const { currency } = data.settings;
  const [ids, setIds] = useState<string[]>([firstId ?? '', '']);

  const options = useMemo(
    () =>
      data.tobaccos
        .filter((t) => !t.deleted && !t.wishlist)
        .sort((a, b) => `${a.brand} ${a.flavor}`.localeCompare(`${b.brand} ${b.flavor}`)),
    [data.tobaccos],
  );
  const slots = ids.map((id) => options.find((t) => t.id === id));
  const chosen = slots.filter((t) => t !== undefined);
  const canAdd = ids.length < Math.min(MAX_COLUMNS, options.length);

  const rating = (value: number) => <RatingText rating={value} />;
  const outOfFive = (value: number) => `${value} of 5`;

  return (
    <Modal
      title="Compare"
      subtitle={`Up to ${MAX_COLUMNS} tobaccos from your diary, side by side.`}
      size={ids.length > 2 ? 'lg' : 'md'}
      onClose={onClose}
    >
      {options.length < 2 ? (
        <p className="py-8 text-center text-sm text-zinc-400">
          You need at least two tobaccos in your diary to compare them.
        </p>
      ) : (
        <>
          {canAdd && (
            <button
              type="button"
              onClick={() => setIds((all) => [...all, ''])}
              className="sticky left-0 mb-3 inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 px-3 py-2 text-sm font-medium text-zinc-200 hover:bg-zinc-800"
            >
              <Plus className="h-4 w-4" /> Add another
            </button>
          )}
          <div
            role="table"
            aria-label="Comparison"
            style={{ minWidth: `${ids.length * 8.75 + (ids.length - 1) * 0.75}rem` }}
          >
            <div
              role="row"
              className="sticky top-0 z-10 grid gap-3 bg-zinc-900 pb-3"
              style={columns(ids.length)}
            >
              {slots.map((t, i) => (
                <div key={i} role="columnheader" className="min-w-0">
                  <div className="flex items-center gap-1">
                    <select
                      aria-label={`Tobacco ${i + 1}`}
                      value={t?.id ?? ''}
                      onChange={(e) =>
                        setIds((all) => all.map((id, n) => (n === i ? e.target.value : id)))
                      }
                      className="w-full min-w-0 truncate rounded-lg border border-zinc-700 bg-zinc-950 px-2 py-2 text-sm text-zinc-100 focus:border-rose-500 focus:outline-none"
                    >
                      <option value="">Choose...</option>
                      {options.map((o) => (
                        <option key={o.id} value={o.id} disabled={o.id !== t?.id && ids.includes(o.id)}>
                          {o.brand} {o.flavor}
                        </option>
                      ))}
                    </select>
                    {ids.length > 2 && (
                      <button
                        type="button"
                        onClick={() => setIds((all) => all.filter((_, n) => n !== i))}
                        aria-label={`Remove ${t ? `${t.brand} ${t.flavor}` : `column ${i + 1}`}`}
                        className="shrink-0 rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                  {t && (
                    <div className="mt-2 break-words">
                      <div className="text-xs font-semibold uppercase tracking-wide text-rose-400">
                        {t.brand}
                      </div>
                      <div className="text-base font-semibold text-zinc-100">{t.flavor}</div>
                      {t.line && <div className="text-xs text-zinc-400">{t.line}</div>}
                    </div>
                  )}
                </div>
              ))}
            </div>

            {chosen.length >= 2 && (
              <>
                <NumberRow label="Your rating" tobaccos={slots} value={(t) => t.rating} show={rating} />
                {SUB_RATINGS.filter(([key]) => chosen.some((t) => t.subRatings?.[key])).map(
                  ([key, label]) => (
                    <NumberRow
                      key={key}
                      label={label}
                      tobaccos={slots}
                      value={(t) => t.subRatings?.[key]}
                      show={rating}
                    />
                  ),
                )}
                <NumberRow label="Strength" tobaccos={slots} value={(t) => t.strength} show={outOfFive} />
                <NumberRow
                  label="Heat resistance"
                  tobaccos={slots}
                  value={(t) => t.heatResistance}
                  show={outOfFive}
                />
                {chosen.some((t) => t.tags.length > 0) && (
                  <CompareRow
                    label="Tags (= means all of them have it)"
                    tobaccos={slots}
                    cell={(t) => <Tags own={t.tags} all={chosen} />}
                  />
                )}
                <NumberRow
                  label="Price per gram"
                  tobaccos={slots}
                  value={pricePerGram}
                  show={(value) => `${value.toFixed(2)} ${currency}`}
                />
                {chosen.some((t) => t.buyAgain !== undefined) && (
                  <CompareRow
                    label="Buy again"
                    tobaccos={slots}
                    cell={(t) =>
                      t.buyAgain === undefined ? <Missing /> : t.buyAgain ? 'Yes' : 'No'
                    }
                  />
                )}
                {chosen.some((t) => t.notes) && (
                  <CompareRow
                    label="Notes"
                    tobaccos={slots}
                    cell={(t) =>
                      t.notes ? <p className="whitespace-pre-line text-xs">{t.notes}</p> : <Missing />
                    }
                  />
                )}
                {chosen.some((t) => (t.friendRatings ?? []).length > 0) && (
                  <CompareRow
                    label="Friend ratings"
                    tobaccos={slots}
                    cell={(t) => <Friends tobacco={t} />}
                  />
                )}
              </>
            )}
          </div>
          {chosen.length < 2 && (
            <p className="py-8 text-center text-sm text-zinc-400">
              Choose at least two tobaccos to compare.
            </p>
          )}
        </>
      )}
    </Modal>
  );
}
