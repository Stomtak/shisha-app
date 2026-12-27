import { Plus, ScanBarcode, X } from 'lucide-react';

export function TobaccoBarcodes({
  codes,
  onChange,
  typed,
  onTyped,
  error,
  onAdd,
  onScan,
}: {
  codes: string[];
  onChange: (codes: string[]) => void;
  typed: string;
  onTyped: (text: string) => void;
  /** What is wrong with the typed number */
  error: string;
  onAdd: () => void;
  onScan: () => void;
}) {
  return (
    <div>
      <label htmlFor="tobacco-barcode" className="mb-1 block text-xs font-medium text-zinc-400">
        Barcodes
      </label>
      {codes.length > 0 && (
        <ul className="mb-2 flex flex-wrap gap-1.5">
          {codes.map((code) => (
            <li
              key={code}
              className="inline-flex max-w-full items-center gap-1 rounded-lg bg-zinc-800 pl-2.5 font-mono text-xs text-zinc-200"
            >
              <span className="truncate">{code}</span>
              <button
                type="button"
                onClick={() => onChange(codes.filter((c) => c !== code))}
                aria-label={`Remove barcode ${code}`}
                className="rounded-lg p-2 text-zinc-400 hover:text-rose-400"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex gap-2">
        <input
          id="tobacco-barcode"
          value={typed}
          inputMode="numeric"
          autoComplete="off"
          aria-describedby={error ? 'tobacco-barcode-error' : undefined}
          onChange={(e) => onTyped(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== 'Enter' || !typed.trim()) return;
            e.preventDefault(); // add the code instead of submitting the form
            onAdd();
          }}
          placeholder="Type the number"
          className="w-full min-w-0 rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-rose-500 focus:outline-none"
        />
        <button
          type="button"
          onClick={onAdd}
          disabled={!typed.trim()}
          aria-label="Add barcode"
          className="rounded-lg border border-zinc-700 px-2.5 text-zinc-200 hover:bg-zinc-800 disabled:opacity-40"
        >
          <Plus className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={onScan}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-zinc-700 px-3 py-2 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
        >
          <ScanBarcode className="h-4 w-4" /> Scan
        </button>
      </div>
      {error && (
        <p id="tobacco-barcode-error" role="alert" className="mt-1.5 text-xs text-amber-300">
          {error}
        </p>
      )}
    </div>
  );
}
