import { flavorKey } from '../lib/aliases';
import { tagsFor } from '../lib/catalog';
import { itemsOfPick, newPick } from '../lib/sessions';
import { nameOfPick } from '../lib/smokeSearch';
import { useCatalog } from '../lib/useCatalog';
import type { BowlSetupValue } from '../types/shisha';
import { useShishaStore } from './useShishaStore';

/**
 * What is smoked belongs in the diary, so it can be rated. A name typed by hand without a brand
 * stays only in the session. Returns the id of a new entry and how to take it all back.
 */
export function useAddToDiary(): (pick: string) => { id?: string; undo?: () => void } {
  const { data, upsertTobacco, patchTobacco, deleteTobacco } = useShishaStore();
  const catalog = useCatalog(data.tobaccos);
  return (pick) => {
    const own = data.tobaccos.find((t) => `tobacco:${t.id}` === pick && !t.deleted);
    if (own?.wishlist) {
      patchTobacco(own.id, { wishlist: false });
      return { undo: () => patchTobacco(own.id, { wishlist: true }) };
    }
    const added = newPick(pick);
    if (!added?.brand) return {};
    const key = flavorKey(added.brand, added.flavor);
    const known = catalog.flavors.find(
      (f) => flavorKey(f.brand, f.flavor) === key && (f.line ?? '') === (added.line ?? ''),
    );
    const id = upsertTobacco({
      ...added,
      leafType: known?.leafType,
      tags: known ? tagsFor(known) : [],
      rating: 0,
      notes: '',
      inStash: false,
      grams: 0,
    });
    return { id, undo: () => deleteTobacco(id) };
  };
}

export interface PackedBowl {
  pick: string;
  setup: BowlSetupValue;
  start: 'now' | 'later';
}

/** Makes a session of its own for every bowl. Returns how to take them back. */
export function useLogBowls(): (bowls: PackedBowl[]) => () => void {
  const { data, upsertSession, deleteSession } = useShishaStore();
  const addToDiary = useAddToDiary();
  return (bowls) => {
    const undo: Array<() => void> = [];
    // The same new tobacco in two bowls goes into the diary once
    const added = new Map<string, string | undefined>();
    const now = new Date().toISOString();
    for (const { pick, setup, start } of bowls) {
      const items = itemsOfPick(pick, data, Math.round(Number(setup.gramsText) || 0));
      if (items.length === 0) continue;
      if (!added.has(pick)) {
        const entry = addToDiary(pick);
        added.set(pick, entry.id);
        if (entry.undo) undo.push(entry.undo);
      }
      const newId = added.get(pick);
      if (newId) items[0].tobaccoId = newId;
      const mix = data.mixes.find((m) => `mix:${m.id}` === pick && !m.deleted);
      const id = upsertSession(
        {
          smokedAt: now,
          title: nameOfPick(pick, data),
          mixId: mix?.id,
          items,
          bowl: setup.bowl.trim() || undefined,
          pack: setup.pack.trim() || undefined,
          packing: items.length > 1 ? setup.packing : undefined,
          coals: mix?.coals,
          rating: 0,
          notes: '',
          running: start === 'now' || undefined,
          packed: start === 'later' || undefined,
          coalSets: 1,
        },
        data.settings.stashMode === 'grams',
      );
      undo.unshift(() => deleteSession(id));
    }
    return () => undo.forEach((run) => run());
  };
}
