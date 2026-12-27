import { useState } from 'react';

export type HelpLanguage = 'en' | 'cs';

const LANGUAGES: Array<{ id: HelpLanguage; label: string }> = [
  { id: 'en', label: 'English' },
  { id: 'cs', label: 'Čeština' },
];

/** Starts in the language of the browser. */
export const useHelpLanguage = () =>
  useState<HelpLanguage>(() =>
    navigator.language.toLowerCase().startsWith('cs') ? 'cs' : 'en',
  );

export function LanguageTabs({
  value,
  onChange,
}: {
  value: HelpLanguage;
  onChange: (language: HelpLanguage) => void;
}) {
  return (
    <div className="flex gap-1.5">
      {LANGUAGES.map((l) => (
        <button
          key={l.id}
          type="button"
          lang={l.id}
          aria-pressed={value === l.id}
          onClick={() => onChange(l.id)}
          className={`rounded-lg border px-3 py-1.5 text-xs font-medium ${
            value === l.id
              ? 'border-zinc-500 bg-zinc-800 text-zinc-100'
              : 'border-zinc-700 text-zinc-300 hover:bg-zinc-800'
          }`}
        >
          {l.label}
        </button>
      ))}
    </div>
  );
}
