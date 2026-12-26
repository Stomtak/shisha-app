import { useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import { searchBrands, searchFlavors } from '../lib/catalog';
import { useCatalog } from '../lib/useCatalog';
import type { Mix, MixIngredient, Tobacco } from '../types/shisha';
import { SuggestInput } from './SuggestInput';

interface MixModalProps {
  initial?: Mix;
  tobaccos: Tobacco[];
  onSave: (input: Omit<Mix, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }) => void;
  onClose: () => void;
}

export function MixModal({ initial, tobaccos, onSave, onClose }: MixModalProps) {
  const catalog = useCatalog(tobaccos);
  const activeTobaccos = tobaccos.filter((t) => !t.deleted);
  const [name, setName] = useState(initial?.name ?? '');
  const [rating, setRating] = useState(initial?.rating ?? 8.5);
  const [bowl, setBowl] = useState(initial?.bowl ?? '');
  const [pack, setPack] = useState(initial?.pack ?? '');
  const [coals, setCoals] = useState(initial?.coals ?? '');
  const [tagsText, setTagsText] = useState((initial?.tags ?? []).join(', '));
  const [notes, setNotes] = useState(initial?.notes ?? '');
  const [ingredients, setIngredients] = useState<MixIngredient[]>(
    initial?.ingredients && initial.ingredients.length > 0
      ? initial.ingredients
      : [
          { brand: '', flavor: '', percentage: 60 },
          { brand: '', flavor: '', percentage: 40 },
        ],
  );

  const totalPct = ingredients.reduce((sum, i) => sum + (Number(i.percentage) || 0), 0);

  const updateIngredient = (index: number, patch: Partial<MixIngredient>) => {
    setIngredients((prev) => prev.map((ing, i) => (i === index ? { ...ing, ...patch } : ing)));
  };

  const selectTobacco = (index: number, tobaccoId: string) => {
    const found = activeTobaccos.find((t) => t.id === tobaccoId);
    if (!found) {
      updateIngredient(index, { tobaccoId: undefined });
      return;
    }
    updateIngredient(index, {
      tobaccoId: found.id,
      brand: found.brand,
      flavor: found.flavor,
    });
  };

  const addIngredient = () => {
    const rem = Math.max(5, 100 - totalPct);
    setIngredients((prev) => [...prev, { brand: '', flavor: '', percentage: rem }]);
  };

  const removeIngredient = (index: number) => {
    setIngredients((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = ingredients
      .filter((i) => i.brand.trim() && i.flavor.trim() && i.percentage > 0)
      .map((i) => ({
        ...i,
        brand: i.brand.trim(),
        flavor: i.flavor.trim(),
        percentage: Math.round(i.percentage),
      }));
    if (!name.trim() || cleaned.length === 0) return;

    const tags = tagsText
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);

    onSave({
      id: initial?.id,
      name: name.trim(),
      ingredients: cleaned,
      rating,
      tags,
      notes: notes.trim(),
      bowl: bowl.trim() || undefined,
      pack: pack.trim() || undefined,
      coals: coals.trim() || undefined,
      createdBy: initial?.createdBy,
      friendRatings: initial?.friendRatings,
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs">
      <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-zinc-800 bg-zinc-900 p-5 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-zinc-100">
            {initial ? 'Edit Mix Recipe' : 'Create Mix Recipe'}
          </h2>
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
            <label className="mb-1 block text-xs font-medium text-zinc-400">Mix Name *</label>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Icy Pink Citrus"
              className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-rose-500 focus:outline-none"
            />
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-zinc-400">Ingredients &amp; Ratios *</label>
              <span
                className={`text-xs font-semibold ${
                  totalPct === 100 ? 'text-emerald-400' : 'text-amber-400'
                }`}
              >
                Total: {totalPct}%
              </span>
            </div>

            {ingredients.map((ing, idx) => (
              <div
                key={idx}
                className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-2.5 space-y-2"
              >
                <div className="flex items-center gap-2">
                  <select
                    value={ing.tobaccoId ?? ''}
                    onChange={(e) => selectTobacco(idx, e.target.value)}
                    className="flex-1 rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-200 focus:border-rose-500 focus:outline-none"
                  >
                    <option value="">-- Pick from diary (or type below) --</option>
                    {activeTobaccos.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.brand} - {t.flavor} {t.inStash ? '(In Stash)' : ''}
                      </option>
                    ))}
                  </select>
                  <div className="flex items-center gap-1">
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={ing.percentage}
                      onChange={(e) =>
                        updateIngredient(idx, { percentage: Math.max(0, Number(e.target.value)) })
                      }
                      className="w-16 rounded-lg border border-zinc-700 bg-zinc-900 px-2 py-1.5 text-right text-xs font-semibold text-zinc-100 focus:border-rose-500 focus:outline-none"
                    />
                    <span className="text-xs text-zinc-400">%</span>
                  </div>
                  {ingredients.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeIngredient(idx)}
                      className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-800 hover:text-rose-400"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <SuggestInput
                    ariaLabel={`Ingredient ${idx + 1} brand`}
                    value={ing.brand}
                    onChange={(brand) => updateIngredient(idx, { brand, tobaccoId: undefined })}
                    suggestions={searchBrands(catalog, ing.brand)}
                    onPick={(brand) => updateIngredient(idx, { brand, tobaccoId: undefined })}
                    primary={(b) => b}
                    placeholder="Brand"
                    className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-100 focus:border-rose-500 focus:outline-none"
                  />
                  <SuggestInput
                    ariaLabel={`Ingredient ${idx + 1} flavor`}
                    value={ing.flavor}
                    onChange={(flavor) => updateIngredient(idx, { flavor, tobaccoId: undefined })}
                    suggestions={searchFlavors(catalog, ing.brand, ing.flavor)}
                    onPick={({ brand, flavor }) =>
                      updateIngredient(idx, { brand, flavor, tobaccoId: undefined })
                    }
                    primary={(f) => f.flavor}
                    secondary={(f) => [f.brand, f.line].filter(Boolean).join(' · ')}
                    placeholder="Flavor"
                    className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-100 focus:border-rose-500 focus:outline-none"
                  />
                </div>
              </div>
            ))}

            <button
              type="button"
              onClick={addIngredient}
              className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-zinc-700 px-3 py-1.5 text-xs font-medium text-zinc-300 hover:border-rose-500 hover:text-rose-300"
            >
              <Plus className="h-3.5 w-3.5" /> Add Ingredient
            </button>
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between text-xs font-medium text-zinc-400">
              <span>Rating</span>
              <span className="font-semibold text-rose-400">
                {rating === 0 ? 'Unrated' : `${rating.toFixed(1)} / 10`}
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={10}
              step={0.5}
              value={rating}
              onChange={(e) => setRating(Number(e.target.value))}
              className="w-full accent-rose-500"
            />
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="mb-1 block text-xs text-zinc-400">Bowl</label>
              <input
                value={bowl}
                onChange={(e) => setBowl(e.target.value)}
                placeholder="Phunnel"
                className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-100 focus:border-rose-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-zinc-400">Pack</label>
              <input
                value={pack}
                onChange={(e) => setPack(e.target.value)}
                placeholder="Fluff / Dense"
                className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-100 focus:border-rose-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-zinc-400">Coals</label>
              <input
                value={coals}
                onChange={(e) => setCoals(e.target.value)}
                placeholder="3x 26mm"
                className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-100 focus:border-rose-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-400">Tags (comma-separated)</label>
            <input
              value={tagsText}
              onChange={(e) => setTagsText(e.target.value)}
              placeholder="fruity, citrus, icy, dessert"
              className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-rose-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-400">Notes</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Layering order, flavor progression..."
              className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-rose-500 focus:outline-none"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-zinc-700 px-4 py-2 text-sm font-medium text-zinc-300 hover:bg-zinc-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-medium text-white hover:bg-rose-500"
            >
              {initial ? 'Save Mix' : 'Create Mix'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
