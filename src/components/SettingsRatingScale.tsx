import { Star } from 'lucide-react';
import { useState } from 'react';
import { formatRatingLong } from '../lib/rating';
import { useShishaStore } from '../store/useShishaStore';
import type { RatingScale } from '../types/shisha';
import { RatingBadge, RatingSlider } from './Rating';

const SCALES: Array<{ id: RatingScale; name: string }> = [
  { id: 'ten', name: 'Points to 10' },
  { id: 'stars', name: '5 stars' },
  { id: 'percent', name: 'Percent' },
];

export function SettingsRatingScale() {
  const { data, updateSettings } = useShishaStore();
  const { ratingScale } = data.settings;
  const [sample, setSample] = useState(8);

  return (
    <section className="space-y-3 rounded-2xl border border-zinc-800 bg-zinc-900/70 p-5">
      <div className="flex items-center gap-2">
        <Star className="h-4 w-4 text-amber-400" />
        <h2 className="text-base font-semibold text-zinc-100">Rating Scale</h2>
      </div>
      <p className="text-xs text-zinc-400">
        Changes how ratings are shown everywhere. Your ratings stay the same.
      </p>
      <div className="grid grid-cols-3 gap-2">
        {SCALES.map((scale) => (
          <button
            key={scale.id}
            type="button"
            aria-pressed={ratingScale === scale.id}
            onClick={() => updateSettings({ ratingScale: scale.id })}
            className={`rounded-xl border p-3 text-left transition ${
              ratingScale === scale.id
                ? 'border-emerald-500 bg-emerald-500/10'
                : 'border-zinc-800 bg-zinc-950 hover:border-zinc-700'
            }`}
          >
            <div className="text-xs font-semibold text-zinc-100 sm:text-sm">{scale.name}</div>
            <div className="mt-1 text-xs text-zinc-400">{formatRatingLong(8, scale.id)}</div>
          </button>
        ))}
      </div>
      <div className="flex items-center gap-4 rounded-xl border border-zinc-800 bg-zinc-950 p-3">
        <div className="flex-1">
          <RatingSlider label="Try it (nothing is saved)" value={sample} onChange={setSample} />
        </div>
        <RatingBadge rating={sample} />
      </div>
    </section>
  );
}
