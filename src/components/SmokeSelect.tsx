import { useMemo, useState } from 'react';
import { searchKey } from '../lib/catalog';
import { nameOfPick, smokeOptions } from '../lib/smokeSearch';
import { useCatalog } from '../lib/useCatalog';
import { useFeatures } from '../store/useFeatures';
import { useShishaStore } from '../store/useShishaStore';
import { SuggestInput } from './SuggestInput';

/** What to smoke: type to search the stash and all known tobaccos, or pick from the list. */
export function SmokeSelect({
  value,
  onChange,
  keep,
  optional = false,
}: {
  /** 'mix:<id>', 'tobacco:<id>', 'new:...', 'keep' or '' */
  value: string;
  onChange: (value: string) => void;
  /** Name of what is already there, offered as 'keep' */
  keep?: string;
  /** May stay empty, but not hold something that isn't picked */
  optional?: boolean;
}) {
  const { data } = useShishaStore();
  const mixesOn = useFeatures().mixes;
  const catalog = useCatalog(data.tobaccos);
  const picked = value === 'keep' ? (keep ?? '') : nameOfPick(value, data);
  const [typed, setTyped] = useState<string | null>(null);
  const text = typed ?? picked;

  // With something picked the list starts from the stash again instead of repeating the pick
  const query = typed ?? '';
  const options = useMemo(() => {
    const found = smokeOptions(query, data, catalog, mixesOn);
    return keep && !query.trim() ? [{ value: 'keep', name: keep, note: 'As it is' }, ...found] : found;
  }, [catalog, data, keep, mixesOn, query]);

  const pick = (next: string) => {
    setTyped(null);
    onChange(next);
  };

  return (
    <div>
      <span className="mb-1 block text-xs font-medium text-zinc-400">What are you smoking?{!optional && ' *'}</span>
      <SuggestInput
        ariaLabel="What are you smoking?"
        value={text}
        onChange={(next) => {
          setTyped(next);
          if (value) onChange('');
        }}
        onBlur={() => {
          // Typed out in full counts as picked
          const same = typed && options.find((o) => searchKey(o.name) === searchKey(typed));
          if (same) pick(same.value);
        }}
        suggestions={options}
        onPick={(o) => pick(o.value)}
        primary={(o) => o.name}
        secondary={(o) => o.note}
        enterPicksFirst={typed !== null && typed.trim() !== ''}
        selectOnFocus
        problem={value || (optional && !text.trim()) ? '' : 'Pick one from the list.'}
        required={!optional}
        placeholder={mixesOn ? 'Type a tobacco or mix' : 'Type a tobacco'}
        className="w-full min-w-0 rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-rose-500 focus:outline-none"
      />
    </div>
  );
}
