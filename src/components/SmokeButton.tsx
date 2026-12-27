import { Flame } from 'lucide-react';
import { useFeatures } from '../store/useFeatures';
import { openSessionForm } from '../lib/sessionForm';
import type { Mix, Tobacco } from '../types/shisha';

/** Opens a new session with this mix or tobacco filled in. */
export function SmokeButton({ mix, tobacco }: { mix?: Mix; tobacco?: Tobacco }) {
  if (!useFeatures().sessions) return null;
  return (
    <button
      type="button"
      onClick={() => openSessionForm({ mix, tobacco })}
      aria-label={`Smoke ${mix?.name ?? `${tobacco?.brand} ${tobacco?.flavor}`}`}
      className="inline-flex items-center gap-1 rounded-lg bg-rose-600/15 px-2 py-1.5 text-xs font-medium text-rose-300 hover:bg-rose-600/30"
    >
      <Flame className="h-4 w-4" /> Smoke
    </button>
  );
}
