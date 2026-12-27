import { useEffect, useState } from 'react';
import { flavorKey, otherNames } from '../lib/aliases';
import { loadCatalogLines } from '../lib/catalog';
import type { Tobacco } from '../types/shisha';

const NEW_ISSUE = 'https://github.com/Stomtak/shisha-app/issues/new';

let builtIn: Set<string> | null = null;

/** Keys of every flavor in the built-in list, null until it has loaded. */
function useBuiltInKeys(): Set<string> | null {
  const [keys, setKeys] = useState(builtIn);
  useEffect(() => {
    if (keys) return undefined;
    let active = true;
    loadCatalogLines()
      .then((lines) => {
        builtIn ??= new Set(lines.flatMap((l) => l.flavors.map((f) => flavorKey(l.brand, f))));
        if (active) setKeys(builtIn);
      })
      .catch(() => undefined); // Offline: just no suggestion link
    return () => {
      active = false;
    };
  }, [keys]);
  return keys;
}

function suggestUrl(brand: string, flavor: string, line: string, tags: string): string {
  const title = `Add flavor: ${brand} ${flavor}`;
  const body = [
    'Please add this flavor to the built-in list.',
    '',
    `Brand: ${brand}`,
    `Flavor: ${flavor}`,
    ...(line ? [`Line: ${line}`] : []),
    ...(tags ? [`Tastes like: ${tags}`] : []),
  ].join('\n');
  return `${NEW_ISSUE}?title=${encodeURIComponent(title)}&body=${encodeURIComponent(body)}`;
}

/** What we know about the typed flavor: other names, a duplicate, or that it isn't listed yet. */
export function TobaccoFlavorHints({
  brand,
  flavor,
  line,
  tags,
  ownId,
  tobaccos,
}: {
  brand: string;
  flavor: string;
  line: string;
  tags: string;
  /** The record being edited, which is not a duplicate of itself */
  ownId?: string;
  tobaccos: Tobacco[];
}) {
  const known = useBuiltInKeys();
  if (!brand || !flavor) return null;

  const key = flavorKey(brand, flavor);
  const names = otherNames(brand, flavor);
  const duplicate = tobaccos.find(
    (t) => !t.deleted && t.id !== ownId && flavorKey(t.brand, t.flavor) === key,
  );
  const unlisted = known !== null && !known.has(key);
  if (names.length === 0 && !duplicate && !unlisted) return null;

  return (
    <div className="space-y-1.5 text-xs text-zinc-400">
      {names.length > 0 && <p>Also sold as {names.join(', ')}.</p>}
      {duplicate && (
        <p role="status" className="rounded-lg bg-amber-500/10 px-2.5 py-1.5 text-amber-300">
          {duplicate.brand} {duplicate.flavor} is already{' '}
          {duplicate.wishlist ? 'on your want to try list' : 'in your diary'}.
        </p>
      )}
      {unlisted && (
        <p>
          Not in our flavor list.{' '}
          <a
            href={suggestUrl(brand, flavor, line, tags)}
            target="_blank"
            rel="noopener"
            className="text-rose-400 underline hover:text-rose-300"
          >
            Suggest adding it to the list
          </a>{' '}
          (needs a GitHub account)
        </p>
      )}
    </div>
  );
}
