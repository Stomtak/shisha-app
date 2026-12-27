import type { LeafPreference } from '../types/shisha';

export const LEAF_OPTIONS: Array<{ id: LeafPreference; label: string }> = [
  { id: 'all', label: 'All tobacco' },
  { id: 'dark', label: 'Dark only' },
  { id: 'blonde', label: 'Blonde only' },
];

export function LeafFilter({
  value,
  onChange,
  label = 'Leaf type',
}: {
  value: LeafPreference;
  onChange: (leaf: LeafPreference) => void;
  label?: string;
}) {
  return (
    <div>
      <div
        role="group"
        aria-label={label}
        className="flex rounded-xl border border-zinc-800 bg-zinc-950 p-0.5 text-xs"
      >
        {LEAF_OPTIONS.map((l) => (
          <button
            key={l.id}
            type="button"
            aria-pressed={value === l.id}
            onClick={() => onChange(l.id)}
            className={`flex-1 rounded-lg px-2.5 py-2 font-medium ${
              value === l.id ? 'bg-zinc-800 text-zinc-100' : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            {l.label}
          </button>
        ))}
      </div>
      {value !== 'all' && (
        <p className="mt-1.5 text-xs text-zinc-400">
          Flavors with an unknown leaf type are hidden. Blends with burley count as dark.
        </p>
      )}
    </div>
  );
}
