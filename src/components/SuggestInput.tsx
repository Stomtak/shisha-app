import { useEffect, useId, useRef, useState } from 'react';

/** Text field with a suggestion list. Anything can still be typed by hand. */
export function SuggestInput<T>({
  value,
  onChange,
  suggestions,
  onPick,
  primary,
  secondary,
  placeholder,
  ariaLabel,
  className,
  id,
  onBlur,
  enterPicksFirst = false,
  selectOnFocus = false,
  problem = '',
  required = true,
}: {
  value: string;
  onChange: (value: string) => void;
  suggestions: T[];
  onPick: (item: T) => void;
  primary: (item: T) => string;
  secondary?: (item: T) => string;
  placeholder?: string;
  ariaLabel: string;
  className: string;
  id?: string;
  onBlur?: () => void;
  /** Enter takes the first suggestion when none is highlighted */
  enterPicksFirst?: boolean;
  /** So typing replaces what is there */
  selectOnFocus?: boolean;
  /** Keeps the form from being sent and says why */
  problem?: string;
  required?: boolean;
}) {
  const listId = useId();
  const listRef = useRef<HTMLUListElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const showing = open && suggestions.length > 0;

  useEffect(() => {
    if (active >= 0) listRef.current?.children[active]?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  useEffect(() => inputRef.current?.setCustomValidity(problem), [problem]);

  const pick = (item: T) => {
    onPick(item);
    setOpen(false);
    setActive(-1);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (suggestions.length === 0) return;
      e.preventDefault();
      setOpen(true);
      const step = e.key === 'ArrowDown' ? 1 : -1;
      setActive((i) =>
        i < 0 && step < 0
          ? suggestions.length - 1
          : (i + step + suggestions.length) % suggestions.length,
      );
    } else if (e.key === 'Enter' && showing && (active >= 0 || enterPicksFirst)) {
      e.preventDefault(); // choose the suggestion instead of submitting the form
      pick(suggestions[Math.max(0, active)]);
    } else if (e.key === 'Escape' && showing) {
      e.stopPropagation();
      setOpen(false);
      setActive(-1);
    }
  };

  return (
    <div className="relative">
      <input
        ref={inputRef}
        id={id}
        required={required}
        value={value}
        placeholder={placeholder}
        autoComplete="off"
        role="combobox"
        aria-label={ariaLabel}
        aria-autocomplete="list"
        aria-expanded={showing}
        aria-controls={listId}
        aria-activedescendant={showing && active >= 0 ? `${listId}-${active}` : undefined}
        onFocus={(e) => {
          setOpen(true);
          if (selectOnFocus) e.currentTarget.select();
        }}
        onClick={() => setOpen(true)}
        onBlur={() => {
          setOpen(false);
          setActive(-1);
          onBlur?.();
        }}
        onChange={(e) => {
          onChange(e.target.value);
          setOpen(true);
          setActive(-1);
        }}
        onKeyDown={onKeyDown}
        className={className}
      />
      {showing && (
        <ul
          ref={listRef}
          id={listId}
          role="listbox"
          aria-label={ariaLabel}
          // Keeps focus in the field while the list is clicked or scrolled
          onMouseDown={(e) => e.preventDefault()}
          className="absolute inset-x-0 top-full z-20 mt-1 max-h-56 overflow-y-auto rounded-lg border border-zinc-700 bg-zinc-950 py-1 shadow-2xl"
        >
          {suggestions.map((item, i) => (
            <li
              key={i}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              onClick={() => pick(item)}
              className={`cursor-pointer px-3 py-2 ${i === active ? 'bg-zinc-800' : 'hover:bg-zinc-800/60'}`}
            >
              <div className="text-sm text-zinc-100">{primary(item)}</div>
              {secondary && <div className="text-xs text-zinc-400">{secondary(item)}</div>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
