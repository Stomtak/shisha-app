import { useState } from 'react';
import { Star } from 'lucide-react';
import { waitingForRating } from '../lib/insights';
import { useShishaStore } from '../store/useShishaStore';

const HIDDEN_UNTIL_KEY = 'shisha-unrated-hidden-until';
const HIDE_MS = 3 * 24 * 60 * 60 * 1000;

function readHiddenUntil(): number {
  try {
    return Number(localStorage.getItem(HIDDEN_UNTIL_KEY)) || 0;
  } catch {
    return 0;
  }
}

export function UnratedReminder({ onRate }: { onRate: () => void }) {
  const { data } = useShishaStore();
  const [hiddenUntil, setHiddenUntil] = useState(readHiddenUntil);
  const count = waitingForRating(data.tobaccos).length;
  if (count === 0 || Date.now() < hiddenUntil) return null;

  const later = () => {
    const until = Date.now() + HIDE_MS;
    setHiddenUntil(until);
    try {
      localStorage.setItem(HIDDEN_UNTIL_KEY, String(until));
    } catch {
      // Then it only stays hidden until the next start
    }
  };

  return (
    <section
      aria-label="Rating reminder"
      className="mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-2.5"
    >
      <p className="flex items-center gap-2 text-sm text-amber-100">
        <Star aria-hidden="true" className="h-4 w-4 shrink-0 text-amber-400" />
        {count === 1 ? '1 tobacco is waiting for your rating' : `${count} tobaccos are waiting for your rating`}
      </p>
      <div className="flex gap-2 text-xs font-medium">
        <button
          type="button"
          onClick={onRate}
          className="rounded-lg bg-amber-400 px-3 py-2 text-zinc-950 hover:bg-amber-300"
        >
          Rate now
        </button>
        <button
          type="button"
          onClick={later}
          className="rounded-lg px-3 py-2 text-amber-100 hover:bg-amber-500/15"
        >
          Later
        </button>
      </div>
    </section>
  );
}
