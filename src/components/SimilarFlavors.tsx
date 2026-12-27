import { useCallback, useEffect, useMemo, useState } from 'react';
import { Bookmark, Check } from 'lucide-react';
import { flavorKey } from '../lib/aliases';
import { loadCatalogLines, tagsFor, type CatalogFlavor } from '../lib/catalog';
import { ownStates, similarFlavors, type OwnState } from '../lib/tasteSearch';
import { useCatalog } from '../lib/useCatalog';
import { useShishaStore, type NewTobacco } from '../store/useShishaStore';
import type { Tobacco } from '../types/shisha';

const NEW_PACK_GRAMS = 50;

/** What the user has from the built-in list, and adding more of it without duplicates. */
export function useFlavorActions() {
  const { data, addTobaccos, patchTobacco } = useShishaStore();
  const { tobaccos } = data;
  const states = useMemo(() => ownStates(tobaccos), [tobaccos]);

  const stateOf = useCallback(
    (f: Pick<CatalogFlavor, 'brand' | 'flavor'>): OwnState =>
      states.get(flavorKey(f.brand, f.flavor)) ?? 'none',
    [states],
  );

  const add = (flavors: CatalogFlavor[], to: 'diary' | 'wishlist') => {
    const created: NewTobacco[] = [];
    const handled = new Set<string>();
    for (const f of flavors) {
      const key = flavorKey(f.brand, f.flavor);
      const state = stateOf(f);
      if (handled.has(key) || state === 'tried') continue;
      handled.add(key);
      if (state === 'wishlist') {
        const own = tobaccos.find((t) => !t.deleted && flavorKey(t.brand, t.flavor) === key);
        if (own && to === 'diary') {
          patchTobacco(own.id, { wishlist: false, inStash: true, grams: NEW_PACK_GRAMS });
        }
        continue;
      }
      created.push({
        brand: f.brand,
        flavor: f.flavor,
        line: f.line,
        leafType: f.leafType,
        rating: 0,
        tags: tagsFor(f),
        notes: '',
        inStash: to === 'diary',
        grams: to === 'diary' ? NEW_PACK_GRAMS : 0,
        ...(to === 'wishlist' && { wishlist: true }),
      });
    }
    if (created.length > 0) addTobaccos(created);
  };

  return { stateOf, add };
}

/** Whether the built-in list is there, so an empty screen can say why it is empty. */
export function useListState(): 'loading' | 'ready' | 'failed' {
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  useEffect(() => {
    let active = true;
    loadCatalogLines().then(
      () => active && setState('ready'),
      () => active && setState('failed'),
    );
    return () => {
      active = false;
    };
  }, []);
  return state;
}

export function StateBadge({ state }: { state: OwnState }) {
  if (state === 'none') return null;
  const tried = state === 'tried';
  const Icon = tried ? Check : Bookmark;
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium ${
        tried ? 'bg-emerald-500/15 text-emerald-300' : 'bg-amber-500/15 text-amber-300'
      }`}
    >
      <Icon className="h-3.5 w-3.5" /> {tried ? 'Tried' : 'Want to try'}
    </span>
  );
}

export function WantButton({ flavor, onClick }: { flavor: CatalogFlavor; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`Want to try ${flavor.brand} ${flavor.flavor}`}
      className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-zinc-700 px-2.5 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
    >
      <Bookmark className="h-3.5 w-3.5" /> Want to try
    </button>
  );
}

export function SimilarFlavors({ tobacco }: { tobacco: Tobacco }) {
  const catalog = useCatalog(useShishaStore().data.tobaccos);
  const { stateOf, add } = useFlavorActions();
  const similar = useMemo(() => similarFlavors(tobacco, catalog), [tobacco, catalog]);
  if (similar.length === 0) return null;

  return (
    <section aria-label="Similar flavors">
      <h3 className="mb-1 text-xs font-medium text-zinc-400">Similar flavors</h3>
      <ul className="divide-y divide-zinc-800">
        {similar.map(({ flavor, tags }) => {
          const state = stateOf(flavor);
          return (
            <li
              key={flavorKey(flavor.brand, flavor.flavor)}
              className="flex items-center justify-between gap-3 py-2"
            >
              <div className="min-w-0">
                <div className="text-sm text-zinc-100">
                  <span className="text-zinc-400">{flavor.brand}</span> {flavor.flavor}
                </div>
                <div className="text-xs text-zinc-400">{tags.join(', ')}</div>
              </div>
              {state === 'none' ? (
                <WantButton flavor={flavor} onClick={() => add([flavor], 'wishlist')} />
              ) : (
                <StateBadge state={state} />
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
