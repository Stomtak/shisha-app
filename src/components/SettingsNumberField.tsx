import { useEffect, useState } from 'react';

/** Number setting that can be cleared while typing. Only a valid number is saved. */
export function SettingsNumberField({
  label,
  value,
  min,
  max,
  onCommit,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onCommit: (value: number) => void;
}) {
  const [text, setText] = useState(String(value));
  const parse = (t: string) => (t.trim() === '' ? NaN : Math.round(Number(t)));
  const isValid = (n: number) => n >= min && n <= max;

  // Follow changes from elsewhere (sync), but leave what is being typed alone
  useEffect(() => {
    setText((prev) => (parse(prev) === value ? prev : String(value)));
  }, [value]);

  return (
    <input
      type="number"
      inputMode="numeric"
      aria-label={label}
      min={min}
      max={max}
      value={text}
      onChange={(e) => {
        setText(e.target.value);
        const next = parse(e.target.value);
        if (isValid(next)) onCommit(next);
      }}
      onBlur={() => setText(String(value))}
      className="w-20 shrink-0 rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-right text-xs text-zinc-100"
    />
  );
}
