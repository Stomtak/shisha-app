import { useState } from 'react';
import { parseTypedBarcode } from '../lib/barcode';
import { CameraView } from './CameraView';
import { Modal } from './Modal';

export function BarcodeCamera({
  onCode,
  onClose,
}: {
  onCode: (code: string) => void;
  onClose: () => void;
}) {
  const [typed, setTyped] = useState('');
  const [typedError, setTypedError] = useState('');

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const result = parseTypedBarcode(typed);
    if ('error' in result) setTypedError(result.error);
    else onCode(result.code);
  };

  return (
    <Modal title="Scan barcode" size="sm" onClose={onClose}>
      <div className="space-y-4">
        <CameraView kind="barcode" onCode={onCode} />

        <form onSubmit={submit} className="border-t border-zinc-800 pt-4">
          <label htmlFor="barcode-typed" className="mb-1 block text-xs font-medium text-zinc-400">
            Or type the number under the bars
          </label>
          <div className="flex gap-2">
            <input
              id="barcode-typed"
              value={typed}
              inputMode="numeric"
              autoComplete="off"
              placeholder="e.g. 4006381333931"
              aria-describedby={typedError ? 'barcode-error' : undefined}
              onChange={(e) => {
                setTyped(e.target.value);
                setTypedError('');
              }}
              className="min-w-0 flex-1 rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-rose-500 focus:outline-none"
            />
            <button
              type="submit"
              disabled={!typed.trim()}
              className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-medium text-white hover:bg-rose-500 disabled:opacity-40"
            >
              Use
            </button>
          </div>
          {typedError && (
            <p id="barcode-error" role="alert" className="mt-1.5 text-xs text-amber-300">
              {typedError}
            </p>
          )}
        </form>
      </div>
    </Modal>
  );
}
