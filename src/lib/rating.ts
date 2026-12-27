import type { RatingScale } from '../types/shisha';

/** Ratings are always stored as 0..10. The scale only changes how they are shown. */
export function formatRating(rating: number, scale: RatingScale): string {
  if (!(rating > 0)) return '—';
  if (scale === 'stars') return `${Number((rating / 2).toFixed(2))} ★`;
  if (scale === 'percent') return `${Math.round(rating * 10)}%`;
  return rating.toFixed(1);
}

export function formatRatingLong(rating: number, scale: RatingScale): string {
  if (!(rating > 0)) return 'Unrated';
  if (scale === 'stars') return `${Number((rating / 2).toFixed(2))} of 5 ★`;
  if (scale === 'percent') return formatRating(rating, scale);
  return `${rating.toFixed(1)} / 10`;
}

/** Slider step on the stored 0..10 scale: half points, half stars or 5%. */
export function ratingStep(scale: RatingScale): number {
  return scale === 'stars' ? 1 : 0.5;
}
