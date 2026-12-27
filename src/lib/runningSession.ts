import type { SmokeSession } from '../types/shisha';

export const MAX_SESSION_MINUTES = 24 * 60;

export const elapsedSeconds = (s: Pick<SmokeSession, 'smokedAt'>, now = Date.now()) =>
  Math.max(0, Math.floor((now - Date.parse(s.smokedAt)) / 1000));

/** Newest first, like everywhere else */
export const runningSessions = (sessions: SmokeSession[]) =>
  sessions
    .filter((s) => s.running && !s.deleted)
    .sort((a, b) => b.smokedAt.localeCompare(a.smokedAt));

/** Packed bowls waiting for their coals, the one packed first on top */
export const packedSessions = (sessions: SmokeSession[]) =>
  sessions
    .filter((s) => s.packed && !s.running && !s.deleted)
    .sort((a, b) => a.smokedAt.localeCompare(b.smokedAt));

/** What changes when a packed bowl gets its coals. */
export const startOf = (now = Date.now()): Partial<SmokeSession> => ({
  packed: false,
  running: true,
  smokedAt: new Date(now).toISOString(),
  coalSets: 1,
});

/** What changes when a session ends. Its rating comes after that. */
export const endOf = (s: SmokeSession, now = Date.now()): Partial<SmokeSession> => ({
  running: false,
  minutes: Math.min(MAX_SESSION_MINUTES, Math.max(1, Math.round(elapsedSeconds(s, now) / 60))),
});

export function formatLength(minutes: number): string {
  const whole = Math.round(minutes);
  const hours = Math.floor(whole / 60);
  const rest = whole % 60;
  if (hours === 0) return `${rest} min`;
  return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`;
}

/** "3x 26mm" is 3 coals. 0 when it doesn't say. */
export const coalsInSet = (coals: string | undefined): number =>
  Number(coals?.match(/^\s*(\d{1,2})\s*(?:[x×]|ks|pcs|$)/i)?.[1] ?? 0);
