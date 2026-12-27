import type { AppSettings, Feature, Routine } from '../types/shisha';

/** Parts of the app that can be turned off. Their data stays, it is only not shown. */
export const FEATURES: Array<{ id: Feature; label: string; about: string }> = [
  { id: 'mixes', label: 'Mixes', about: 'Recipes, mix ideas and the grams for each ingredient' },
  { id: 'sessions', label: 'Sessions', about: 'A log of what you smoked, with the Smoke buttons' },
  { id: 'timers', label: 'Timers', about: 'Coal timers, alarms and their settings' },
  { id: 'stats', label: 'Stats', about: 'Numbers and charts about your ratings, stash and sessions' },
  { id: 'prepare', label: 'Prepare a hookah', about: 'The step by step routine on the first tab' },
];

export type Features = Record<Feature, boolean>;

type Hidden = Pick<AppSettings, 'hiddenFeatures' | 'hiddenHere'>;

export const featuresOf = ({ hiddenFeatures, hiddenHere }: Hidden): Features =>
  Object.fromEntries(
    FEATURES.map(({ id }) => [id, !hiddenFeatures.includes(id) && !hiddenHere.includes(id)]),
  ) as Features;

export type FeatureState = 'on' | 'off-here' | 'off-everywhere';

/** Only the lists that really change, so hiding something here doesn't touch the other devices. */
export function withFeature(settings: Hidden, id: Feature, state: FeatureState): Partial<Hidden> {
  const changed: Partial<Hidden> = {};
  const put = (key: keyof Hidden, hidden: boolean) => {
    if (settings[key].includes(id) === hidden) return;
    changed[key] = hidden ? [...settings[key], id] : settings[key].filter((f) => f !== id);
  };
  put('hiddenFeatures', state === 'off-everywhere');
  put('hiddenHere', state === 'off-here');
  return changed;
}

export type NavTab = 'all' | 'tobaccos' | 'mixes' | 'stats' | 'sessions' | 'timers' | 'sync' | 'settings';

/** Without mixes "All" would be the tobaccos once more, so Tobaccos becomes the first tab. */
export const visibleTabs = (on: Features): NavTab[] => [
  ...(on.mixes ? (['all', 'tobaccos', 'mixes'] as const) : (['tobaccos'] as const)),
  ...(['stats', 'sessions', 'timers'] as const).filter((tab) => on[tab]),
  'sync',
  'settings',
];

/**
 * The routine as it is gone through: without timers their steps are only checked off, because what
 * to do in them still holds. Logging a session makes no sense without sessions and is left out.
 */
export const visibleRoutine = (routine: Routine, on: Features): Routine => ({
  ...routine,
  steps: routine.steps
    .filter((s) => on.sessions || s.action !== 'session')
    .map((s) => (s.action === 'timer' && !on.timers ? { ...s, action: 'check' } : s)),
});
