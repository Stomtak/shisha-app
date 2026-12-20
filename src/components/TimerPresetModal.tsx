import { GitBranch, Link2, Plus, Repeat, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import type { TimerPreset, TimerStep } from '../types/shisha';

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
  nextSteps: DraftStep[];
}

function toDraft(steps: TimerStep[]): DraftStep[] {
  return steps.map((s) => ({
    id: s.id,
    label: s.label,
    minutes: String(Number((s.durationSeconds / 60).toFixed(2))),
    loop: s.loop,
    nextSteps: s.nextSteps ? toDraft(s.nextSteps) : [],
  }));
}

function cloneDraftWithNewIds(steps: TimerStep[]): DraftStep[] {
  return steps.map((s) => ({
    id: crypto.randomUUID(),
    label: s.label,
    minutes: String(Number((s.durationSeconds / 60).toFixed(2))),
    loop: s.loop,
    nextSteps: s.nextSteps ? cloneDraftWithNewIds(s.nextSteps) : [],
  }));
}

function fromDraft(steps: DraftStep[]): TimerStep[] {
  const out: TimerStep[] = [];
  for (const s of steps) {
    const mins = Number(s.minutes);
    if (!s.label.trim() || !Number.isFinite(mins) || mins <= 0) continue;
    const children = fromDraft(s.nextSteps);
    out.push({
      id: s.id,
      label: s.label.trim(),
      durationSeconds: Math.max(5, Math.round(mins * 60)),
      loop: s.loop,
      ...(children.length > 0 ? { nextSteps: children } : {}),
    });
  }
  return out;
}

function updateNode(
  nodes: DraftStep[],
  targetId: string,
  fn: (node: DraftStep) => DraftStep,
): DraftStep[] {
  return nodes.map((n) => {
    if (n.id === targetId) return fn(n);
    if (n.nextSteps.length === 0) return n;
    return { ...n, nextSteps: updateNode(n.nextSteps, targetId, fn) };
  });
}

function deleteNode(nodes: DraftStep[], targetId: string): DraftStep[] {
  return nodes
    .filter((n) => n.id !== targetId)
    .map((n) =>
      n.nextSteps.length > 0 ? { ...n, nextSteps: deleteNode(n.nextSteps, targetId) } : n,
    );
}

function StepNodeEditor({
  node,
  depth,
  branchLabel,
  canDelete,
  selectablePresets,
  onUpdate,
  onAddChild,
  onAppendPreset,
  onDelete,
}: {
  node: DraftStep;
  depth: number;
  branchLabel?: string;
  canDelete: boolean;
  selectablePresets: TimerPreset[];
  onUpdate: (id: string, patch: Partial<DraftStep>) => void;
  onAddChild: (parentId: string) => void;
  onAppendPreset: (parentId: string, presetId: string) => void;
  onDelete: (id: string) => void;
}) {
  const [presetToChain, setPresetToChain] = useState('');

  return (
    <div className={depth > 0 ? 'ml-4 border-l-2 border-zinc-800 pl-3 pt-2 sm:ml-6 sm:pl-4' : ''}>
      {branchLabel && (
        <div className="mb-1 inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-violet-300">
          <GitBranch className="h-3 w-3" /> {branchLabel}
        </div>
      )}

      <div className="space-y-2.5 rounded-xl border border-zinc-800 bg-zinc-950/90 p-3">
        <div className="flex flex-wrap items-center gap-2">
          <input
            required
            value={node.label}
            onChange={(e) => onUpdate(node.id, { label: e.target.value })}
            placeholder="Timer name (e.g. Coal Heat-up)"
            className="min-w-[140px] flex-1 rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-100 focus:border-amber-500 focus:outline-none"
          />
          <div className="flex items-center gap-1">
            <input
              type="number"
              min={0.1}
              max={240}
              step="any"
              required
              value={node.minutes}
              onChange={(e) => onUpdate(node.id, { minutes: e.target.value })}
              className="w-18 rounded-lg border border-zinc-700 bg-zinc-900 px-2 py-1.5 text-right text-xs font-semibold text-zinc-100 focus:border-amber-500 focus:outline-none"
            />
            <span className="text-xs text-zinc-400">min</span>
          </div>
          {canDelete && (
            <button
              type="button"
              onClick={() => onDelete(node.id)}
              className="rounded-lg p-1 text-zinc-500 hover:bg-zinc-800 hover:text-rose-400"
              title="Remove step"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-zinc-300">
            <input
              type="checkbox"
              checked={node.loop}
              onChange={(e) => onUpdate(node.id, { loop: e.target.checked })}
              className="accent-emerald-500"
            />
            <Repeat className="h-3.5 w-3.5 text-emerald-400" />
            Repeat on Done
          </label>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => onAddChild(node.id)}
              className="inline-flex items-center gap-1 rounded-lg border border-dashed border-zinc-700 px-2 py-1 text-[11px] font-medium text-amber-300 hover:border-amber-500"
            >
              <Plus className="h-3 w-3" />
              {node.nextSteps.length === 0 ? 'Add Next Timer' : 'Add Parallel Branch'}
            </button>

            {selectablePresets.length > 0 && (
              <div className="flex items-center gap-1">
                <select
                  value={presetToChain}
                  onChange={(e) => setPresetToChain(e.target.value)}
                  className="max-w-[140px] rounded-lg border border-zinc-800 bg-zinc-900 px-1.5 py-1 text-[11px] text-zinc-300"
                >
                  <option value="">Chain preset...</option>
                  {selectablePresets.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
                {presetToChain && (
                  <button
                    type="button"
                    onClick={() => {
                      onAppendPreset(node.id, presetToChain);
                      setPresetToChain('');
                    }}
                    className="inline-flex items-center gap-0.5 rounded-lg bg-violet-600 px-2 py-1 text-[11px] font-medium text-white hover:bg-violet-500"
                  >
                    <Link2 className="h-3 w-3" /> Add
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {node.nextSteps.length > 0 && (
        <div className="space-y-1">
          {node.nextSteps.map((child, idx) => (
            <StepNodeEditor
              key={child.id}
              node={child}
              depth={depth + 1}
              branchLabel={
                node.nextSteps.length > 1
                  ? `Branch ${idx + 1} (starts after "${node.label || 'step'}")`
                  : `After "${node.label || 'step'}"`
              }
              canDelete={true}
              selectablePresets={selectablePresets}
              onUpdate={onUpdate}
              onAddChild={onAddChild}
              onAppendPreset={onAppendPreset}
              onDelete={onDelete}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export function TimerPresetModal({
  initial,
  existingPresets,
  onSave,
  onClose,
}: TimerPresetModalProps) {
  const [name, setName] = useState(initial?.name ?? '');
  const [steps, setSteps] = useState<DraftStep[]>(() => {
    if (initial?.steps && initial.steps.length > 0) {
      return toDraft(initial.steps);
    }
    return [
      {
        id: crypto.randomUUID(),
        label: 'Coal Heat-up',
        minutes: '17',
        loop: false,
        nextSteps: [
          {
            id: crypto.randomUUID(),
            label: 'Bowl Heat-up',
            minutes: '7',
            loop: false,
            nextSteps: [
              {
                id: crypto.randomUUID(),
                label: 'Ash Coals',
                minutes: '15',
                loop: true,
                nextSteps: [],
              },
            ],
          },
          {
            id: crypto.randomUUID(),
            label: 'Prepare More Coals',
            minutes: '75',
            loop: false,
            nextSteps: [],
          },
        ],
      },
    ];
  });

  const handleUpdate = (id: string, patch: Partial<DraftStep>) => {
    setSteps((prev) => updateNode(prev, id, (n) => ({ ...n, ...patch })));
  };

  const handleAddChild = (parentId: string) => {
    setSteps((prev) =>
      updateNode(prev, parentId, (n) => ({
        ...n,
        nextSteps: [
          ...n.nextSteps,
          {
            id: crypto.randomUUID(),
            label: 'Next Timer',
            minutes: '15',
            loop: false,
            nextSteps: [],
          },
        ],
      })),
    );
  };

  const handleAppendPreset = (parentId: string, presetId: string) => {
    const found = existingPresets.find((p) => p.id === presetId);
    if (!found || !found.steps?.length) return;
    const cloned = cloneDraftWithNewIds(found.steps);
    setSteps((prev) =>
      updateNode(prev, parentId, (n) => ({
        ...n,
        nextSteps: [...n.nextSteps, ...cloned],
      })),
    );
  };

  const handleDelete = (id: string) => {
    setSteps((prev) => deleteNode(prev, id));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = fromDraft(steps);
    if (!name.trim() || cleaned.length === 0) return;

    onSave({
      id: initial?.id,
      name: name.trim(),
      steps: cleaned,
    });
    onClose();
  };

  const selectablePresets = existingPresets.filter((p) => !p.deleted && p.id !== initial?.id);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs">
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-zinc-800 bg-zinc-900 p-5 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold text-zinc-100">
              {initial ? 'Edit Timer / Chain' : 'Build Timer / Chain'}
            </h2>
            <p className="text-xs text-zinc-400">
              Add next timers or parallel branches under any step. All child branches start together
              when their parent timer finishes.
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
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-400">Preset Name *</label>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Full Session Chain"
              className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-amber-500 focus:outline-none"
            />
          </div>

          <div className="space-y-3">
            {steps.map((root, idx) => (
              <StepNodeEditor
                key={root.id}
                node={root}
                depth={0}
                branchLabel={steps.length > 1 ? `Parallel Start ${idx + 1}` : undefined}
                canDelete={steps.length > 1}
                selectablePresets={selectablePresets}
                onUpdate={handleUpdate}
                onAddChild={handleAddChild}
                onAppendPreset={handleAppendPreset}
                onDelete={handleDelete}
              />
            ))}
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
              {initial ? 'Save Timer' : 'Create Timer'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
