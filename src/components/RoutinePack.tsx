import { useState } from 'react';
import { Check } from 'lucide-react';
import { itemsOfPick } from '../lib/sessions';
import { onceOnly } from '../lib/undo';
import { useShishaStore } from '../store/useShishaStore';
import type { BowlSetupValue } from '../types/shisha';
import { BowlSetup, bowlSize, SmokeSelect, useBowlDefaults } from './BowlSetup';

/** "Pack the bowl" in a routine: the same choices as in a new session, kept for logging it later. */
export function RoutinePack({
  pick,
  setup,
  onChange,
  onDone,
}: {
  pick: string;
  setup?: BowlSetupValue;
  onChange: (pick: string, setup: BowlSetupValue) => void;
  onDone: (pick: string, setup: BowlSetupValue) => void;
}) {
  const { data } = useShishaStore();
  const defaultsFor = useBowlDefaults();
  const mixOf = (value: string) => data.mixes.find((m) => `mix:${m.id}` === value && !m.deleted);
  const [value, setValue] = useState<BowlSetupValue>(() => setup ?? defaultsFor(mixOf(pick)));
  const items = itemsOfPick(pick, data, bowlSize(value.gramsText));

  const update = (nextPick: string, next: BowlSetupValue) => {
    setValue(next);
    onChange(nextPick, next);
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onceOnly(() => onDone(pick, value));
      }}
      className="space-y-4 text-left"
    >
      <SmokeSelect
        value={items.length > 0 ? pick : ''}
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
