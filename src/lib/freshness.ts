import type { Tobacco } from '../types/shisha';

const DAY_MS = 24 * 60 * 60 * 1000;

export function daysOpen(t: Tobacco, now = Date.now()): number | null {
  if (!t.openedAt) return null;
  const opened = Date.parse(`${t.openedAt}T00:00:00`);
  if (!Number.isFinite(opened)) return null;
  // Midnight to midnight and rounded, because days are 23 or 25 hours long when the clocks change
  return Math.max(0, Math.round((new Date(now).setHours(0, 0, 0, 0) - opened) / DAY_MS));
}

export function isStale(t: Tobacco, staleAfterDays: number, now = Date.now()): boolean {
  const days = daysOpen(t, now);
  return staleAfterDays > 0 && t.inStash && days !== null && days > staleAfterDays;
}
