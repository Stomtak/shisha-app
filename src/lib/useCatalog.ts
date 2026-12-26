import { useEffect, useMemo, useState } from 'react';
import type { Tobacco } from '../types/shisha';
import { buildCatalog, loadCatalogLines, type Catalog, type CatalogLine } from './catalog';

/** Suggestions for brand and flavor fields. Until the list loads, only the user's own entries. */
export function useCatalog(own: Tobacco[]): Catalog {
  const [lines, setLines] = useState<CatalogLine[]>([]);
  useEffect(() => {
    let active = true;
    loadCatalogLines()
      .then((loaded) => {
        if (active) setLines(loaded);
      })
      .catch(() => undefined); // Offline before the first load: typing by hand still works
    return () => {
      active = false;
    };
  }, []);
  return useMemo(() => buildCatalog(lines, own), [lines, own]);
}
