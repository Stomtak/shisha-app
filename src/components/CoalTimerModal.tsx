import { Play, Save } from 'lucide-react';
import { useState } from 'react';
import { BOWL_HEAT_MINUTES, COAL_TYPES, coalSteps, type CoalType } from '../lib/coals';
import { useShishaStore } from '../store/useShishaStore';
import { useTimers } from '../store/useTimerStore';
import { Modal } from './Modal';

const MAX_MINUTES = 240;

export function CoalTimerModal({
  onClose,
  onSaved,
}: {
  onClose: () => void;
  onSaved: (presetName: string) => void;
}) {
  const { upsertTimerPreset } = useShishaStore();
  const { startFromPreset } = useTimers();
  const [coal, setCoal] = useState<CoalType | null>(null);
  const [heat, setHeat] = useState('');
  const [bowl, setBowl] = useState(String(BOWL_HEAT_MINUTES));
  const [ash, setAsh] = useState('');

  const times = [heat, bowl, ash].map(Number);
  const valid = coal !== null && times.every((m) => m > 0 && m <= MAX_MINUTES);
  const build = () => ({ name: coal!.name, steps: coalSteps(times[0], times[1], times[2]) });

  const fields = [
    { label: 'Heat the coals', value: heat, set: setHeat },
    { label: 'Heat the bowl', value: bowl, set: setBowl },
    { label: 'Ash the coals, repeats', value: ash, set: setAsh },
  ];

  return (
    <Modal
      title="Start by coal type"
      subtitle="The times are a starting point. Burners and bowls differ, so change them to fit yours."
      onClose={onClose}
      footer={
        <div className="flex flex-wrap justify-end gap-2">
          <button
            type="button"
            disabled={!valid}
            onClick={() => {
              const preset = build();
              upsertTimerPreset(preset);
              onSaved(preset.name);
              onClose();
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 px-4 py-2 text-sm font-medium text-zinc-200 hover:bg-zinc-800 disabled:opacity-40"
          >
            <Save className="h-4 w-4" /> Save as preset
          </button>
          <button
            type="button"
            disabled={!valid}
            onClick={() => {
              startFromPreset(build());
              onClose();
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-500 disabled:opacity-40"
          >
            <Play className="h-4 w-4" /> Start
          </button>
        </div>
      }
    >
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {COAL_TYPES.map((type) => (
          <button
            key={type.id}
            type="button"
            aria-pressed={coal?.id === type.id}
            onClick={() => {
              setCoal(type);
              setHeat(String(type.heatMinutes));
              setBowl(String(BOWL_HEAT_MINUTES));
              setAsh(String(type.ashMinutes));
            }}
            className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left text-sm transition ${
              coal?.id === type.id
                ? 'border-amber-500 bg-amber-500/10 text-zinc-100'
                : 'border-zinc-800 bg-zinc-950 text-zinc-200 hover:border-zinc-700'
            }`}
          >
            <span>{type.name}</span>
            <span className="shrink-0 text-xs text-zinc-500">{type.heatMinutes} min</span>
          </button>
        ))}
      </div>

      {coal && (
        <div className="mt-4 space-y-2">
          {fields.map((field) => (
            <label
              key={field.label}
              className="flex items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-zinc-950 p-3 text-sm text-zinc-300"
            >
              <span>{field.label}</span>
              <span className="flex items-center gap-1.5">
                <input
                  type="number"
                  inputMode="decimal"
                  min={0.1}
                  max={MAX_MINUTES}
                  step="any"
                  value={field.value}
                  onChange={(e) => field.set(e.target.value)}
                  className="w-20 rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-right text-sm text-zinc-100 focus:border-amber-500 focus:outline-none"
                />
                <span className="text-xs text-zinc-400">min</span>
              </span>
            </label>
          ))}
        </div>
      )}
    </Modal>
  );
}
