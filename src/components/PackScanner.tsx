import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Barcode, Camera, ChevronRight, Plus, Search } from 'lucide-react';
import { flavorKey } from '../lib/aliases';
import { findByBarcode, withBarcode } from '../lib/barcode';
import { searchBrands, searchFlavors, searchKey, tagsFor, type Catalog, type CatalogFlavor } from '../lib/catalog';
import { matchPackText } from '../lib/packText';
import type { ReadProgress } from '../lib/packPhoto';
import { useCatalog } from '../lib/useCatalog';
import { useShishaStore } from '../store/useShishaStore';
import type { Tobacco } from '../types/shisha';
import { BarcodeCamera } from './BarcodeCamera';
import { Modal } from './Modal';
import { PhotoButtons } from './PhotoButtons';
import { StateBadge, useFlavorActions } from './SimilarFlavors';
import { SuggestInput } from './SuggestInput';
import { TobaccoDetail } from './TobaccoDetail';
import { TobaccoModal } from './TobaccoModal';

type Step =
  | { name: 'start'; error?: string }
  | { name: 'camera' }
  | { name: 'unknown'; code: string }
  | { name: 'reading'; progress: ReadProgress }
  | { name: 'matches'; text: string; matches: CatalogFlavor[] }
  | { name: 'detail'; id: string; photo?: Blob }
  | { name: 'create'; prefill: Partial<Tobacco>; photo?: Blob };

/** What a scan found out, for a form that is already open */
export interface ScanResult {
  flavor?: CatalogFlavor;
  brand?: string;
  barcode?: string;
  photo?: Blob;
}

/** The brand on its own, for when the flavor could not be read. */
function matchBrand(text: string, { brands }: Catalog): string | undefined {
  const flavors = brands.map((brand) => ({ brand, flavor: brand, tags: [], otherNames: [] }));
  return matchPackText(text, { brands, flavors }, 1)[0]?.brand;
}

const secondaryButton =
  'inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-zinc-700 px-4 py-2.5 text-sm font-medium text-zinc-200 hover:bg-zinc-800';

function BigChoice({
  icon,
  title,
  text,
  onClick,
}: {
  icon: ReactNode;
  title: string;
  text: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center gap-4 rounded-2xl border border-zinc-800 bg-zinc-950/70 p-4 text-left hover:border-zinc-600"
    >
      <span className="text-rose-400">{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold text-zinc-100">{title}</span>
        <span className="mt-0.5 block text-xs text-zinc-400">{text}</span>
      </span>
      <ChevronRight className="h-4 w-4 shrink-0 text-zinc-500" />
    </button>
  );
}

function UnknownBarcode({
  code,
  onLink,
  onCreate,
  filling,
  onClose,
}: {
  code: string;
  onLink: (tobacco: Tobacco) => void;
  onCreate: () => void;
  /** A form for a new tobacco is waiting for it */
  filling: boolean;
  onClose: () => void;
}) {
  const { tobaccos } = useShishaStore().data;
  const [search, setSearch] = useState('');
  const words = searchKey(search).split(' ');
  const own = tobaccos
    .filter((t) => !t.deleted)
    .filter((t) => {
      const text = searchKey(`${t.brand} ${t.line ?? ''} ${t.flavor}`);
      return words.every((w) => text.includes(w));
    })
    .sort((a, b) => `${a.brand} ${a.flavor}`.localeCompare(`${b.brand} ${b.flavor}`));

  return (
    <Modal title="New barcode" subtitle={code} onClose={onClose}>
      <p className="text-sm text-zinc-300">
        There is no public list of tobacco barcodes, so the app cannot know what this is. Tell it
        once and it will recognize this pack next time.
      </p>
      <button
        type="button"
        onClick={onCreate}
        className="mt-4 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-rose-500"
      >
        <Plus className="h-4 w-4" /> {filling ? 'Use it for the new tobacco' : 'Add a new tobacco'}
      </button>
      {tobaccos.some((t) => !t.deleted) && (
        <section className="mt-5 border-t border-zinc-800 pt-4">
          <h3 className="mb-2 text-sm font-medium text-zinc-200">Or pick one from your diary</h3>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              aria-label="Search your diary"
              placeholder="Search your diary..."
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950 py-2 pl-9 pr-3 text-sm text-zinc-100 focus:border-rose-500 focus:outline-none"
            />
          </div>
          {own.length === 0 && (
            <p className="py-6 text-center text-sm text-zinc-400">Nothing matches your search.</p>
          )}
          <ul className="mt-2 divide-y divide-zinc-800">
            {own.map((t) => (
              <li key={t.id}>
                <button
                  type="button"
                  onClick={() => onLink(t)}
                  className="flex w-full items-center justify-between gap-3 rounded-lg px-2 py-2.5 text-left text-sm text-zinc-100 hover:bg-zinc-800/60"
                >
                  <span className="min-w-0">
                    <span className="text-zinc-400">{t.brand}</span> {t.flavor}
                  </span>
                  {t.wishlist && <StateBadge state="wishlist" />}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </Modal>
  );
}

/** For when the photo was misread: the right brand is often known, so a few letters are enough. */
function FlavorSearch({
  catalog,
  brand: guess,
  onChoose,
}: {
  catalog: Catalog;
  brand: string;
  onChoose: (flavor: CatalogFlavor) => void;
}) {
  const [brand, setBrand] = useState(guess);
  const [text, setText] = useState('');
  const field =
    'w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-rose-500 focus:outline-none';
  return (
    <section className="mt-4 border-t border-zinc-800 pt-4">
      <h3 className="mb-2 text-sm font-medium text-zinc-200">Not it? Find it by name</h3>
      <div className="grid grid-cols-2 gap-2">
        <SuggestInput
          ariaLabel="Brand"
          value={brand}
          onChange={setBrand}
          suggestions={searchBrands(catalog, brand)}
          onPick={setBrand}
          primary={(b) => b}
          placeholder="Brand"
          className={field}
        />
        <SuggestInput
          ariaLabel="Flavor"
          value={text}
          onChange={setText}
          suggestions={searchFlavors(catalog, brand, text)}
          onPick={onChoose}
          primary={(f) => f.flavor}
          secondary={(f) => [f.brand, f.line].filter(Boolean).join(' · ')}
          placeholder="First letters"
          className={field}
        />
      </div>
    </section>
  );
}

export function PackScanner({
  start,
  onFill,
  onClose,
}: {
  /** Skips the first screen */
  start?: { photo: File } | 'barcode';
  /** Hands the result to an open form instead of opening a new one */
  onFill?: (result: ScanResult) => void;
  onClose: () => void;
}) {
  const { data, patchTobacco, upsertTobacco } = useShishaStore();
  const { tobaccos } = data;
  const catalog = useCatalog(tobaccos);
  const catalogRef = useRef(catalog);
  catalogRef.current = catalog;
  const { stateOf } = useFlavorActions();
  const [step, setStep] = useState<Step>(
    start === 'barcode'
      ? { name: 'camera' }
      : start
        ? { name: 'reading', progress: { stage: 'loading', done: 0 } }
        : { name: 'start' },
  );
  const lastPhoto = useRef<Blob | undefined>(undefined);
  const reading = useRef<AbortController | null>(null);

  useEffect(() => {
    if (start && start !== 'barcode') void readPhoto(start.photo);
    return () => reading.current?.abort();
    // Only the photo it was opened with
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const create = (prefill: Partial<Tobacco>, result: ScanResult) => {
    if (onFill) onFill(result);
    else setStep({ name: 'create', prefill, photo: result.photo });
  };
  const back = () => (start ? onClose() : setStep({ name: 'start' }));

  const onCode = (code: string) => {
    const known = findByBarcode(tobaccos, code);
    setStep(known ? { name: 'detail', id: known.id } : { name: 'unknown', code });
  };

  const readPhoto = async (photo: File) => {
    const controller = new AbortController();
    reading.current?.abort();
    reading.current = controller;
    lastPhoto.current = photo;
    const show = (next: Step) => {
      if (!controller.signal.aborted) setStep(next);
    };
    show({ name: 'reading', progress: { stage: 'loading', done: 0 } });
    try {
      const { readPackPhoto } = await import('../lib/packPhoto');
      const text = await readPackPhoto(photo, {
        signal: controller.signal,
        onProgress: (progress) => show({ name: 'reading', progress }),
        isEnough: (found) => matchPackText(found, catalogRef.current).length > 0,
      });
      show({ name: 'matches', text, matches: matchPackText(text, catalogRef.current) });
    } catch (err) {
      const isPhoto = err instanceof Error && err.name === 'PhotoError';
      show({
        name: 'start',
        error: isPhoto
          ? err.message
          : 'The text reader could not be loaded. The first use needs an internet connection.',
      });
    }
  };

  const choose = (flavor: CatalogFlavor) => {
    const key = flavorKey(flavor.brand, flavor.flavor);
    const own = tobaccos.find((t) => !t.deleted && flavorKey(t.brand, t.flavor) === key);
    if (own) {
      setStep({ name: 'detail', id: own.id, photo: lastPhoto.current });
      return;
    }
    const { brand, flavor: name, line, leafType } = flavor;
    create(
      { brand, flavor: name, line, leafType, tags: tagsFor(flavor) },
      { flavor, photo: lastPhoto.current },
    );
  };

  if (step.name === 'camera') {
    return <BarcodeCamera onCode={onCode} onClose={back} />;
  }
  if (step.name === 'detail') return (
    <TobaccoDetail tobaccoId={step.id} scannedPhoto={step.photo} onClose={onClose} />
  );
  if (step.name === 'create') {
    return (
      <TobaccoModal
        prefill={step.prefill}
        prefillPhoto={step.photo}
        stashMode={data.settings.stashMode}
        onSave={upsertTobacco}
        onClose={onClose}
      />
    );
  }
  if (step.name === 'unknown') {
    return (
      <UnknownBarcode
        code={step.code}
        onLink={(t) => {
          patchTobacco(t.id, { barcodes: withBarcode(t.barcodes, step.code) });
          setStep({ name: 'detail', id: t.id });
        }}
        onCreate={() => create({ barcodes: [step.code] }, { barcode: step.code })}
        filling={onFill !== undefined}
        onClose={onClose}
      />
    );
  }

  if (step.name === 'reading') {
    const { stage, done } = step.progress;
    const percent = Math.round(done * 100);
    return (
      <Modal title="Reading the photo" size="sm" onClose={onClose}>
        <p role="status" className="text-sm text-zinc-200">
          {stage === 'loading' ? 'Getting the text reader ready...' : 'Looking for words...'}
        </p>
        <div
          role="progressbar"
          aria-label="Reading the photo"
          aria-valuenow={stage === 'loading' ? undefined : percent}
          className="mt-3 h-2 overflow-hidden rounded-full bg-zinc-800"
        >
          <div
            className={`h-full rounded-full bg-rose-500 transition-all ${stage === 'loading' ? 'animate-pulse' : ''}`}
            style={{ width: stage === 'loading' ? '15%' : `${Math.max(15, percent)}%` }}
          />
        </div>
        <p className="mt-3 text-xs text-zinc-400">
          The first use downloads about 20 MB. Your photo stays on this device.
        </p>
      </Modal>
    );
  }

  if (step.name === 'matches') {
    const { text, matches } = step;
    const brand = matches.length === 0 ? matchBrand(text, catalog) : undefined;
    return (
      <Modal
        title={matches.length > 0 ? 'Is it one of these?' : 'No match found'}
        onClose={onClose}
      >
        {matches.length > 0 ? (
          <ul className="divide-y divide-zinc-800">
            {matches.map((m) => (
              <li key={`${m.brand}::${m.line ?? ''}::${m.flavor}`}>
                <button
                  type="button"
                  onClick={() => choose(m)}
                  className="flex w-full items-center gap-3 rounded-lg px-2 py-3 text-left hover:bg-zinc-800/60"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium text-zinc-100">
                      <span className="text-zinc-400">{m.brand}</span> {m.flavor}
                    </span>
                    {m.line && <span className="block text-xs text-zinc-400">{m.line}</span>}
                  </span>
                  <StateBadge state={stateOf(m)} />
                  <ChevronRight className="h-4 w-4 shrink-0 text-zinc-500" />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-zinc-300">
            {brand
              ? `This looks like ${brand}, but the flavor could not be read. Try a closer, sharper photo, or add it by hand.`
              : text
                ? 'The words on the photo do not fit anything on the list. Try a closer, sharper photo, or add it by hand.'
                : 'No words could be read. Try a closer, sharper photo with less glare, or add it by hand.'}
          </p>
        )}
        {text && (
          <details open={matches.length === 0} className="mt-4 text-xs text-zinc-400">
            <summary className="cursor-pointer py-1">Text that was read</summary>
            <p className="mt-1 max-h-32 overflow-y-auto whitespace-pre-line break-words rounded-lg bg-zinc-950 p-3 text-zinc-300">
              {text.replace(/\n\s*\n/g, '\n')}
            </p>
          </details>
        )}
        <FlavorSearch key={text} catalog={catalog} brand={brand ?? matches[0]?.brand ?? ''} onChoose={choose} />
        <div className="mt-4 flex flex-wrap gap-2">
          <PhotoButtons
            onPhoto={(photo) => void readPhoto(photo)}
            className="inline-flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-zinc-700 px-3 py-2.5 text-sm font-medium text-zinc-200 hover:bg-zinc-800"
          />
          <button
            type="button"
            onClick={() => create(brand ? { brand } : {}, { brand, photo: lastPhoto.current })}
            className={secondaryButton}
          >
            <Plus className="h-4 w-4" /> Add by hand
          </button>
        </div>
      </Modal>
    );
  }

  return (
    <Modal title="Scan a pack" size="sm" onClose={onClose}>
      <div className="space-y-3">
        <BigChoice
          icon={<Barcode className="h-7 w-7" />}
          title="Scan barcode"
          text="Opens packs you have scanned before."
          onClick={() => setStep({ name: 'camera' })}
        />
        <div className="rounded-2xl border border-zinc-800 bg-zinc-950/70 p-4">
          <div className="flex items-center gap-4">
            <Camera className="h-7 w-7 shrink-0 text-rose-400" />
            <div>
              <h3 className="text-sm font-semibold text-zinc-100">Read a photo of the pack</h3>
              <p className="mt-0.5 text-xs text-zinc-400">
                Finds the brand and flavor from the words on it. Get close to the name.
              </p>
            </div>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <PhotoButtons
              onPhoto={(photo) => void readPhoto(photo)}
              className="inline-flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-zinc-700 px-3 py-2.5 text-sm font-medium text-zinc-200 hover:bg-zinc-800"
            />
          </div>
        </div>
      </div>
      {step.error && (
        <p role="alert" className="mt-3 text-sm text-amber-300">
          {step.error}
        </p>
      )}
      <p className="mt-4 text-xs text-zinc-400">
        Photos are read on this device and never sent anywhere. The first photo downloads about
        20 MB for the text reader.
      </p>
    </Modal>
  );
}
