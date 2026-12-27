import { memo, useCallback, useMemo, useState } from 'react';
import { ArrowLeft, Bookmark, ChevronRight, Plus, Search } from 'lucide-react';
import { flavorKey } from '../lib/aliases';
import { searchKey, tagsFor, type CatalogFlavor } from '../lib/catalog';
import { brandProgress, onlyLeaf, withOwnDetails, type OwnState } from '../lib/tasteSearch';
import { useCatalog } from '../lib/useCatalog';
import { useShishaStore } from '../store/useShishaStore';
import type { LeafPreference } from '../types/shisha';
import { LeafFilter } from './LeafFilter';
import { Modal } from './Modal';
import { StateBadge, useFlavorActions, useListState } from './SimilarFlavors';

interface Row {
  id: string;
  key: string;
  flavor: CatalogFlavor;
  tags: string[];
  search: string;
}

function SearchBox({
  value,
  onChange,
  label,
}: {
  value: string;
  onChange: (value: string) => void;
  label: string;
}) {
  return (
    <div className="relative">
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-label={label}
        placeholder={`${label}...`}
        className="w-full rounded-xl border border-zinc-800 bg-zinc-950 py-2 pl-9 pr-3 text-sm text-zinc-100 focus:border-rose-500 focus:outline-none"
      />
    </div>
  );
}

function Progress({ tried, total }: { tried: number; total: number }) {
  return (
    <span aria-hidden className="block h-1.5 overflow-hidden rounded-full bg-zinc-800">
      <span
        className="block h-full rounded-full bg-emerald-500"
        style={{ width: `${total > 0 ? (tried / total) * 100 : 0}%` }}
      />
    </span>
  );
}

const FlavorRow = memo(function FlavorRow({
  row,
  state,
  selected,
  onToggle,
}: {
  row: Row;
  state: OwnState;
  selected: boolean;
  onToggle: (row: Row) => void;
}) {
  const { flavor, tags } = row;
  const tried = state === 'tried';
  const details = [
    flavor.otherNames.length > 0 && `also sold as ${flavor.otherNames.join(', ')}`,
    tags.join(', '),
  ].filter(Boolean);
  return (
    <li>
      <label
        className={`flex items-center gap-3 rounded-lg px-2 py-2 ${tried ? '' : 'cursor-pointer hover:bg-zinc-800/60'}`}
      >
        <input
          type="checkbox"
          checked={selected}
          disabled={tried}
          onChange={() => onToggle(row)}
          className="h-5 w-5 shrink-0 accent-rose-500 disabled:opacity-30"
        />
        <span className="min-w-0 flex-1">
          <span className="block text-sm text-zinc-100">{flavor.flavor}</span>
          {details.length > 0 && (
            <span className="block text-xs text-zinc-400">{details.join(' · ')}</span>
          )}
        </span>
        <StateBadge state={state} />
      </label>
    </li>
  );
});

export function BrandBrowser({
  initialBrand,
  onClose,
}: {
  initialBrand?: string;
  onClose: () => void;
}) {
  const { tobaccos, settings } = useShishaStore().data;
  const full = useCatalog(tobaccos);
  // Opened for one brand it shows everything, otherwise what the user usually smokes
  const [leaf, setLeaf] = useState<LeafPreference>(initialBrand ? 'all' : settings.leafPreference);
  const catalog = useMemo(
    () => onlyLeaf(withOwnDetails(full, tobaccos), leaf),
    [full, tobaccos, leaf],
  );
  const listState = useListState();
  const { stateOf, add } = useFlavorActions();
  const [brand, setBrand] = useState<string | null>(initialBrand ?? null);
  const [brandSearch, setBrandSearch] = useState('');
  const [flavorSearch, setFlavorSearch] = useState('');
  const [selected, setSelected] = useState<ReadonlyMap<string, CatalogFlavor>>(new Map());

  const progress = useMemo(() => brandProgress(catalog, tobaccos), [catalog, tobaccos]);
  const brandKey = brand === null ? null : searchKey(brand);
  const current = progress.find((p) => searchKey(p.brand) === brandKey);

  const rows = useMemo<Row[]>(
    () =>
      brandKey === null
        ? []
        : catalog.flavors
            .filter((f) => searchKey(f.brand) === brandKey)
            .map((flavor) => {
              const tags = tagsFor(flavor);
              return {
                id: `${flavor.line ?? ''}::${flavor.flavor}`,
                key: flavorKey(flavor.brand, flavor.flavor),
                flavor,
                tags,
                search: searchKey([flavor.flavor, ...flavor.otherNames, ...tags].join(' ')),
              };
            })
            .sort((a, b) => a.flavor.flavor.localeCompare(b.flavor.flavor)),
    [catalog, brandKey],
  );

  const lines = useMemo(() => {
    const words = searchKey(flavorSearch).split(' ');
    const groups = new Map<string, Row[]>();
    for (const row of rows) {
      if (!words.every((w) => row.search.includes(w))) continue;
      const line = row.flavor.line ?? '';
      const group = groups.get(line);
      if (group) group.push(row);
      else groups.set(line, [row]);
    }
    return [...groups];
  }, [rows, flavorSearch]);

  const toggle = useCallback((row: Row) => {
    setSelected((prev) => {
      const next = new Map(prev);
      if (!next.delete(row.key)) next.set(row.key, row.flavor);
      return next;
    });
  }, []);

  const open = (next: string | null) => {
    setBrand(next);
    setFlavorSearch('');
    setSelected(new Map());
  };

  const addSelected = (to: 'diary' | 'wishlist') => {
    add([...selected.values()], to);
    setSelected(new Map());
  };

  const loadNote = listState !== 'ready' && (
    <p className="mt-3 text-xs text-zinc-400">
      {listState === 'loading'
        ? 'Loading the built-in list...'
        : 'The built-in list could not be loaded, so only your own entries are shown.'}
    </p>
  );

  if (brand === null) {
    const query = searchKey(brandSearch);
    const found = progress.filter((p) => searchKey(p.brand).includes(query));
    return (
      <Modal title="Brands" subtitle="See what you have tried and what is left." onClose={onClose}>
        <SearchBox value={brandSearch} onChange={setBrandSearch} label="Search brands" />
        <div className="mt-3">
          <LeafFilter value={leaf} onChange={setLeaf} />
        </div>
        {loadNote}
        {found.length === 0 ? (
          <p className="py-8 text-center text-sm text-zinc-400">No brand matches your search.</p>
        ) : (
          <ul className="mt-2 divide-y divide-zinc-800">
            {found.map((p) => (
              <li key={p.brand}>
                <button
                  type="button"
                  onClick={() => open(p.brand)}
                  className="flex w-full items-center gap-3 rounded-lg px-2 py-3 text-left hover:bg-zinc-800/60"
                >
                  <span className="min-w-0 flex-1">
                    <span className="mb-1.5 flex flex-wrap items-baseline justify-between gap-x-3">
                      <span className="text-sm font-medium text-zinc-100">{p.brand}</span>
                      <span className="text-xs text-zinc-400">
                        {p.tried} of {p.total} tried
                      </span>
                    </span>
                    <Progress tried={p.tried} total={p.total} />
                  </span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-zinc-500" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </Modal>
    );
  }

  return (
    <Modal
      title={current?.brand ?? brand}
      subtitle={current && `${current.tried} of ${current.total} tried`}
      onClose={onClose}
      footer={
        selected.size > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span role="status" className="text-sm text-zinc-300">
              {selected.size} selected
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => addSelected('wishlist')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 px-3 py-2 text-sm font-medium text-zinc-200 hover:bg-zinc-800"
              >
                <Bookmark className="h-4 w-4" /> Want to try
              </button>
              <button
                type="button"
                onClick={() => addSelected('diary')}
                className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-2 text-sm font-medium text-white hover:bg-rose-500"
              >
                <Plus className="h-4 w-4" /> Add to diary
              </button>
            </div>
          </div>
        )
      }
    >
      <button
        type="button"
        onClick={() => open(null)}
        className="mb-3 inline-flex items-center gap-1.5 rounded-lg py-1 pr-2 text-xs font-medium text-zinc-400 hover:text-zinc-100"
      >
        <ArrowLeft className="h-4 w-4" /> All brands
      </button>
      {current && <Progress tried={current.tried} total={current.total} />}
      <div className="mt-3">
        <SearchBox value={flavorSearch} onChange={setFlavorSearch} label="Search flavors or tastes" />
      </div>
      <div className="mt-3">
        <LeafFilter
          value={leaf}
          onChange={(next) => {
            setLeaf(next);
            setSelected(new Map()); // nothing hidden may stay selected
          }}
        />
      </div>
      {loadNote}
      {lines.length === 0 && listState !== 'loading' && (
        <p className="py-8 text-center text-sm text-zinc-400">
          {rows.length === 0
            ? leaf === 'all'
              ? 'We have no flavors listed for this brand.'
              : `We know of no ${leaf} tobacco from this brand.`
            : 'No flavor matches your search.'}
        </p>
      )}
      {lines.map(([line, group]) => (
        <section key={line} className="mt-4">
          {(line || lines.length > 1) && (
            <h3 className="mb-1 px-2 text-xs font-semibold uppercase tracking-wide text-rose-400">
              {line || 'Other flavors'}
            </h3>
          )}
          <ul>
            {group.map((row) => (
              <FlavorRow
                key={row.id}
                row={row}
                state={stateOf(row.flavor)}
                selected={selected.has(row.key)}
                onToggle={toggle}
              />
            ))}
          </ul>
        </section>
      ))}
    </Modal>
  );
}
