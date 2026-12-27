import { PackageMinus, Undo2 } from 'lucide-react';
import { useState } from 'react';
import { bowlTypeFor, bowlTypeOf } from '../lib/bowls';
import { bowlCost } from '../lib/mixing';
import { findMatchingTobacco } from '../lib/stash';
import { useShishaStore } from '../store/useShishaStore';
import type { Mix, Tobacco } from '../types/shisha';

const QUICK_SIZES = [12, 18, 25];
export const MAX_BOWL_GRAMS = 200;

const chipClass = (active: boolean) =>
  `rounded-lg border px-2.5 py-1.5 text-xs font-medium ${
    active
      ? 'border-violet-500/60 bg-violet-500/20 text-violet-100'
      : 'border-zinc-700 text-zinc-300 hover:bg-zinc-800'
  }`;

const money = (amount: number) =>
  Number.isInteger(amount) ? String(amount) : amount.toFixed(2);

/** Bowl size, what the bowl costs and taking it out of the stash. */
export function MixGrams({
  mix,
  grams,
  size,
  sizeText,
  onType,
  onCommit,
  onTaken,
}: {
  mix: Mix;
  /** Per ingredient */
  grams: number[];
  size: number;
  sizeText: string;
  onType: (text: string) => void;
  onCommit: (size: number) => void;
  onTaken?: () => void;
}) {
  const { data, changeGrams, updateSettings } = useShishaStore();
  const { stashMode, currency } = data.settings;
  const bowls = data.settings.bowls ?? [];
  const [naming, setNaming] = useState(false);
  const [bowlName, setBowlName] = useState('');
  const [taken, setTaken] = useState<Record<string, number> | null>(null);

  const pick = (next: number) => {
    setTaken(null);
    onCommit(next);
  };

  const saveBowl = (e: React.FormEvent) => {
    e.preventDefault();
    const name = bowlName.trim();
    if (!name || size <= 0) return;
    const same = bowls.find((b) => b.name.toLowerCase() === name.toLowerCase());
    updateSettings({
      bowls: same
        ? bowls.map((b) => (b === same ? { ...b, grams: size } : b))
        : [
            ...bowls,
            {
              id: crypto.randomUUID(),
              name,
              grams: size,
              type: bowlTypeOf(name) ?? bowlTypeFor(mix.bowl, bowls),
            },
          ],
      lastBowlGrams: size,
    });
    setBowlName('');
    setNaming(false);
  };

  const cost = bowlCost(mix.ingredients, grams, data.tobaccos);
  const noPrices = cost.unknown.length === mix.ingredients.length;

  // One tobacco can be listed twice, so add its grams up first
  const needed = new Map<string, { tobacco: Tobacco; grams: number }>();
  const notInDiary: string[] = [];
  mix.ingredients.forEach((ing, i) => {
    const tobacco = findMatchingTobacco(ing, data.tobaccos);
    if (!tobacco) {
      notInDiary.push(ing.flavor);
      return;
    }
    const sum = (needed.get(tobacco.id)?.grams ?? 0) + grams[i];
    needed.set(tobacco.id, { tobacco, grams: sum });
  });
  const short = [...needed.values()].filter((n) => n.grams > n.tobacco.grams);
  const canTake = [...needed.values()].some((n) => n.grams > 0 && n.tobacco.grams > 0);
  const incomplete = short.length > 0 || notInDiary.length > 0;

  const take = () => {
    const applied = changeGrams(
      Object.fromEntries([...needed].map(([id, n]) => [id, -n.grams])),
    );
    setTaken(applied);
    onTaken?.();
  };
  const undo = () => {
    if (taken) changeGrams(Object.fromEntries(Object.entries(taken).map(([id, g]) => [id, -g])));
    setTaken(null);
  };
  const takenTotal = -Object.values(taken ?? {}).reduce((sum, g) => sum + g, 0);

  return (
    <div className="mt-3 space-y-2.5 rounded-xl border border-zinc-800 bg-zinc-950 p-3 text-xs text-zinc-300">
      <label className="flex items-center justify-between gap-2">
        Bowl size in grams
        <input
          type="number"
          inputMode="numeric"
          min={1}
          max={MAX_BOWL_GRAMS}
          value={sizeText}
          onChange={(e) => {
            setTaken(null);
            onType(e.target.value);
          }}
          onBlur={() => onCommit(size)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') onCommit(size);
          }}
          className="w-20 rounded-lg border border-zinc-700 bg-zinc-900 px-2 py-1 text-right text-sm text-zinc-100 focus:border-violet-500 focus:outline-none"
        />
      </label>

      <div className="flex flex-wrap gap-1.5">
        {QUICK_SIZES.map((g) => (
          <button
            key={g}
            type="button"
            aria-pressed={size === g}
            onClick={() => pick(g)}
            className={chipClass(size === g)}
          >
            {g} g
          </button>
        ))}
        {bowls.map((b) => (
          <button
            key={b.id}
            type="button"
            aria-pressed={size === b.grams}
            onClick={() => pick(b.grams)}
            className={`max-w-full break-words ${chipClass(size === b.grams)}`}
          >
            {b.name} · {b.grams} g
          </button>
        ))}
        {!naming && size > 0 && (
          <button
            type="button"
            onClick={() => setNaming(true)}
            className="rounded-lg border border-dashed border-zinc-700 px-2.5 py-1.5 font-medium text-zinc-400 hover:border-violet-500 hover:text-violet-200"
          >
            Save as a bowl
          </button>
        )}
      </div>

      {naming && (
        <form onSubmit={saveBowl} className="flex items-center gap-1.5">
          <input
            autoFocus
            aria-label="Name of the bowl"
            value={bowlName}
            onChange={(e) => setBowlName(e.target.value)}
            placeholder={`Name of the ${size} g bowl`}
            className="min-w-0 flex-1 rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-zinc-100 focus:border-violet-500 focus:outline-none"
          />
          <button
            type="submit"
            disabled={!bowlName.trim() || size <= 0}
            className="rounded-lg bg-violet-600 px-2.5 py-1.5 font-medium text-white hover:bg-violet-500 disabled:opacity-40"
          >
            Save
          </button>
          <button
            type="button"
            onClick={() => setNaming(false)}
            className="rounded-lg px-2 py-1.5 text-zinc-400 hover:bg-zinc-800"
          >
            Cancel
          </button>
        </form>
      )}

      {size > 0 && (
        <p className="text-zinc-400">
          {noPrices ? (
            'Add pack prices to your tobaccos to see what this bowl costs.'
          ) : (
            <>
              This bowl costs {cost.unknown.length > 0 ? 'at least' : 'about'}{' '}
              <span className="font-semibold text-zinc-100">
                {money(Number(cost.total.toFixed(2)))} {currency}
              </span>
              .{cost.unknown.length > 0 && ` No price for ${cost.unknown.join(', ')}.`}
            </>
          )}
        </p>
      )}

      {stashMode === 'grams' && size > 0 && (
        <div className="space-y-2 border-t border-zinc-800 pt-2.5">
          {!taken && incomplete && (
            <ul className="space-y-0.5 text-amber-300">
              {short.map(({ tobacco, grams: need }) => (
                <li key={tobacco.id}>
                  Not enough {tobacco.flavor}: needs {need} g, you have {tobacco.grams} g.
                </li>
              ))}
              {notInDiary.map((flavor, i) => (
                <li key={i}>{flavor} isn't in your diary.</li>
              ))}
            </ul>
          )}
          <div role="status">
            {taken && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-emerald-300">Took {takenTotal} g from your stash.</span>
                <button
                  type="button"
                  onClick={undo}
                  className="inline-flex items-center gap-1 rounded-lg border border-zinc-700 px-2.5 py-1.5 font-medium text-zinc-200 hover:bg-zinc-800"
                >
                  <Undo2 className="h-3.5 w-3.5" /> Undo
                </button>
              </div>
            )}
          </div>
          {!taken && (
            <button
              type="button"
              disabled={!canTake}
              onClick={take}
              className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-3 py-1.5 font-medium text-white hover:bg-violet-500 disabled:opacity-40"
            >
              <PackageMinus className="h-3.5 w-3.5" />
              {incomplete && canTake ? 'Take what you have' : 'Take from stash'}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
