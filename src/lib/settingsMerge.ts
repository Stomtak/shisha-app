import type { AppSettings } from '../types/shisha';

/** Belong to one device. Changing them must not make the rest of its settings look newer. */
const DEVICE_KEYS = ['webdav', 'gdrive', 'syncProvider', 'autoSyncEnabled', 'hiddenHere'];
const BOOKKEEPING = ['updatedAt', 'changedAt', 'baseAt'];
const isShared = (key: string) => !DEVICE_KEYS.includes(key) && !BOOKKEEPING.includes(key);

const latest = (...times: string[]) => times.reduce((a, b) => (b > a ? b : a), '');

/** Notes when each changed setting was changed. */
export function touchSettings(
  before: AppSettings,
  after: AppSettings,
  changed: string[],
  now: string,
): AppSettings {
  const shared = changed.filter(isShared);
  if (shared.length === 0) return after;
  return {
    ...after,
    baseAt: before.baseAt ?? before.updatedAt,
    changedAt: { ...before.changedAt, ...Object.fromEntries(shared.map((k) => [k, now])) },
    updatedAt: now,
  };
}

function timeOf(s: Partial<AppSettings>, key: string): string {
  const updated = s.updatedAt ?? '';
  // Older versions only know one time for everything, also when they pass on our details
  const known = latest(s.baseAt ?? '', ...Object.values(s.changedAt ?? {}));
  if (s.baseAt === undefined || updated > known) return updated;
  return s.changedAt?.[key] ?? s.baseAt;
}

/** Takes each setting from the device that changed it last. */
export function mergeSettings(local: AppSettings, remote: Partial<AppSettings>): AppSettings {
  const keys = Object.keys(remote).filter(isShared);
  const newer = keys.filter((k) => timeOf(remote, k) > timeOf(local, k));
  if (newer.length === 0) return local;
  const all = [...new Set([...Object.keys(local).filter(isShared), ...keys])];
  return {
    ...local,
    ...Object.fromEntries(newer.map((k) => [k, remote[k as keyof AppSettings]])),
    changedAt: Object.fromEntries(
      all.map((k) => [k, newer.includes(k) ? timeOf(remote, k) : timeOf(local, k)]),
    ),
    baseAt: '',
    updatedAt: latest(local.updatedAt, remote.updatedAt ?? ''),
  };
}
