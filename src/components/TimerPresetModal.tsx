import { ArrowDown, ChevronDown, ChevronUp, Link2, Plus, Repeat, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import type { TimerCategory, TimerPreset, TimerStep } from '../types/shisha';

interface TimerPresetModalProps {
  initial?: TimerPreset;
  existingPresets: TimerPreset[];
  onSave: (input: Omit<TimerPreset, 'id' | 'updatedAt'> & { id?: string }) => void;
  onClose: () => void;
}

interface DraftStep {
  id: string;
  label: string;
  minutes: string;
  loop: boolean;
}

export function TimerPresetModal({
  initial,
  existingPresets,
  onSave,
  onClose,
}: TimerPresetModalProps) {
  const [name, setName] = useState(initial?.name ?? '');
  const [category, setCategory] = useState<TimerCategory>(initial?.category ?? 'session');
  const [steps, setSteps] = useState<DraftStep[]>(() => {
    if (initial?.steps && initial.steps.length > 0) {
      return initial.steps.map((s) => ({
        id: s.id,
        label: s.label,
        minutes: String(Number((s.durationSeconds / 60).toFixed(2))),
        loop: s.loop,
      }));
    }
    return [
      { id: crypto.randomUUID(), label: 'Coal Burner Heat-up', minutes: '8', loop: false },
      { id: crypto.randomUUID(), label: 'Bowl Warm-up', minutes: '5', loop: false },
      { id: crypto.randomUUID(), label: 'Ash & Flip Coals', minutes: '15', loop: true },
    ];
  });
  const [appendPresetId, setAppendPresetId] = useState('');

  const updateStep = (index: number, patch: Partial<DraftStep>) => {
    setSteps((prev) => prev.map((s, i) => (i === index ? { ...s, ...patch } : s)));
  };

  const addBlankStep = () => {
    setSteps((prev) => [
      ...prev,
      {
        id: crypto.randomUUID(),
        label: `Step ${prev.length + 1}`,
        minutes: '15',
        loop: false,
      },
    ]);
  };

  const appendExistingPreset = () => {
    const found = existingPresets.find((p) => p.id === appendPresetId);
    if (!found || !found.steps?.length) return;
    const cloned: DraftStep[] = found.steps.map((s) => ({
      id: crypto.randomUUID(),
      label: s.label,
      minutes: String(Number((s.durationSeconds / 60).toFixed(2))),
      loop: s.loop,
    }));
    setSteps((prev) => [...prev, ...cloned]);
    setAppendPresetId('');
  };

  const moveStep = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= steps.length) return;
    setSteps((prev) => {
      const next = [...prev];
      const [item] = next.splice(index, 1);
      next.splice(target, 0, item);
      return next;
    });
  };

  const removeStep = (index: number) => {
    setSteps((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned: TimerStep[] = steps
      .map((s) => ({ ...s, parsedMinutes: Number(s.minutes) }))
      .filter((s) => s.label.trim() && Number.isFinite(s.parsedMinutes) && s.parsedMinutes > 0)
      .map((s) => ({
        id: s.id,
        label: s.label.trim(),
        durationSeconds: Math.max(5, Math.round(s.parsedMinutes * 60)),
        loop: s.loop,
      }));
    if (!name.trim() || cleaned.length === 0) return;

    onSave({
      id: initial?.id,
      name: name.trim(),
      category,
      steps: cleaned,
    });
    onClose();
  };

  const selectablePresets = existingPresets.filter((p) => !p.deleted && p.id !== initial?.id);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs">
      <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-zinc-800 bg-zinc-900 p-5 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold text-zinc-100">
              {initial ? 'Edit Timer / Chain' : 'Create Timer / Chain'}
            </h2>
            <p className="text-xs text-zinc-400">
              Add 1 step for a single timer, or chain multiple steps that run one after another when
              you click Done.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-zinc-400">Preset Name *</label>
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Darkleaf Full Session"
                className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-amber-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-400">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as TimerCategory)}
                className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-amber-500 focus:outline-none"
              >
                <option value="session">Session Chain</option>
                <option value="ashing">Coal Ashing</option>
                <option value="heatup">Coal Heat-up</option>
                <option value="warmup">Bowl Warm-up</option>
                <option value="custom">Custom</option>
              </select>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                Timer Chain ({steps.length} {steps.length === 1 ? 'step' : 'steps'})
              </label>
            </div>

            {steps.map((step, idx) => (
              <div key={step.id}>
                <div className="rounded-xl border border-zinc-800 bg-zinc-950/80 p-3 space-y-2.5">
                  <div className="flex items-center gap-2">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-amber-500/20 text-xs font-bold text-amber-300">
                      {idx + 1}
                    </span>
                    <input
                      required
                      value={step.label}
                      onChange={(e) => updateStep(idx, { label: e.target.value })}
                      placeholder="Step label (e.g. Ash Coals)"
                      className="flex-1 rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-100 focus:border-amber-500 focus:outline-none"
                    />
                    <div className="flex items-center gap-1">
                      <input
                        type="number"
                        min={0.1}
                        max={240}
                        step="any"
                        required
                        value={step.minutes}
                        onChange={(e) => updateStep(idx, { minutes: e.target.value })}
                        className="w-18 rounded-lg border border-zinc-700 bg-zinc-900 px-2 py-1.5 text-right text-xs font-semibold text-zinc-100 focus:border-amber-500 focus:outline-none"
                      />
                      <span className="text-xs text-zinc-400">min</span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pl-8">
                    <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-zinc-300">
                      <input
                        type="checkbox"
                        checked={step.loop}
                        onChange={(e) => updateStep(idx, { loop: e.target.checked })}
                        className="accent-emerald-500"
                      />
                      <Repeat className="h-3.5 w-3.5 text-emerald-400" />
                      Repeat this step on Done
                    </label>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveStep(idx, -1)}
                        className="rounded p-1 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100 disabled:opacity-30"
                        title="Move up"
                      >
                        <ChevronUp className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === steps.length - 1}
                        onClick={() => moveStep(idx, 1)}
                        className="rounded p-1 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100 disabled:opacity-30"
                        title="Move down"
                      >
                        <ChevronDown className="h-4 w-4" />
                      </button>
                      {steps.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeStep(idx)}
                          className="rounded p-1 text-zinc-500 hover:bg-zinc-800 hover:text-rose-400"
                          title="Remove step"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {idx < steps.length - 1 && (
                  <div className="flex items-center justify-center gap-1 py-1 text-[11px] text-zinc-500">
                    <ArrowDown className="h-3.5 w-3.5 text-amber-500/80" />
                    <span>{step.loop ? 'or skip to next step' : 'on Done → starts next step'}</span>
                  </div>
                )}
              </div>
            ))}

            <div className="flex flex-wrap items-center gap-2 pt-2">
              <button
                type="button"
                onClick={addBlankStep}
                className="inline-flex items-center gap-1.5 rounded-xl border border-dashed border-zinc-700 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:border-amber-500 hover:text-amber-300"
              >
                <Plus className="h-3.5 w-3.5" /> Add Next Step
              </button>

              {selectablePresets.length > 0 && (
                <div className="flex flex-1 items-center gap-1.5 min-w-[200px]">
                  <select
                    value={appendPresetId}
                    onChange={(e) => setAppendPresetId(e.target.value)}
                    className="flex-1 rounded-xl border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-300 focus:border-violet-500 focus:outline-none"
                  >
                    <option value="">Chain an existing preset...</option>
                    {selectablePresets.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.steps.length} {p.steps.length === 1 ? 'step' : 'steps'})
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={!appendPresetId}
                    onClick={appendExistingPreset}
                    className="inline-flex items-center gap-1 rounded-xl bg-violet-600/90 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-violet-500 disabled:opacity-40"
                  >
                    <Link2 className="h-3.5 w-3.5" /> Append
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="flex justify-end gap-2 border-t border-zinc-800 pt-3">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-zinc-700 px-4 py-2 text-sm font-medium text-zinc-300 hover:bg-zinc-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-xl bg-amber-600 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-500"
            >
              {initial ? 'Save Chain' : 'Create Preset'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
