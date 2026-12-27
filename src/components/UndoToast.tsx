import { Undo2 } from 'lucide-react';
import { dismissUndo, useUndoOffer } from '../lib/undo';

export function UndoToast() {
  const offer = useUndoOffer();
  return (
    <div
      role="status"
      className="undo-toast pointer-events-none fixed inset-x-3 bottom-[4.5rem] z-[60] flex justify-center md:bottom-5"
    >
      {offer && (
        <div className="pointer-events-auto flex max-w-full items-center gap-3 rounded-xl border border-zinc-600 bg-zinc-800 py-1.5 pl-4 pr-1.5 text-sm text-zinc-100 shadow-2xl">
          <span className="min-w-0 truncate">{offer.text}</span>
          <button
            type="button"
            onClick={() => {
              offer.run();
              dismissUndo();
            }}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-2 font-semibold text-amber-300 hover:bg-zinc-700"
          >
            <Undo2 className="h-4 w-4" /> Undo
          </button>
        </div>
      )}
    </div>
  );
}
