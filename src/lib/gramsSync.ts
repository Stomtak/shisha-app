import type { GramsParts, ShishaData, Tobacco } from '../types/shisha';

/**
 * Grams are counted per device: each one keeps the sum of what it added and took.
 * So when two devices both log a session, both amounts are subtracted after a sync.
 */
const BASE = 'base';

const sum = (parts: GramsParts) => Object.values(parts).reduce((s, [, grams]) => s + grams, 0);

function partsOf(t: Tobacco): GramsParts {
  const parts = t.gramsParts ?? { [BASE]: [0, t.grams] };
  const missing = t.grams - Math.max(0, sum(parts));
  if (missing === 0) return parts;
  // An older version changed the grams without knowing about the parts
  const [count, grams] = parts[BASE] ?? [0, 0];
  return { ...parts, [BASE]: [count + 1, grams + t.grams - sum(parts)] };
}

/** Books every change of grams between two states to this device. */
export function stampGrams(before: ShishaData, after: ShishaData, device: string): ShishaData {
  if (before.tobaccos === after.tobaccos) return after;
  const old = new Map(before.tobaccos.map((t) => [t.id, t]));
  return {
    ...after,
    tobaccos: after.tobaccos.map((t) => {
      const was = old.get(t.id);
      if (t === was) return t;
      if (!was || t.grams === was.grams) return { ...t, gramsParts: was?.gramsParts };
      const parts = partsOf(was);
      const [count, grams] = parts[device] ?? [0, 0];
      return {
        ...t,
        gramsParts: { ...parts, [device]: [count + 1, grams + t.grams - sum(parts)] },
      };
    }),
  };
}

export function mergeGrams(winner: Tobacco, other: Tobacco): Tobacco {
  if (!winner.gramsParts && !other.gramsParts) return winner;
  const parts: GramsParts = { ...partsOf(winner) };
  for (const [device, theirs] of Object.entries(partsOf(other))) {
    if (!parts[device] || theirs[0] > parts[device][0]) parts[device] = theirs;
  }
  const grams = Math.max(0, sum(parts));
  return {
    ...winner,
    gramsParts: parts,
    ...(grams === winner.grams ? {} : { grams, inStash: grams > 0 }),
  };
}

export function cleanParts(v: unknown): GramsParts | undefined {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return undefined;
  const entries = Object.entries(v).filter(
    ([, p]) => Array.isArray(p) && p.length === 2 && p.every((n) => Number.isFinite(n)),
  );
  return entries.length > 0 ? (Object.fromEntries(entries) as GramsParts) : undefined;
}

const DEVICE_KEY = 'shisha-device-id';

export function deviceId(): string {
  try {
    const known = localStorage.getItem(DEVICE_KEY);
    if (known) return known;
    const id = crypto.randomUUID().slice(0, 8);
    localStorage.setItem(DEVICE_KEY, id);
    return id;
  } catch {
    return 'unknown';
  }
}
