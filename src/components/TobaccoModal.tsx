import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { findByBarcode, parseTypedBarcode, withBarcode } from '../lib/barcode';
import { shrinkPhoto } from '../lib/blobStore';
import { searchBrands, searchFlavors, tagsFor, type CatalogFlavor } from '../lib/catalog';
import { useCatalog } from '../lib/useCatalog';
import { useShishaStore } from '../store/useShishaStore';
import type { LeafType, StashMode, SubRatings, Tobacco } from '../types/shisha';
import { BarcodeCamera } from './BarcodeCamera';
import { Modal } from './Modal';
import { PackScanner, type ScanResult } from './PackScanner';
import { RatingSlider } from './Rating';
import { SuggestInput } from './SuggestInput';
import { TobaccoBarcodes } from './TobaccoBarcodes';
import { TobaccoScanFill } from './TobaccoScanFill';
import { TobaccoFlavorHints } from './TobaccoFlavorHints';
import { TobaccoPhotoField, type PhotoChange } from './TobaccoPhotoField';

interface TobaccoModalProps {
  initial?: Tobacco;
  /** Starting values for a new record. Ignored when editing. */
  prefill?: Partial<Tobacco>;
  /** Photo the pack was recognized from, saved with the new record */
  prefillPhoto?: Blob;
  stashMode: StashMode;
  /** Returns the id of the saved record, which the photo is stored under. */
  onSave: (
    input: Omit<Tobacco, 'id' | 'createdAt' | 'updatedAt'> & { id?: string },
  ) => string | void;
  onClose: () => void;
}

const LEAF_TYPES: Array<{ value: LeafType; label: string }> = [
  { value: 'dark', label: 'Dark Leaf' },
  { value: 'blonde', label: 'Blonde Leaf' },
  { value: 'herbal', label: 'Herbal / Tea' },
  { value: 'other', label: 'Other' },
];

const SUB_RATINGS: Array<{ key: keyof SubRatings; label: string }> = [
  { key: 'taste', label: 'Taste' },
  { key: 'smoke', label: 'Smoke' },
  { key: 'longevity', label: 'Longevity' },
  { key: 'aroma', label: 'Aroma' },
];

const BUY_AGAIN: Array<{ value: boolean | undefined; label: string }> = [
  { value: true, label: 'Yes' },
  { value: false, label: 'No' },
  { value: undefined, label: 'Not decided' },
];

/** What one pack weighs when nobody said otherwise, same as the shopping list */
const PACK_GRAMS = 50;

const INPUT =
  'w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-rose-500 focus:outline-none';
const LABEL = 'mb-1 block text-xs font-medium text-zinc-400';

/** Text of a number field as a number. Empty or not positive means not set. */
const positive = (text: string): number | undefined => {
  const value = Number(text);
  return text.trim() && Number.isFinite(value) && value > 0 ? value : undefined;
};

const today = () => {
  const d = new Date();
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()]
    .map((n) => String(n).padStart(2, '0'))
    .join('-');
};

function Section({
  title,
  open,
  onToggle,
  children,
}: {
  title: string;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  return (
    <div>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="inline-flex items-center gap-1 py-1 text-xs font-medium text-zinc-300 hover:text-zinc-100"
      >
        <ChevronDown className={`h-4 w-4 transition ${open ? '' : '-rotate-90'}`} />
        {title}
      </button>
      {open && <div className="mt-2 space-y-4">{children}</div>}
    </div>
  );
}

function LevelSlider({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
}) {
  return (
    <label className="block">
      <span className="mb-1 flex justify-between text-xs text-zinc-400">
        <span>{label}</span>
        <span className="text-zinc-200">{value > 0 ? `${value}/5` : 'Not set'}</span>
      </span>
      <input
        type="range"
        min={0}
        max={5}
        step={1}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-amber-500"
      />
    </label>
  );
}

export function TobaccoModal({
  initial,
  prefill,
  prefillPhoto,
  stashMode,
  onSave,
  onClose,
}: TobaccoModalProps) {
  const { data, setTobaccoPhoto } = useShishaStore();
  const catalog = useCatalog(data.tobaccos);
  const formId = useId();
  const start: Partial<Tobacco> = initial ?? prefill ?? {};
  // A wishlist record holds no rating or stash. Offer the last known rating and one pack
  // for when it stops being one.
  const wasWish = start.wishlist === true;

  const [brand, setBrand] = useState(start.brand ?? '');
  const [flavor, setFlavor] = useState(start.flavor ?? '');
  const [line, setLine] = useState(start.line ?? '');
  const [leafType, setLeafType] = useState<LeafType | ''>(start.leafType ?? '');
  const [wishlist, setWishlist] = useState(wasWish);
  const [rating, setRating] = useState(
    wasWish ? (start.ratingHistory?.at(-1)?.rating ?? 0) : (start.rating ?? (prefill ? 0 : 8)),
  );
  const [subRatings, setSubRatings] = useState<SubRatings>(start.subRatings ?? {});
  const [buyAgain, setBuyAgain] = useState(start.buyAgain);
  const [strength, setStrength] = useState(start.strength ?? 0);
  const [heatResistance, setHeatResistance] = useState(start.heatResistance ?? 0);
  const [tagsText, setTagsText] = useState((start.tags ?? []).join(', '));
  const [notes, setNotes] = useState(start.notes ?? '');
  const [inStash, setInStash] = useState(wasWish || (start.inStash ?? true));
  const [gramsText, setGramsText] = useState(() =>
    String(wasWish ? PACK_GRAMS : (start.grams ?? (start.inStash === false ? 0 : 100))),
  );
  const [openedAt, setOpenedAt] = useState(start.openedAt ?? '');
  const [priceText, setPriceText] = useState(start.packPrice?.toString() ?? '');
  const [packText, setPackText] = useState(start.packGrams?.toString() ?? '');
  const [barcodes, setBarcodes] = useState(start.barcodes ?? []);
  const [typedCode, setTypedCode] = useState('');
  const [codeError, setCodeError] = useState('');
  const [photo, setPhoto] = useState<PhotoChange>(undefined);

  const [detailRating, setDetailRating] = useState(
    Object.values(start.subRatings ?? {}).some((v) => v > 0),
  );
  const [moreOpen, setMoreOpen] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [packScan, setPackScan] = useState<{ photo: File } | 'barcode' | null>(null);
  const [scanNote, setScanNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  /** Set once saved, so trying again after a photo error doesn't add a second record */
  const savedId = useRef(initial?.id);

  const formState = JSON.stringify([
    brand, flavor, line, leafType, wishlist, rating, subRatings, buyAgain, strength, heatResistance,
    tagsText, notes, inStash, gramsText, openedAt, priceText, packText, barcodes, typedCode,
  ]);
  const untouched = useRef(formState);
  const [askDiscard, setAskDiscard] = useState(false);
  /** Escape and X are easy to hit by accident, so they don't throw away typed text. */
  const requestClose = () => {
    if (photo === undefined && formState === untouched.current) onClose();
    else setAskDiscard(true);
  };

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

  const keepPhoto = async (taken: Blob) => {
    try {
      setPhoto(await shrinkPhoto(taken));
    } catch {
      // The pack was still read, only the picture can't be kept
    }
  };
  useEffect(() => {
    if (!initial && prefillPhoto) void keepPhoto(prefillPhoto);
  }, [initial, prefillPhoto]);

  const fillFrom = ({ flavor: found, brand: foundBrand, barcode, photo: taken }: ScanResult) => {
    setPackScan(null);
    if (found) pickFlavor(found);
    else if (foundBrand) setBrand(foundBrand);
    if (barcode) setBarcodes((all) => withBarcode(all, barcode));
    if (taken) void keepPhoto(taken);
  };

  const attachBarcode = (code: string) => {
    setScanning(false);
    const other = findByBarcode(data.tobaccos, code);
    if (other && other.id !== initial?.id) {
      setScanNote(`This barcode already belongs to ${other.brand} ${other.flavor}.`);
      return;
    }
    setScanNote('');
    setBarcodes((all) => withBarcode(all, code));
  };

  /** Keeps the rating through a time on the wishlist, where the rating itself has to be 0. */
  const keptHistory = (): Pick<Tobacco, 'ratingHistory'> => {
    const history = initial?.ratingHistory;
    const before = initial?.rating ?? 0;
    if (initial && wishlist && before > 0 && !history) {
      return { ratingHistory: [{ rating: before, at: initial.createdAt }] };
    }
    const last = history?.at(-1);
    if (history && last && !wishlist && before <= 0 && rating > 0 && last.rating !== rating) {
      return { ratingHistory: [...history, { rating, at: new Date().toISOString() }] };
    }
    return {};
  };

  /** The barcodes including the one still in the text field, or null when that one is wrong. */
  const takeTypedCode = (): string[] | null => {
    if (!typedCode.trim()) return barcodes;
    const result = parseTypedBarcode(typedCode);
    if ('error' in result) {
      setCodeError(result.error);
      return null;
    }
    const codes = withBarcode(barcodes, result.code);
    setBarcodes(codes);
    setTypedCode('');
    return codes;
  };

  const stash = (): Pick<Tobacco, 'inStash' | 'grams'> => {
    if (wishlist) return { inStash: false, grams: 0 };
    const grams = Math.round(positive(gramsText) ?? 0);
    if (stashMode === 'grams') return { inStash: grams > 0, grams };
    return { inStash, grams: inStash ? grams || PACK_GRAMS : 0 };
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving || !brand.trim() || !flavor.trim()) return;
    const codes = takeTypedCode();
    if (!codes) {
      setMoreOpen(true);
      return;
    }
    const setSubs = Object.fromEntries(Object.entries(subRatings).filter(([, v]) => v > 0));

    const id =
      onSave({
        // Editing merges into the saved record, so fields missing here stay as they are
        ...(initial ? {} : prefill),
        id: savedId.current,
        brand: brand.trim(),
        flavor: flavor.trim(),
        line: line.trim() || undefined,
        leafType: leafType || undefined,
        wishlist: wishlist || undefined,
        rating: wishlist ? 0 : rating,
        ...keptHistory(),
        subRatings: Object.keys(setSubs).length > 0 ? setSubs : undefined,
        buyAgain,
        strength: strength || undefined,
        heatResistance: heatResistance || undefined,
        tags: tagsText
          .split(',')
          .map((s) => s.trim().toLowerCase())
          .filter(Boolean),
        notes: notes.trim(),
        ...stash(),
        openedAt: openedAt || undefined,
        packPrice: positive(priceText),
        packGrams: positive(packText),
        barcodes: codes.length > 0 ? codes : undefined,
      }) || savedId.current;
    savedId.current = id;

    if (photo !== undefined && id) {
      setSaving(true);
      try {
        await setTobaccoPhoto(id, photo);
      } catch {
        setSaving(false);
        setError(
          'The tobacco is saved, but its photo could not be stored on this device. Try again or close this window.',
        );
        return;
      }
    }
    onClose();
  };

  return (
    <>
      <Modal
        title={initial ? 'Edit Tobacco' : 'Add Tobacco'}
        onClose={requestClose}
        footer={
          askDiscard ? (
            <div role="alert" className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm text-zinc-200">Discard your changes?</span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setAskDiscard(false)}
                  className="rounded-lg border border-zinc-700 px-4 py-2 text-sm font-medium text-zinc-300 hover:bg-zinc-800"
                >
                  Keep editing
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-medium text-white hover:bg-rose-500"
                >
                  Discard
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {error && (
                <p role="alert" className="text-xs text-rose-400">
                  {error}
                </p>
              )}
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-lg border border-zinc-700 px-4 py-2 text-sm font-medium text-zinc-300 hover:bg-zinc-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  form={formId}
                  disabled={saving}
                  className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-medium text-white hover:bg-rose-500 disabled:opacity-60"
                >
                  {initial ? 'Save Changes' : 'Add Tobacco'}
                </button>
              </div>
            </div>
          )
        }
      >
        <form
          onInput={() => setAskDiscard(false)} id={formId} onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          {!initial && (
            <TobaccoScanFill
              named={brand.trim() !== '' && flavor.trim() !== ''}
              hasPhoto={Boolean(photo)}
              barcodes={barcodes}
              onBarcode={() =>
                brand.trim() && flavor.trim() ? setScanning(true) : setPackScan('barcode')
              }
              onPackPhoto={(taken) => setPackScan({ photo: taken })}
              onRemovePhoto={() => setPhoto(undefined)}
              onRemoveBarcode={(code) => setBarcodes((all) => all.filter((c) => c !== code))}
            />
          )}
          {scanNote && (
            <p role="alert" className="text-xs text-amber-300">
              {scanNote}
            </p>
          )}
          <div className="space-y-2">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="tobacco-brand" className={LABEL}>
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
                  className={INPUT}
                />
              </div>
              <div>
                <label htmlFor="tobacco-flavor" className={LABEL}>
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
                  className={INPUT}
                />
              </div>
            </div>
            <TobaccoFlavorHints
              brand={brand.trim()}
              flavor={flavor.trim()}
              line={line.trim()}
              tags={tagsText.trim()}
              ownId={savedId.current}
              tobaccos={data.tobaccos}
            />
          </div>

          <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-zinc-950/70 p-3">
            <span>
              <span className="block text-sm font-medium text-zinc-200">I want to try this</span>
              <span className="block text-xs text-zinc-400">
                Goes on your want to try list, without a rating.
              </span>
            </span>
            <input
              type="checkbox"
              checked={wishlist}
              onChange={(e) => setWishlist(e.target.checked)}
              className="h-5 w-5 shrink-0 rounded accent-rose-500"
            />
          </label>

          {!wishlist && (
            <>
              <div className="space-y-2">
                <RatingSlider label="Personal Rating" value={rating} onChange={setRating} />
                <Section
                  title="Rate in detail"
                  open={detailRating}
                  onToggle={() => setDetailRating((v) => !v)}
                >
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {SUB_RATINGS.map(({ key, label }) => (
                      <RatingSlider
                        key={key}
                        label={label}
                        value={subRatings[key] ?? 0}
                        onChange={(v) => setSubRatings((prev) => ({ ...prev, [key]: v }))}
                      />
                    ))}
                  </div>
                </Section>
              </div>

              <div role="group" aria-label="Would buy again">
                <span className={LABEL}>Would buy again</span>
                <div className="grid grid-cols-3 rounded-xl border border-zinc-800 bg-zinc-950 p-0.5 text-xs">
                  {BUY_AGAIN.map(({ value, label }) => (
                    <button
                      key={label}
                      type="button"
                      aria-pressed={buyAgain === value}
                      onClick={() => setBuyAgain(value)}
                      className={`rounded-lg px-2 py-2 font-medium transition ${
                        buyAgain === value
                          ? 'bg-zinc-800 text-zinc-100'
                          : 'text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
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
                  <label className="flex items-center justify-between gap-3">
                    <span className="text-sm font-medium text-zinc-200">Stash Amount (grams)</span>
                    <span className="flex items-center gap-2">
                      <input
                        type="number"
                        min={0}
                        step="any"
                        value={gramsText}
                        onChange={(e) => setGramsText(e.target.value)}
                        className="w-24 rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-right text-sm text-zinc-100 focus:border-emerald-500 focus:outline-none"
                      />
                      <span className="text-xs text-zinc-400">g</span>
                    </span>
                  </label>
                )}
              </div>
            </>
          )}

          <div>
            <label htmlFor="tobacco-tags" className={LABEL}>
              Flavor Tags (comma-separated)
            </label>
            <input
              id="tobacco-tags"
              value={tagsText}
              onChange={(e) => setTagsText(e.target.value)}
              placeholder="berry, citrus, icy, sweet, sour"
              className={INPUT}
            />
            {tasteUnknown && !tagsText.trim() && (
              <p className="mt-1 text-xs text-zinc-400">
                We don&apos;t know what this one tastes like yet. Add your own tags.
              </p>
            )}
          </div>

          <div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="tobacco-price" className={LABEL}>
                  Pack price ({data.settings.currency})
                </label>
                <input
                  id="tobacco-price"
                  type="number"
                  inputMode="decimal"
                  min={0}
                  step="any"
                  value={priceText}
                  onChange={(e) => setPriceText(e.target.value)}
                  className={INPUT}
                />
              </div>
              <div>
                <label htmlFor="tobacco-pack" className={LABEL}>
                  Pack size (grams)
                </label>
                <input
                  id="tobacco-pack"
                  type="number"
                  inputMode="decimal"
                  min={0}
                  step="any"
                  value={packText}
                  onChange={(e) => setPackText(e.target.value)}
                  className={INPUT}
                />
              </div>
            </div>
            {Number(priceText) > 0 && !(Number(packText) > 0) && (
              <p className="mt-1 text-xs text-zinc-400">
                Add the pack size too, so your stats know what a gram costs.
              </p>
            )}
          </div>

          <div>
            <label htmlFor="tobacco-notes" className={LABEL}>
              Notes
            </label>
            <textarea
              id="tobacco-notes"
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Taste profile, packing tips, best pairings..."
              className={INPUT}
            />
          </div>

          <TobaccoPhotoField tobaccoId={initial?.id} change={photo} onChange={setPhoto} />

          <Section title="More details" open={moreOpen} onToggle={() => setMoreOpen((v) => !v)}>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="tobacco-line" className={LABEL}>
                  Line
                </label>
                <input
                  id="tobacco-line"
                  value={line}
                  onChange={(e) => setLine(e.target.value)}
                  placeholder="Core, Noir, Water..."
                  className={INPUT}
                />
              </div>
              <div>
                <label htmlFor="tobacco-leaf" className={LABEL}>
                  Leaf Type
                </label>
                <select
                  id="tobacco-leaf"
                  value={leafType}
                  onChange={(e) => setLeafType(e.target.value as LeafType | '')}
                  className={INPUT}
                >
                  <option value="">Not set</option>
                  {LEAF_TYPES.map((lt) => (
                    <option key={lt.value} value={lt.value}>
                      {lt.label}
                    </option>
                  ))}
                </select>
              </div>
              <LevelSlider label="Strength" value={strength} onChange={setStrength} />
              <LevelSlider
                label="Heat Resistance"
                value={heatResistance}
                onChange={setHeatResistance}
              />
              {!wishlist && (
                <div className="col-span-2">
                  <label htmlFor="tobacco-opened" className={LABEL}>
                    Opened on
                  </label>
                  <input
                    id="tobacco-opened"
                    type="date"
                    max={today()}
                    value={openedAt}
                    onChange={(e) => setOpenedAt(e.target.value)}
                    className={`${INPUT} [color-scheme:dark]`}
                  />
                </div>
              )}
            </div>
            <TobaccoBarcodes
              codes={barcodes}
              onChange={setBarcodes}
              typed={typedCode}
              onTyped={(text) => {
                setTypedCode(text);
                setCodeError('');
              }}
              error={codeError}
              onAdd={takeTypedCode}
              onScan={() => setScanning(true)}
            />
          </Section>
        </form>
      </Modal>

      {scanning && (
        <BarcodeCamera
          onCode={attachBarcode}
          onClose={() => setScanning(false)}
        />
      )}
      {packScan && (
        <PackScanner start={packScan} onFill={fillFrom} onClose={() => setPackScan(null)} />
      )}
    </>
  );
}
