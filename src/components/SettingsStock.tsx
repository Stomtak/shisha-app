import { Check, Coins, Plus, Soup, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useFeatures } from '../store/useFeatures';
import { useShishaStore } from '../store/useShishaStore';
import { BOWL_TYPES } from '../lib/bowls';
import type { Bowl, BowlType } from '../types/shisha';
import { BowlForm, MAX_BOWL_GRAMS } from './BowlPicker';
import { SettingsNumberField } from './SettingsNumberField';

function BowlRow({
  bowl,
  onChange,
  onRemove,
}: {
  bowl: Bowl;
  onChange: (bowl: Bowl) => void;
  onRemove: () => void;
}) {
  const [name, setName] = useState(bowl.name);
  return (
    <li className="flex flex-wrap items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-950 p-2">
      <input
        aria-label={`Name of bowl ${bowl.name}`}
        value={name}
        maxLength={40}
        onChange={(e) => {
          setName(e.target.value);
          if (e.target.value.trim()) onChange({ ...bowl, name: e.target.value.trim() });
        }}
        onBlur={() => setName(bowl.name)}
        className="min-w-0 flex-[1_1_100%] rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-100 sm:flex-1"
      />
      <select
        aria-label={`Type of ${bowl.name}`}
        value={bowl.type ?? ''}
        onChange={(e) => onChange({ ...bowl, type: (e.target.value || undefined) as BowlType | undefined })}
        className="w-24 grow rounded-lg border sm:grow-0 border-zinc-700 bg-zinc-900 px-1.5 py-1.5 text-xs text-zinc-100"
      >
        <option value="">Type...</option>
        {BOWL_TYPES.map((b) => (
          <option key={b.id} value={b.id}>
            {b.label}
          </option>
        ))}
      </select>
      <SettingsNumberField
        label={`Grams in ${bowl.name}`}
        value={bowl.grams}
        min={1}
        max={MAX_BOWL_GRAMS}
        onCommit={(grams) => onChange({ ...bowl, grams })}
      />
      <span className="text-xs text-zinc-400">g</span>
      <button
        type="button"
        aria-label={`Remove bowl ${bowl.name}`}
        onClick={onRemove}
        className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-800 hover:text-rose-400"
      >
        <Trash2 className="h-4 w-4" />
      </button>
    </li>
  );
}

export function SettingsBowls() {
  const on = useFeatures();
  const { data, updateSettings } = useShishaStore();
  const bowls = data.settings.bowls ?? [];
  const hidden = data.settings.hiddenBowlTypes ?? [];

  const places = [
    on.mixes && 'mixes',
    on.sessions && 'sessions',
    on.prepare && 'the preparation routine',
  ].filter(Boolean);
  if (places.length === 0) return null;

  return (
    <section className="space-y-3 rounded-2xl border border-zinc-800 bg-zinc-900/70 p-5">
      <div className="flex items-center gap-2">
        <Soup className="h-4 w-4 text-rose-400" />
        <h2 className="text-base font-semibold text-zinc-100">My Bowls</h2>
      </div>
      <p className="text-xs text-zinc-400">
        Pick them in {places.join(', ').replace(/, ([^,]*)$/, ' and $1')}. The size sets the grams, the type sets the drawing.
      </p>
      {bowls.length > 0 && (
        <ul className="space-y-2">
          {bowls.map((bowl) => (
            <BowlRow
              key={bowl.id}
              bowl={bowl}
              onChange={(next) =>
                updateSettings({ bowls: bowls.map((b) => (b.id === next.id ? next : b)) })
              }
              onRemove={() => updateSettings({ bowls: bowls.filter((b) => b.id !== bowl.id) })}
            />
          ))}
        </ul>
      )}
      <BowlForm onAdd={(bowl) => updateSettings({ bowls: [...bowls, bowl] })} />
      <div className="border-t border-zinc-800 pt-3">
        <p className="mb-2 text-xs text-zinc-400">
          General bowls to offer next to yours. Tap one to remove it or bring it back.
        </p>
        <div className="flex flex-wrap gap-1.5">
          {BOWL_TYPES.map((b) => {
            const on = !hidden.includes(b.id);
            return (
              <button
                key={b.id}
                type="button"
                aria-pressed={on}
                onClick={() =>
                  updateSettings({
                    hiddenBowlTypes: on ? [...hidden, b.id] : hidden.filter((h) => h !== b.id),
                  })
                }
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium ${
                  on
                    ? 'border-zinc-600 bg-zinc-800 text-zinc-100'
                    : 'border-dashed border-zinc-700 text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {on ? <Check className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />} {b.label}
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}

export function SettingsPrices() {
  const { data, updateSettings } = useShishaStore();
  const { currency, staleAfterDays } = data.settings;

  return (
    <section className="space-y-3 rounded-2xl border border-zinc-800 bg-zinc-900/70 p-5">
      <div className="flex items-center gap-2">
        <Coins className="h-4 w-4 text-emerald-400" />
        <h2 className="text-base font-semibold text-zinc-100">Prices and Freshness</h2>
      </div>
      <label className="flex items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-zinc-950 p-3 text-xs text-zinc-300">
        <span>Currency shown with prices</span>
        <input
          value={currency}
          maxLength={5}
          onChange={(e) => updateSettings({ currency: e.target.value })}
          placeholder="Kč"
          className="w-20 shrink-0 rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-right text-xs text-zinc-100"
        />
      </label>
      <div className="flex items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-zinc-950 p-3">
        <span className="text-xs text-zinc-300">
          Warn when a pack has been open for more days than this
          <span className="block text-zinc-500">0 = never</span>
        </span>
        <SettingsNumberField
          label="Warn after days open"
          value={staleAfterDays}
          min={0}
          max={3650}
          onCommit={(days) => updateSettings({ staleAfterDays: days })}
        />
      </div>
    </section>
  );
}
