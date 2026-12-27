import { useState } from 'react';
import { Dices, Plus } from 'lucide-react';
import { BOWL_TYPES, bowlOptions, bowlTypeFor, bowlTypeOf, PACK_TYPES, packTypeOf } from '../lib/bowls';
import { BowlGamba } from './BowlGamba';
import { useShishaStore } from '../store/useShishaStore';
import type { Bowl, BowlType, Packing } from '../types/shisha';

export const MAX_BOWL_GRAMS = 200;

export const PACKINGS: Array<{ id: Packing; label: string }> = [
  { id: 'mixed', label: 'Mixed together' },
  { id: 'layers', label: 'Layers' },
  { id: 'sections', label: 'Sections' },
];

const chipClass = (selected: boolean) =>
  `rounded-lg border px-3 py-1.5 text-xs font-medium ${
    selected
      ? 'border-rose-500/60 bg-rose-500/15 text-rose-200'
      : 'border-zinc-700 text-zinc-300 hover:bg-zinc-800'
  }`;

/** A row of buttons where one is picked, with a line that explains it. */
export function Choices<T extends string>({
  legend,
  options,
  selected,
  onPick,
  hint,
}: {
  legend: string;
  options: Array<{ id: T; label: string }>;
  selected: T | undefined;
  onPick: (id: T) => void;
  hint?: string;
}) {
  return (
    <fieldset>
      <legend className="mb-1 text-xs font-medium text-zinc-400">{legend}</legend>
      <div className="flex flex-wrap gap-1.5">
        {options.map((o) => (
          <button
            key={o.id}
            type="button"
            aria-pressed={selected === o.id}
            onClick={() => onPick(o.id)}
            className={chipClass(selected === o.id)}
          >
            {o.label}
          </button>
        ))}
      </div>
      {hint && <p className="mt-1.5 text-xs text-zinc-400">{hint}</p>}
    </fieldset>
  );
}

/** Name, type and grams of a new bowl. Not a <form>, because it is used inside other forms. */
export function BowlForm({ onAdd, onCancel }: { onAdd: (bowl: Bowl) => void; onCancel?: () => void }) {
  const [name, setName] = useState('');
  const [gramsText, setGramsText] = useState('');
  const [type, setType] = useState<BowlType | ''>('');
  const grams = Math.round(Number(gramsText));
  const ready = name.trim() !== '' && grams >= 1 && grams <= MAX_BOWL_GRAMS;

  const add = () => {
    if (!ready) return;
    onAdd({
      id: crypto.randomUUID(),
      name: name.trim(),
      grams,
      type: type || bowlTypeOf(name),
    });
    setName('');
    setGramsText('');
    setType('');
  };
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key !== 'Enter') return;
    e.preventDefault(); // Add the bowl, don't submit the form around it
    add();
  };
  const field =
    'min-w-0 rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-2 text-xs text-zinc-100 focus:border-rose-500 focus:outline-none';

  return (
    <div className="flex flex-wrap items-center gap-2">
      <input
        aria-label="New bowl name"
        value={name}
        maxLength={40}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={onKeyDown}
        placeholder="Bowl name"
        className={`${field} flex-[2_1_9rem]`}
      />
      <select
        aria-label="New bowl type"
        value={type || (bowlTypeOf(name) ?? '')}
        onChange={(e) => setType(e.target.value as BowlType | '')}
        className={`${field} flex-[1_1_6rem]`}
      >
        <option value="">Type...</option>
        {BOWL_TYPES.map((b) => (
          <option key={b.id} value={b.id}>
            {b.label}
          </option>
        ))}
      </select>
      <input
        type="number"
        inputMode="numeric"
        min={1}
        max={MAX_BOWL_GRAMS}
        aria-label="New bowl grams"
        value={gramsText}
        onChange={(e) => setGramsText(e.target.value)}
        onKeyDown={onKeyDown}
        placeholder="Grams"
        className={`${field} w-20 text-right`}
      />
      <button
        type="button"
        disabled={!ready}
        onClick={add}
        className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-rose-600 px-3 py-2 text-xs font-semibold text-white hover:bg-rose-500 disabled:opacity-40"
      >
        <Plus className="h-3.5 w-3.5" /> Add
      </button>
      {onCancel && (
        <button
          type="button"
          onClick={onCancel}
          className="rounded-lg px-2.5 py-2 text-xs font-medium text-zinc-400 hover:bg-zinc-800"
        >
          Cancel
        </button>
      )}
    </div>
  );
}

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** The user's own bowls first, then the general types. */
export function BowlPicker({
  value,
  onChange,
}: {
  value: string;
  /** `grams` only when one of the user's own bowls is picked */
  onChange: (name: string, grams?: number) => void;
}) {
  const { data, updateSettings } = useShishaStore();
  const bowls = data.settings.bowls ?? [];
  const [adding, setAdding] = useState(false);
  const [spinning, setSpinning] = useState(false);

  const own = bowls.find((b) => sameName(b.name, value));
  const general = own ? undefined : BOWL_TYPES.find((b) => sameName(b.label, value));
  const type = bowlTypeFor(value, bowls);
  const hint = BOWL_TYPES.find((b) => b.id === type)?.hint;
  const hidden = data.settings.hiddenBowlTypes ?? [];
  // A hidden type stays visible where it is already used
  const offered = BOWL_TYPES.filter((b) => !hidden.includes(b.id) || general?.id === b.id);

  return (
    <fieldset>
      <legend className="mb-1 text-xs font-medium text-zinc-400">Bowl</legend>
      <div className="flex flex-wrap gap-1.5">
        {bowls.map((b) => (
          <button
            key={b.id}
            type="button"
            aria-pressed={own === b}
            onClick={() => onChange(b.name, b.grams)}
            className={chipClass(own === b)}
          >
            {b.name} <span className="font-normal text-zinc-400">{b.grams}g</span>
          </button>
        ))}
        {offered.map((b) => (
          <button
            key={b.id}
            type="button"
            aria-pressed={general?.id === b.id}
            onClick={() => onChange(b.label)}
            className={chipClass(general?.id === b.id)}
          >
            {b.label}
          </button>
        ))}
        {value.trim() && !own && !general && (
          <button type="button" aria-pressed className={chipClass(true)}>
            {value.trim()}
          </button>
        )}
        {bowlOptions(bowls, hidden).length > 1 && (
          <button
            type="button"
            onClick={() => setSpinning(true)}
            className="inline-flex items-center gap-1 rounded-lg border border-amber-500/50 bg-amber-500/10 px-3 py-1.5 text-xs font-medium text-amber-200 hover:bg-amber-500/20"
          >
            <Dices className="h-3.5 w-3.5" /> Spin for a bowl
          </button>
        )}
        {!adding && (
          <button
            type="button"
            onClick={() => setAdding(true)}
            className="inline-flex items-center gap-1 rounded-lg border border-dashed border-zinc-700 px-3 py-1.5 text-xs font-medium text-zinc-300 hover:border-rose-500 hover:text-rose-300"
          >
            <Plus className="h-3.5 w-3.5" /> Add my bowl
          </button>
        )}
      </div>
      {adding && (
        <div className="mt-2">
          <BowlForm
            onAdd={(bowl) => {
              updateSettings({ bowls: [...bowls.filter((b) => !sameName(b.name, bowl.name)), bowl] });
              onChange(bowl.name, bowl.grams);
              setAdding(false);
            }}
            onCancel={() => setAdding(false)}
          />
        </div>
      )}
      {hint && <p className="mt-1.5 text-xs text-zinc-400">{hint}</p>}
      {spinning && (
        <BowlGamba
          options={bowlOptions(bowls, hidden)}
          onPick={(bowl) => {
            onChange(bowl.name, bowl.grams);
            setSpinning(false);
          }}
          onClose={() => setSpinning(false)}
        />
      )}
    </fieldset>
  );
}

export function PackPicker({ value, onChange }: { value: string; onChange: (pack: string) => void }) {
  const type = packTypeOf(value);
  const custom = value.trim();
  return (
    <Choices
      legend="How tightly it is packed"
      options={custom && !type ? [...PACK_TYPES, { id: 'own' as const, label: custom }] : PACK_TYPES}
      selected={type ?? (custom ? 'own' : undefined)}
      onPick={(id) => {
        if (id !== 'own') onChange(PACK_TYPES.find((p) => p.id === id)!.label);
      }}
      hint={PACK_TYPES.find((p) => p.id === type)?.hint}
    />
  );
}

export function PackingPicker({
  value,
  onChange,
}: {
  value: Packing | undefined;
  onChange: (packing: Packing) => void;
}) {
  return (
    <Choices
      legend="How it goes in the bowl"
      options={PACKINGS}
      selected={value}
      onPick={onChange}
      hint={
        value === 'layers'
          ? 'The first ingredient is at the bottom of the bowl, the last one on top.'
          : value === 'sections'
            ? 'The bowl is drawn from above.'
            : undefined
      }
    />
  );
}
