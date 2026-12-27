import { useState, type ReactNode } from 'react';
import { Edit3, GitCompare, List } from 'lucide-react';
import { otherNames } from '../lib/aliases';
import { daysOpen, isStale } from '../lib/freshness';
import { isTobaccoInStash } from '../lib/stash';
import { useShishaStore } from '../store/useShishaStore';
import type { SubRatings } from '../types/shisha';
import { BrandBrowser } from './BrandBrowser';
import { CompareModal } from './CompareModal';
import { Modal } from './Modal';
import { RatingBadge, RatingText } from './Rating';
import { SimilarFlavors } from './SimilarFlavors';
import { TobaccoExtras } from './TobaccoExtras';
import { TobaccoModal } from './TobaccoModal';
import { TobaccoPhoto } from './TobaccoPhoto';

const SUB_LABELS: Array<[keyof SubRatings, string]> = [
  ['taste', 'Taste'],
  ['smoke', 'Smoke'],
  ['longevity', 'Longevity'],
  ['aroma', 'Aroma'],
];

const HISTORY_SHOWN = 5;

const formatDate = (iso: string) => {
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? 'Unknown date'
    : date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
};

const openFor = (days: number) =>
  days === 0 ? 'opened today' : `open for ${days} ${days === 1 ? 'day' : 'days'}`;

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h3 className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-zinc-500">{title}</h3>
      {children}
    </section>
  );
}

const ACTION =
  'inline-flex items-center justify-center gap-1.5 rounded-lg border border-zinc-700 px-3 py-2 text-xs font-medium text-zinc-200 hover:bg-zinc-800';

export function TobaccoDetail({
  tobaccoId,
  scannedPhoto,
  onClose,
}: {
  tobaccoId: string;
  /** Photo the pack was just recognized from */
  scannedPhoto?: Blob;
  onClose: () => void;
}) {
  const { data, upsertTobacco } = useShishaStore();
  const [open, setOpen] = useState<'edit' | 'compare' | 'brand' | null>(null);
  const [allHistory, setAllHistory] = useState(false);
  const { stashMode, staleAfterDays, currency } = data.settings;

  const t = data.tobaccos.find((x) => x.id === tobaccoId && !x.deleted);
  if (!t) return null;

  const names = otherNames(t.brand, t.flavor);
  const subs = SUB_LABELS.filter(([key]) => (t.subRatings?.[key] ?? 0) > 0);
  const history = [...(t.ratingHistory ?? [])].reverse();
  const days = daysOpen(t);
  const stale = isStale(t, staleAfterDays);
  const inStash = !t.wishlist && isTobaccoInStash(t, stashMode);
  const friends = t.friendRatings ?? [];

  const facts: Array<[string, ReactNode]> = [];
  facts.push([
    'Stash',
    t.wishlist
      ? 'Want to try'
      : !inStash
        ? 'Out of stock'
        : stashMode === 'grams'
          ? `${t.grams}g`
          : 'In stash',
  ]);
  if (!t.wishlist && t.buyAgain !== undefined) {
    facts.push(['Would buy again', t.buyAgain ? 'Yes' : 'No']);
  }
  if (t.strength) facts.push(['Strength', `${t.strength}/5`]);
  if (t.heatResistance) facts.push(['Heat resistance', `${t.heatResistance}/5`]);
  if (t.packPrice) {
    facts.push([
      'Price',
      `${t.packPrice} ${currency}${t.packGrams ? ` for ${t.packGrams}g` : ''}`,
    ]);
  } else if (t.packGrams) {
    facts.push(['Pack size', `${t.packGrams}g`]);
  }
  if (!t.packPrice) {
    facts.push([
      'Price',
      <button
        key="price"
        type="button"
        onClick={() => setOpen('edit')}
        className="font-medium text-rose-400 hover:text-rose-300"
      >
        Add price
      </button>,
    ]);
  }
  if (inStash && days !== null) {
    facts.push([
      'Opened',
      <span key="opened" className={stale ? 'text-amber-300' : undefined}>
        {formatDate(`${t.openedAt}T00:00:00`)}, {openFor(days)}
      </span>,
    ]);
  }

  return (
    <>
      <Modal
        title={t.flavor}
        subtitle={[t.brand, t.line].filter(Boolean).join(' · ')}
        onClose={onClose}
        footer={
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setOpen('edit')} className={ACTION}>
              <Edit3 className="h-4 w-4" /> Edit
            </button>
            {!t.wishlist && (
              <button type="button" onClick={() => setOpen('compare')} className={ACTION}>
                <GitCompare className="h-4 w-4" /> Compare
              </button>
            )}
            <button type="button" onClick={() => setOpen('brand')} className={ACTION}>
              <List className="h-4 w-4" /> All {t.brand} flavors
            </button>
          </div>
        }
      >
        <div className="space-y-5">
          <TobaccoPhoto
            tobaccoId={t.id}
            alt={`${t.brand} ${t.flavor}`}
            className="max-h-72 w-full rounded-xl bg-zinc-950 object-contain"
          />
          <TobaccoExtras tobacco={t} scannedPhoto={scannedPhoto} />

          <div className="space-y-2">
            {!t.wishlist && <RatingBadge rating={t.rating} />}
            {names.length > 0 && (
              <p className="text-xs text-zinc-400">Also sold as {names.join(', ')}</p>
            )}
            {t.tags.length > 0 && (
              <div className="flex flex-wrap gap-1">
                {t.tags.map((tag) => (
                  <span
                    key={tag}
                    className="rounded-full border border-zinc-800 bg-zinc-950 px-2 py-0.5 text-[11px] text-zinc-400"
                  >
                    #{tag}
                  </span>
                ))}
              </div>
            )}
          </div>

          <dl className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
            {facts.map(([label, value]) => (
              <div key={label}>
                <dt className="text-xs text-zinc-500">{label}</dt>
                <dd className="text-sm text-zinc-200">{value}</dd>
              </div>
            ))}
          </dl>

          {!t.wishlist && subs.length > 0 && (
            <Block title="Rated in detail">
              <ul className="space-y-1.5">
                {subs.map(([key, label]) => {
                  const value = t.subRatings?.[key] ?? 0;
                  return (
                    <li key={key} className="flex items-center gap-3 text-xs">
                      <span className="w-16 shrink-0 text-zinc-400">{label}</span>
                      <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-zinc-800">
                        <span
                          className="block h-full rounded-full bg-rose-500"
                          style={{ width: `${value * 10}%` }}
                        />
                      </span>
                      <span className="w-12 shrink-0 text-right font-medium text-zinc-200">
                        <RatingText rating={value} />
                      </span>
                    </li>
                  );
                })}
              </ul>
            </Block>
          )}

          {t.notes && (
            <Block title="Notes">
              <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-zinc-300">
                {t.notes}
              </p>
            </Block>
          )}

          {history.length > 0 && (
            <Block title="Your ratings over time">
              <ul className="divide-y divide-zinc-800 text-sm">
                {(allHistory ? history : history.slice(0, HISTORY_SHOWN)).map((entry, i) => (
                  <li key={`${entry.at}-${i}`} className="flex justify-between gap-3 py-1.5">
                    <span className="text-zinc-400">{formatDate(entry.at)}</span>
                    <span className="font-medium text-zinc-100">
                      <RatingText rating={entry.rating} />
                    </span>
                  </li>
                ))}
              </ul>
              {!allHistory && history.length > HISTORY_SHOWN && (
                <button
                  type="button"
                  onClick={() => setAllHistory(true)}
                  className="py-1 text-xs font-medium text-rose-400 hover:text-rose-300"
                >
                  Show all {history.length}
                </button>
              )}
            </Block>
          )}

          {friends.length > 0 && (
            <Block title="Friend ratings">
              <ul className="space-y-1.5 text-sm">
                {friends.map((fr) => (
                  <li key={fr.author} className="text-zinc-300">
                    <span className="font-medium text-zinc-100">{fr.author}</span>{' '}
                    {fr.rating > 0 && (
                      <span className="text-amber-400">
                        <RatingText rating={fr.rating} />
                      </span>
                    )}
                    {fr.notes && <span className="block text-xs text-zinc-400">{fr.notes}</span>}
                  </li>
                ))}
              </ul>
            </Block>
          )}

          <SimilarFlavors tobacco={t} />
        </div>
      </Modal>

      {open === 'edit' && (
        <TobaccoModal
          initial={t}
          stashMode={stashMode}
          onSave={upsertTobacco}
          onClose={() => setOpen(null)}
        />
      )}
      {open === 'compare' && <CompareModal firstId={t.id} onClose={() => setOpen(null)} />}
      {open === 'brand' && <BrandBrowser initialBrand={t.brand} onClose={() => setOpen(null)} />}
    </>
  );
}
