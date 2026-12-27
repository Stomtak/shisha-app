import { useRef, useState } from 'react';
import { Check, Plus, X } from 'lucide-react';
import type { RoutineBowl } from '../lib/routine';
import { itemsOfPick } from '../lib/sessions';
import { nameOfPick } from '../lib/smokeSearch';
import { onceOnly } from '../lib/undo';
import { useShishaStore } from '../store/useShishaStore';
import type { BowlSetupValue } from '../types/shisha';
import { BowlSetup, bowlSize, useBowlDefaults } from './BowlSetup';
import { SmokeSelect } from './SmokeSelect';

export interface PackState {
  /** Bowls that are done, when more than one is packed */
  bowls: RoutineBowl[];
  pick: string;
  setup?: BowlSetupValue;
}

/** "Pack the bowl" in a routine: the same choices as in a new session, kept for logging it later. */
export function RoutinePack({
  state,
  onChange,
  onDone,
}: {
  state: PackState;
  onChange: (state: PackState) => void;
  onDone: (state: PackState) => void;
}) {
  const { data } = useShishaStore();
  const { bowls, pick } = state;
  const form = useRef<HTMLFormElement>(null);
  const defaultsFor = useBowlDefaults();
  const mixOf = (value: string) => data.mixes.find((m) => `mix:${m.id}` === value && !m.deleted);
  const [value, setValue] = useState<BowlSetupValue>(() => state.setup ?? defaultsFor(mixOf(pick)));
  const items = itemsOfPick(pick, data, bowlSize(value.gramsText));
  // With other bowls packed already, this one may stay empty
  const optional = bowls.length > 0 && items.length === 0;

  const update = (nextPick: string, next: BowlSetupValue) => {
    setValue(next);
    onChange({ bowls, pick: nextPick, setup: next });
  };

  const packAnother = () =>
    onceOnly(() => {
      if (items.length === 0 || !form.current?.reportValidity()) {
        form.current?.reportValidity();
        return;
      }
      const next = defaultsFor();
      setValue(next);
      onChange({ bowls: [...bowls, { pick, setup: value }], pick: '', setup: next });
      form.current?.scrollIntoView({ block: 'start' });
    });

  return (
    <form
      ref={form}
      onSubmit={(e) => {
        e.preventDefault();
        onceOnly(() => onDone({ bowls, pick: optional ? '' : pick, setup: value }));
      }}
      className="space-y-4 text-left"
    >
      {bowls.length > 0 && (
        <ul aria-label="Packed bowls" className="space-y-1.5">
          {bowls.map((b, i) => (
            <li key={i} className="flex items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-950 py-1.5 pl-3 pr-1.5 text-sm">
              <Check className="h-4 w-4 shrink-0 text-emerald-400" />
              <span className="min-w-0 flex-1 truncate text-zinc-200">{nameOfPick(b.pick, data)}</span>
              <span className="shrink-0 text-xs text-zinc-400">{b.setup.gramsText}g</span>
              <button
                type="button"
                onClick={() => onChange({ ...state, setup: value, bowls: bowls.filter((_, x) => x !== i) })}
                aria-label={`Remove ${nameOfPick(b.pick, data)}`}
                className="rounded-lg p-2 text-zinc-400 hover:bg-zinc-800 hover:text-rose-400"
              >
                <X className="h-4 w-4" />
              </button>
            </li>
          ))}
          <li className="pt-1 text-sm font-semibold text-zinc-100">Bowl {bowls.length + 1}</li>
        </ul>
      )}
      <SmokeSelect
        key={bowls.length}
        value={items.length > 0 ? pick : ''}
        optional={bowls.length > 0}
        onChange={(next) => {
          const mix = mixOf(next);
          update(next, mix ? { ...value, ...withoutEmpty(defaultsFor(mix)) } : value);
        }}
      />
      <BowlSetup
        items={items}
        value={value}
        onChange={(patch) => update(pick, { ...value, ...patch })}
      />
      <button
        type="button"
        onClick={packAnother}
        disabled={items.length === 0}
        className="inline-flex w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-zinc-700 px-4 py-3 text-sm font-medium text-zinc-200 hover:border-amber-500 disabled:opacity-40"
      >
        <Plus className="h-4 w-4" /> Pack another bowl
      </button>
      <button
        type="submit"
        className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-amber-500 px-4 py-4 text-base font-semibold text-zinc-950 hover:bg-amber-400"
      >
        <Check className="h-5 w-5" /> Packed
      </button>
    </form>
  );
}

/** Only what the mix really sets, so it doesn't clear choices already made. */
export const withoutEmpty = (setup: BowlSetupValue): Partial<BowlSetupValue> =>
  Object.fromEntries(Object.entries(setup).filter(([, v]) => v !== undefined && v !== ''));
