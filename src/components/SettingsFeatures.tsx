import { LayoutList } from 'lucide-react';
import { FEATURES, withFeature, type FeatureState } from '../lib/features';
import { useFeatures } from '../store/useFeatures';
import { useShishaStore } from '../store/useShishaStore';
import { useTimers } from '../store/useTimerStore';
import type { Feature } from '../types/shisha';

const SCOPES: Array<{ id: Exclude<FeatureState, 'on'>; label: string }> = [
  { id: 'off-here', label: 'This device' },
  { id: 'off-everywhere', label: 'All devices' },
];

export function SettingsFeatures() {
  const { data, updateSettings } = useShishaStore();
  const { timers, stopAll } = useTimers();
  const on = useFeatures();

  const set = (id: Feature, state: FeatureState) => {
    if (id === 'timers' && state !== 'on' && timers.length > 0) {
      // An alarm must never ring from a part of the app that can't be seen
      if (!window.confirm('Turning timers off stops the ones that are running. Continue?')) return;
      stopAll();
    }
    updateSettings(withFeature(data.settings, id, state));
  };

  return (
    <section className="space-y-3 rounded-2xl border border-zinc-800 bg-zinc-900/70 p-5">
      <div className="flex items-center gap-2">
        <LayoutList className="h-4 w-4 text-rose-400" />
        <h2 className="text-base font-semibold text-zinc-100">What I Use</h2>
      </div>
      <p className="text-xs text-zinc-400">
        Turn off what you don&apos;t need and it disappears from the whole app. Nothing is deleted,
        so it all comes back when you turn it on again.
      </p>
      <ul className="divide-y divide-zinc-800 rounded-xl border border-zinc-800 bg-zinc-950">
        {FEATURES.map((f) => {
          const everywhere = data.settings.hiddenFeatures.includes(f.id);
          return (
            <li key={f.id} className="space-y-2.5 p-3">
              <button
                type="button"
                role="switch"
                aria-checked={on[f.id]}
                aria-label={f.label}
                onClick={() => set(f.id, on[f.id] ? 'off-here' : 'on')}
                className="flex w-full items-center justify-between gap-3 text-left"
              >
                <span className="min-w-0">
                  <span className="block text-sm font-medium text-zinc-100">{f.label}</span>
                  <span className="block text-xs text-zinc-400">{f.about}</span>
                </span>
                <span
                  aria-hidden="true"
                  className={`flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors ${
                    on[f.id] ? 'bg-rose-600' : 'bg-zinc-700'
                  }`}
                >
                  <span
                    className={`h-5 w-5 rounded-full bg-white transition-transform ${on[f.id] ? 'translate-x-5' : ''}`}
                  />
                </span>
              </button>
              {!on[f.id] && (
                <div
                  role="group"
                  aria-label={`Where ${f.label} is hidden`}
                  className="flex flex-wrap items-center gap-2 text-xs text-zinc-400"
                >
                  Hidden on
                  <span className="flex rounded-lg border border-zinc-800 bg-zinc-900 p-0.5">
                    {SCOPES.map((scope) => {
                      const active = everywhere === (scope.id === 'off-everywhere');
                      return (
                        <button
                          key={scope.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() => set(f.id, scope.id)}
                          className={`rounded-md px-2.5 py-1.5 font-medium ${
                            active ? 'bg-zinc-700 text-zinc-100' : 'text-zinc-400 hover:text-zinc-200'
                          }`}
                        >
                          {scope.label}
                        </button>
                      );
                    })}
                  </span>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {data.settings.syncProvider === 'none' && data.settings.hiddenFeatures.length > 0 && (
        <p className="text-xs text-zinc-400">
          Your other devices follow once you turn on sync in Sync &amp; Share.
        </p>
      )}
    </section>
  );
}
