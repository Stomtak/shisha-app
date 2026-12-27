import { Star } from 'lucide-react';
import { formatRating, formatRatingLong, ratingStep } from '../lib/rating';
import { useShishaStore } from '../store/useShishaStore';

/** A rating in the scale chosen in Settings. */
export function RatingText({ rating }: { rating: number }) {
  const { ratingScale } = useShishaStore().data.settings;
  return <>{formatRating(rating, ratingScale)}</>;
}

export function RatingBadge({ rating }: { rating: number }) {
  const { ratingScale } = useShishaStore().data.settings;
  return (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-zinc-950 px-2 py-1 text-xs font-semibold text-zinc-100">
      {ratingScale !== 'stars' && <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />}
      {formatRating(rating, ratingScale)}
    </span>
  );
}

export function RatingSlider({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (rating: number) => void;
}) {
  const { ratingScale } = useShishaStore().data.settings;
  return (
    <label className="block">
      <span className="mb-1 flex items-center justify-between text-xs font-medium text-zinc-400">
        <span>{label}</span>
        <span className="font-semibold text-rose-400">{formatRatingLong(value, ratingScale)}</span>
      </span>
      <input
        type="range"
        min={0}
        max={10}
        step={ratingStep(ratingScale)}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-rose-500"
      />
    </label>
  );
}
