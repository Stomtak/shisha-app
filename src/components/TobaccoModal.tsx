import { useState } from 'react';
import { X } from 'lucide-react';
import { searchBrands, searchFlavors, tagsFor, type CatalogFlavor } from '../lib/catalog';
import { useCatalog } from '../lib/useCatalog';
import { useShishaStore } from '../store/useShishaStore';
import type { LeafType, StashMode, Tobacco } from '../types/shisha';
import { SuggestInput } from './SuggestInput';

interface TobaccoModalProps {
  initial?: Tobacco;
  stashMode: StashMode;
  onSave: (input: Omit<Tobacco, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }) => void;
  onClose: () => void;
}

const LEAF_TYPES: Array<{ value: LeafType; label: string }> = [
  { value: 'dark', label: 'Dark Leaf' },
  { value: 'blonde', label: 'Blonde Leaf' },
  { value: 'herbal', label: 'Herbal / Tea' },
  { value: 'other', label: 'Other' },
];

export function TobaccoModal({ initial, stashMode, onSave, onClose }: TobaccoModalProps) {
  const catalog = useCatalog(useShishaStore().data.tobaccos);
  const [brand, setBrand] = useState(initial?.brand ?? '');
  const [flavor, setFlavor] = useState(initial?.flavor ?? '');
  const [line, setLine] = useState(initial?.line ?? '');
  const [leafType, setLeafType] = useState<LeafType>(initial?.leafType ?? 'dark');
  const [rating, setRating] = useState(initial?.rating ?? 8);
  const [strength, setStrength] = useState(initial?.strength ?? 3);
  const [heatResistance, setHeatResistance] = useState(initial?.heatResistance ?? 3);
  const [tagsText, setTagsText] = useState((initial?.tags ?? []).join(', '));
  const [notes, setNotes] = useState(initial?.notes ?? '');
  const [inStash, setInStash] = useState(initial?.inStash ?? true);
  const [grams, setGrams] = useState(initial?.grams ?? (initial?.inStash === false ? 0 : 100));

  const [autoTags, setAutoTags] = useState('');
  const [tasteUnknown, setTasteUnknown] = useState(false);
  const pickFlavor = (picked: CatalogFlavor) => {
    setBrand(picked.brand);
    setFlavor(picked.flavor);
    setLine(picked.line ?? '');
    if (picked.leafType) setLeafType(picked.leafType);
    // Only replace tags that came from an earlier pick, never ones typed by hand
    if (!tagsText.trim() || tagsText === autoTags) {
      const tags = tagsFor(picked).join(', ');
      setTasteUnknown(!tags);
      setTagsText(tags);
      setAutoTags(tags);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!brand.trim() || !flavor.trim()) return;
    const tags = tagsText
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    const finalGrams = stashMode === 'grams' ? Math.max(0, grams) : inStash ? Math.max(grams, 50) : 0;
    const finalInStash = stashMode === 'grams' ? finalGrams > 0 : inStash;

    onSave({
      id: initial?.id,
      brand: brand.trim(),
      flavor: flavor.trim(),
      line: line.trim() || undefined,
      leafType,
      rating,
      strength,
      heatResistance,
      tags,
      notes: notes.trim(),
      inStash: finalInStash,
      grams: finalGrams,
      friendRatings: initial?.friendRatings,
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs">
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-zinc-800 bg-zinc-900 p-5 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-zinc-100">
            {initial ? 'Edit Tobacco' : 'Add Tobacco'}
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
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="tobacco-brand" className="mb-1 block text-xs font-medium text-zinc-400">
                Brand *
              </label>
              <SuggestInput
                id="tobacco-brand"
                ariaLabel="Brand"
                value={brand}
                onChange={setBrand}
                suggestions={searchBrands(catalog, brand)}
                onPick={setBrand}
                primary={(b) => b}
                placeholder="e.g. MustHave, Darkside"
                className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-rose-500 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="tobacco-flavor" className="mb-1 block text-xs font-medium text-zinc-400">
                Flavor *
              </label>
              <SuggestInput
                id="tobacco-flavor"
                ariaLabel="Flavor"
                value={flavor}
                onChange={setFlavor}
                suggestions={searchFlavors(catalog, brand, flavor)}
                onPick={pickFlavor}
                primary={(f) => f.flavor}
                secondary={(f) => [f.brand, f.line].filter(Boolean).join(' · ')}
                placeholder="e.g. Pinkman, Supernova"
                className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-rose-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-400">Line (optional)</label>
              <input
                value={line}
                onChange={(e) => setLine(e.target.value)}
                placeholder="Core, Noir, Water..."
                className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-rose-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-400">Leaf Type</label>
              <select
                value={leafType}
                onChange={(e) => setLeafType(e.target.value as LeafType)}
                className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-rose-500 focus:outline-none"
              >
                {LEAF_TYPES.map((lt) => (
                  <option key={lt.value} value={lt.value}>
                    {lt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between text-xs font-medium text-zinc-400">
              <span>Personal Rating</span>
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

          <div className="grid grid-cols-2 gap-3">
            <div>
              <div className="mb-1 flex justify-between text-xs text-zinc-400">
                <span>Strength</span>
                <span className="text-zinc-200">{strength}/5</span>
              </div>
              <input
                type="range"
                min={1}
                max={5}
                step={1}
                value={strength}
                onChange={(e) => setStrength(Number(e.target.value))}
                className="w-full accent-amber-500"
              />
            </div>
            <div>
              <div className="mb-1 flex justify-between text-xs text-zinc-400">
                <span>Heat Resistance</span>
                <span className="text-zinc-200">{heatResistance}/5</span>
              </div>
              <input
                type="range"
                min={1}
                max={5}
                step={1}
                value={heatResistance}
                onChange={(e) => setHeatResistance(Number(e.target.value))}
                className="w-full accent-amber-500"
              />
            </div>
          </div>

          <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-3">
            {stashMode === 'checkmark' ? (
              <label className="flex cursor-pointer items-center justify-between">
                <span className="text-sm font-medium text-zinc-200">Currently in my stash</span>
                <input
                  type="checkbox"
                  checked={inStash}
                  onChange={(e) => setInStash(e.target.checked)}
                  className="h-5 w-5 rounded accent-emerald-500"
                />
              </label>
            ) : (
              <div className="flex items-center justify-between gap-3">
                <label className="text-sm font-medium text-zinc-200">Stash Amount (grams)</label>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={0}
                    step={5}
                    value={grams}
                    onChange={(e) => setGrams(Math.max(0, Number(e.target.value)))}
                    className="w-24 rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-right text-sm text-zinc-100 focus:border-emerald-500 focus:outline-none"
                  />
                  <span className="text-xs text-zinc-400">g</span>
                </div>
              </div>
            )}
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-400">
              Flavor Tags (comma-separated)
            </label>
            <input
              value={tagsText}
              onChange={(e) => setTagsText(e.target.value)}
              placeholder="berry, citrus, icy, sweet, sour"
              className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-rose-500 focus:outline-none"
            />
            {tasteUnknown && !tagsText.trim() && (
              <p className="mt-1 text-xs text-zinc-400">
                We don&apos;t know what this one tastes like yet. Add your own tags.
              </p>
            )}
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-400">Subjective Notes</label>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Taste profile, packing tips, best pairings..."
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
              {initial ? 'Save Changes' : 'Add Tobacco'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
