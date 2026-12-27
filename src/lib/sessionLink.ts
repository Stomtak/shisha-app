import type { Packing, SmokeSession } from '../types/shisha';
import { base64UrlDecode, base64UrlEncode } from './base64Url';
import { MAX_SESSION_MINUTES } from './runningSession';

const PACKINGS: Packing[] = ['mixed', 'layers', 'sections'];
const MAX_ITEMS = 12;
/** A link opened the next day doesn't start a session that is long over */
const RUNNING_FOR_MS = 12 * 60 * 60 * 1000;

/** Cuts whole characters, never half an emoji */
const short = (text: unknown, max = 60) =>
  typeof text === 'string' ? [...text].slice(0, max).join('').trim() : '';
const number = (v: unknown, min: number, max: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : undefined;

/** What another person gets. Rating, notes and company stay with whoever wrote them. */
export type SharedSession = Pick<
  SmokeSession,
  | 'id' | 'smokedAt' | 'title' | 'items' | 'bowl' | 'pack' | 'packing' | 'coals' | 'running'
  | 'packed' | 'minutes' | 'coalSets' | 'packedBy'
>;

export function encodeSessionLink(s: SmokeSession, packedBy: string, address: string): string {
  const raw = {
    i: s.id,
    n: short(s.title, 80),
    t: Math.round(Date.parse(s.smokedAt) / 1000),
    x: s.items.slice(0, MAX_ITEMS).map((i) => [short(i.brand), short(i.flavor), i.grams, i.share]),
    b: short(s.bowl) || undefined,
    p: short(s.pack) || undefined,
    k: s.packing,
    c: short(s.coals) || undefined,
    s: s.running ? 'r' : s.packed ? 'w' : undefined,
    m: s.minutes,
    q: s.coalSets,
    y: short(s.packedBy || packedBy) || undefined,
  };
  return `${address}#session=${base64UrlEncode(JSON.stringify(raw))}`;
}

/** The part of a scanned or opened address that holds a session. The address before it doesn't matter. */
export const sessionHash = (text: string): string | undefined => text.match(/#session=[\w-]{1,4000}$/)?.[0];

/** Reads a shared link. Anything unexpected in it gives null, never a broken session. */
export function decodeSessionLink(hash: string, now = Date.now()): SharedSession | null {
  const code = sessionHash(hash)?.slice('#session='.length);
  if (!code) return null;
  try {
    const raw = JSON.parse(base64UrlDecode(code)) as Record<string, unknown>;
    if (typeof raw.i !== 'string' || !/^[\w-]{1,64}$/.test(raw.i) || !Array.isArray(raw.x)) return null;
    const items = raw.x.slice(0, MAX_ITEMS).flatMap((entry: unknown) => {
      const [brand, flavor, grams, share] = Array.isArray(entry) ? (entry as unknown[]) : [];
      const name = short(flavor);
      if (!name) return [];
      return [{ brand: short(brand), flavor: name, grams: number(grams, 0, 200) ?? 0, share: number(share, 0, 100) }];
    });
    const title = short(raw.n, 80);
    if (items.length === 0 || !title) return null;
    const at = typeof raw.t === 'number' && raw.t > 0 && raw.t * 1000 <= now ? raw.t * 1000 : now;
    const fresh = now - at < RUNNING_FOR_MS;
    return {
      id: raw.i,
      smokedAt: new Date(at).toISOString(),
      title,
      items,
      bowl: short(raw.b) || undefined,
      pack: short(raw.p) || undefined,
      packing: PACKINGS.find((p) => p === raw.k),
      coals: short(raw.c) || undefined,
      running: (raw.s === 'r' && fresh) || undefined,
      packed: (raw.s === 'w' && fresh) || undefined,
      minutes: number(raw.m, 1, MAX_SESSION_MINUTES),
      coalSets: number(raw.q, 1, 50),
      packedBy: short(raw.y) || undefined,
    };
  } catch {
    return null;
  }
}
