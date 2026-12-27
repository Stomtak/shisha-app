import type { ReactNode } from 'react';
import { useFeatures } from '../store/useFeatures';
import { useShishaStore } from '../store/useShishaStore';
import type { BowlSetupValue, Mix, SessionItem } from '../types/shisha';
import { BowlDrawing } from './BowlDrawing';
import { BowlPicker, MAX_BOWL_GRAMS, PackingPicker, PackPicker } from './BowlPicker';
import { MixSwatch } from './MixDonut';

const DEFAULT_BOWL_GRAMS = 18;

export const bowlSize = (gramsText: string) =>
  Math.min(MAX_BOWL_GRAMS, Math.max(0, Math.round(Number(gramsText) || 0)));

/** Bowl, packing and grams to start with: from the mix if it says so, else the last size used. */
export function useBowlDefaults(): (mix?: Mix) => BowlSetupValue {
  const { settings } = useShishaStore().data;
  return (mix) => {
    const own = (settings.bowls ?? []).find(
      (b) => b.name.toLowerCase() === mix?.bowl?.trim().toLowerCase(),
    );
    return {
      bowl: mix?.bowl ?? '',
      pack: mix?.pack ?? '',
      packing: mix?.packing,
      gramsText: String(own?.grams ?? (settings.lastBowlGrams || DEFAULT_BOWL_GRAMS)),
    };
  };
}

/** Mix or tobacco to smoke. `keep` is an extra first option for what is already there. */
export function SmokeSelect({
  value,
  onChange,
  keep,
}: {
  /** 'mix:<id>', 'tobacco:<id>', 'keep' or '' */
  value: string;
  onChange: (value: string) => void;
  keep?: string;
}) {
  const { data } = useShishaStore();
  const mixesOn = useFeatures().mixes;
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-medium text-zinc-400">What are you smoking? *</span>
      <select
        required
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full min-w-0 rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-rose-500 focus:outline-none"
      >
        {keep ? <option value="keep">{keep}</option> : <option value="">{mixesOn ? 'Pick a mix or tobacco' : 'Pick a tobacco'}</option>}
        {mixesOn && (
          <optgroup label="Mixes">
            {data.mixes
              .filter((m) => !m.deleted)
              .map((m) => (
                <option key={m.id} value={`mix:${m.id}`}>
                  {m.name}
                </option>
              ))}
          </optgroup>
        )}
        <optgroup label="Tobaccos">
          {data.tobaccos
            .filter((t) => !t.deleted && !t.wishlist)
            .map((t) => (
              <option key={t.id} value={`tobacco:${t.id}`}>
                {t.brand} {t.flavor}
              </option>
            ))}
        </optgroup>
      </select>
    </label>
  );
}

/** The bowl as it will be packed: drawing, grams to weigh, and everything that changes them. */
export function BowlSetup({
  items,
  value,
  onChange,
  noteFor,
  children,
}: {
  items: SessionItem[];
  value: BowlSetupValue;
  onChange: (patch: Partial<BowlSetupValue>) => void;
  /** Extra line under an ingredient, e.g. when there isn't enough of it */
  noteFor?: (item: SessionItem) => ReactNode;
  children?: ReactNode;
}) {
  const { bowl, pack, packing, gramsText } = value;
  const total = items.reduce((sum, i) => sum + i.grams, 0);
  const several = items.length > 1;
  // Before anything is picked the drawing still shows the bowl and how it is packed
  const shares =
    total > 0
      ? items.map((i) => ({ name: i.flavor, percentage: (i.grams / total) * 100 }))
      : [{ name: 'Tobacco', percentage: 100 }];

  return (
    <div className="space-y-4">
      <div className="space-y-3 rounded-xl border border-zinc-800 bg-zinc-950/70 p-3">
        <div className="flex flex-wrap items-center gap-4">
          <BowlDrawing
            shares={shares}
            packing={several ? (packing ?? 'mixed') : 'mixed'}
            bowl={bowl}
            pack={pack}
          />
          {total > 0 ? (
            <ul className="min-w-[10rem] flex-1 space-y-1.5">
              {items.map((item, i) => (
                <li key={i} className="text-sm">
                  <span className="flex items-center justify-between gap-2">
                    <span className="flex min-w-0 items-center gap-2">
                      <MixSwatch index={i} />
                      <span className="truncate text-zinc-200">
                        <span className="text-zinc-400">{item.brand}</span> {item.flavor}
                      </span>
                    </span>
                    <span className="shrink-0 font-semibold tabular-nums text-zinc-100">
                      {item.grams}g
                    </span>
                  </span>
                  {noteFor?.(item)}
                </li>
              ))}
            </ul>
          ) : (
            <p className="min-w-[10rem] flex-1 text-xs text-zinc-400">
              Pick what you are smoking to see how much of each tobacco to weigh.
            </p>
          )}
        </div>
        {children}
      </div>

      <BowlPicker
        value={bowl}
        onChange={(name, grams) =>
          onChange({ bowl: name, ...(grams ? { gramsText: String(grams) } : {}) })
        }
      />
      <PackPicker value={pack} onChange={(next) => onChange({ pack: next })} />
      {several && (
        <PackingPicker value={packing} onChange={(next) => onChange({ packing: next })} />
      )}
      <label className="flex items-center justify-between gap-3">
        <span className="text-xs font-medium text-zinc-400">Tobacco in the bowl</span>
        <span className="flex items-center gap-2 text-sm text-zinc-400">
          <input
            type="number"
            inputMode="numeric"
            min={1}
            max={MAX_BOWL_GRAMS}
            required
            value={gramsText}
            onChange={(e) => onChange({ gramsText: e.target.value })}
            className="w-24 rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-right text-sm text-zinc-100 focus:border-rose-500 focus:outline-none"
          />
          g
        </span>
      </label>
    </div>
  );
}
