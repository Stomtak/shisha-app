import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { useFeatures } from '../store/useFeatures';
import { buildShoppingList, type ShoppingEntry } from '../lib/insights';
import { offerUndo, onceOnly } from '../lib/undo';
import { useShishaStore } from '../store/useShishaStore';
import { Modal } from './Modal';

const PACK_GRAMS = 50;

const REASONS: Record<ShoppingEntry['reason'], string> = {
  out: 'Out of stock',
  low: 'Running low',
  wishlist: 'Want to try',
  'not-in-diary': 'Not in your diary yet',
};

const packGramsOf = (entry: ShoppingEntry) => entry.tobacco?.packGrams || PACK_GRAMS;
const priceOf = (entry: ShoppingEntry) => entry.tobacco?.packPrice || 0;

export function ShoppingListModal({ onClose }: { onClose: () => void }) {
  const { data, patchTobacco, upsertTobacco, deleteTobacco } = useShishaStore();
  const { stashMode, lowStockGrams, currency } = data.settings;
  const mixesOn = useFeatures().mixes;
  const entries = buildShoppingList(
    { tobaccos: data.tobaccos, mixes: mixesOn ? data.mixes : [] },
    stashMode,
    lowStockGrams,
  );
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>('idle');

  const priced = entries.filter((e) => priceOf(e) > 0);
  const total = priced.reduce((sum, e) => sum + priceOf(e), 0);
  const money = (amount: number) => `${Number(amount.toFixed(2))} ${currency}`;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(
        entries.map((e) => `- ${e.brand} ${e.flavor}`).join('\n'),
      );
      setCopyState('copied');
    } catch {
      setCopyState('failed');
    }
  };

  const markBought = (entry: ShoppingEntry) => {
    const { tobacco } = entry;
    let undo: () => void;
    if (tobacco) {
      patchTobacco(tobacco.id, {
        grams: tobacco.grams + packGramsOf(entry),
        inStash: true,
        ...(tobacco.wishlist ? { wishlist: false } : {}),
        // The old pack is finished, the new one is still closed
        ...(entry.reason !== 'low' ? { openedAt: undefined } : {}),
      });
      undo = () => patchTobacco(tobacco.id, tobacco);
    } else {
      const id = upsertTobacco({
        brand: entry.brand,
        flavor: entry.flavor,
        rating: 0,
        tags: [],
        notes: '',
        inStash: true,
        grams: PACK_GRAMS,
      });
      undo = () => deleteTobacco(id);
    }
    offerUndo(`${entry.flavor} bought`, undo);
  };

  return (
    <Modal
      title="Shopping List"
      onClose={onClose}
      footer={
        entries.length > 0 && (
          <div className="space-y-3">
            {total > 0 && (
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className="text-zinc-400">
                  {priced.length === entries.length
                    ? 'Total'
                    : `Total for the ${priced.length} of ${entries.length} with a known price`}
                </span>
                <span className="shrink-0 font-semibold text-zinc-100">{money(total)}</span>
              </div>
            )}
            <button
              type="button"
              onClick={() => void copy()}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-zinc-700 px-4 py-2.5 text-sm font-medium text-zinc-200 hover:bg-zinc-800"
            >
              <Copy className="h-4 w-4" />
              {copyState === 'copied'
                ? 'Copied'
                : copyState === 'failed'
                  ? 'Copying was blocked by the browser'
                  : 'Copy as text'}
            </button>
          </div>
        )
      }
    >
      {entries.length === 0 ? (
        <p className="py-10 text-center text-sm text-zinc-400">
          {mixesOn ? 'Nothing to buy. Your stash covers all your mixes.' : 'Nothing to buy.'}
        </p>
      ) : (
        <ul className="divide-y divide-zinc-800">
          {entries.map((entry) => (
            <li key={entry.key} className="flex items-center justify-between gap-3 py-3">
              <div className="min-w-0">
                <div className="break-words text-sm font-medium text-zinc-100">
                  <span className="text-zinc-400">{entry.brand}</span> {entry.flavor}
                </div>
                <div className="mt-0.5 text-xs text-zinc-400">
                  {REASONS[entry.reason]}
                  {entry.reason === 'low' && ` (${entry.tobacco?.grams}g left)`}
                  {priceOf(entry) > 0 && ` · ${money(priceOf(entry))}`}
                </div>
                {entry.usedIn.length > 0 && (
                  <div className="mt-0.5 break-words text-xs text-zinc-400">
                    Needed for your {entry.usedIn.length === 1 ? 'mix' : 'mixes'}: {entry.usedIn.join(', ')}
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => onceOnly(() => markBought(entry))}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-emerald-500/15 px-2.5 py-2 text-xs font-medium text-emerald-300 hover:bg-emerald-500/25"
              >
                <Check className="h-3.5 w-3.5" />
                {stashMode === 'grams' ? `Bought ${packGramsOf(entry)}g` : 'Bought'}
              </button>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}
