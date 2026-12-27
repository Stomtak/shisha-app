import { Leaf } from 'lucide-react';
import { useShishaStore } from '../store/useShishaStore';
import { LeafFilter } from './LeafFilter';

export function SettingsLeaf() {
  const { data, updateSettings } = useShishaStore();
  return (
    <section className="space-y-3 rounded-2xl border border-zinc-800 bg-zinc-900/70 p-5">
      <div className="flex items-center gap-2">
        <Leaf className="h-4 w-4 text-emerald-400" />
        <h2 className="text-base font-semibold text-zinc-100">Tobacco I Smoke</h2>
      </div>
      <p className="text-xs text-zinc-400">
        Chosen for you in Browse brands and Find by taste. You can still switch it there.
      </p>
      <LeafFilter
        label="Tobacco I smoke"
        value={data.settings.leafPreference}
        onChange={(leafPreference) => updateSettings({ leafPreference })}
      />
    </section>
  );
}
