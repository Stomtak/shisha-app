import { useState } from 'react';
import { Check, Copy, X } from 'lucide-react';
import { buildShoppingList, type ShoppingEntry } from '../lib/insights';
import { useShishaStore } from '../store/useShishaStore';

const PACK_GRAMS = 50;

const REASONS: Record<ShoppingEntry['reason'], string> = {
  out: 'Out of stock',
  low: 'Running low',
  'not-in-diary': 'Not in your diary yet',
};

export function ShoppingListModal({ onClose }: { onClose: () => void }) {
  const { data, adjustTobaccoGrams, upsertTobacco } = useShishaStore();
  const { stashMode, lowStockGrams } = data.settings;
  const entries = buildShoppingList(data, stashMode, lowStockGrams);
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>('idle');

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
    if (entry.tobacco) {
      adjustTobaccoGrams(entry.tobacco.id, entry.tobacco.grams + PACK_GRAMS);
    } else {
      upsertTobacco({
        brand: entry.brand,
        flavor: entry.flavor,
        rating: 0,
        tags: [],
        notes: '',
        inStash: true,
        grams: PACK_GRAMS,
      });
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Shopping list"
        className="flex max-h-[90vh] w-full max-w-lg flex-col rounded-2xl border border-zinc-800 bg-zinc-900 p-5 shadow-2xl"
      >
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-zinc-100">Shopping List</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {entries.length === 0 ? (
          <p className="py-10 text-center text-sm text-zinc-400">
            Nothing to buy. Your stash covers all your mixes.
          </p>
        ) : (
          <>
            <ul className="min-h-0 flex-1 divide-y divide-zinc-800 overflow-y-auto">
              {entries.map((entry) => (
                <li key={entry.key} className="flex items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-zinc-100">
                      <span className="text-zinc-400">{entry.brand}</span> {entry.flavor}
                    </div>
                    <div className="mt-0.5 text-xs text-zinc-400">
                      {REASONS[entry.reason]}
                      {entry.reason === 'low' && ` (${entry.tobacco?.grams}g left)`}
                      {entry.usedIn.length > 0 && ` · for ${entry.usedIn.join(', ')}`}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => markBought(entry)}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-emerald-500/15 px-2.5 py-1.5 text-xs font-medium text-emerald-300 hover:bg-emerald-500/25"
                  >
                    <Check className="h-3.5 w-3.5" />
                    {stashMode === 'grams' ? `Bought ${PACK_GRAMS}g` : 'Bought'}
                  </button>
                </li>
              ))}
            </ul>
            <button
              type="button"
              onClick={() => void copy()}
              className="mt-4 inline-flex items-center justify-center gap-1.5 rounded-xl border border-zinc-700 px-4 py-2.5 text-sm font-medium text-zinc-200 hover:bg-zinc-800"
            >
              <Copy className="h-4 w-4" />
              {copyState === 'copied'
                ? 'Copied'
                : copyState === 'failed'
                  ? 'Copying was blocked by the browser'
                  : 'Copy as text'}
            </button>
          </>
        )}
      </div>
    </div>
  );
}
