import { expect, it } from 'vitest';
import type { SmokeSession } from '../types/shisha';
import { coalsInSet, elapsedSeconds, endOf, formatLength, packedSessions, runningSessions, startOf } from './runningSession';
import { createInitialData } from './seed';
import { saveSession } from './sessions';
import { sessionStats } from './stats';
import { mergeShishaData, normalizeData } from './storage';

const START = Date.parse('2026-12-27T20:00:00.000Z');
const s = (id: string, more: Partial<SmokeSession> = {}): SmokeSession => ({
  id, smokedAt: new Date(START).toISOString(), title: id, items: [], rating: 0, notes: '', createdAt: '1', updatedAt: '1', ...more,
});

it('counts from the start and ends with whole minutes', () => {
  expect(elapsedSeconds(s('a'), START + 90_500)).toBe(90);
  expect(elapsedSeconds(s('a'), START - 5000)).toBe(0);
  expect(endOf(s('a'), START + 75 * 60_000)).toEqual({ running: false, minutes: 75 });
  expect(endOf(s('a'), START + 5000).minutes).toBe(1);
  expect(endOf(s('a'), START + 99 * 3_600_000).minutes).toBe(24 * 60); // forgotten
});

it('writes lengths and reads coals', () => {
  expect([5, 60, 95].map(formatLength)).toEqual(['5 min', '1 h', '1 h 35 min']);
  expect(['3x 26mm', '4 x 25', '3', '26mm', 'coconut', undefined].map(coalsInSet)).toEqual([3, 4, 3, 0, 0, 0]);
});

it('stays running through storage, an edit and a sync, and ends on both devices', () => {
  let data = createInitialData(false);
  data = saveSession(data, { ...s('a'), running: true, coalSets: 1 }, false, '2026-12-27T20:00');
  data = normalizeData(JSON.parse(JSON.stringify(data)));
  expect(runningSessions(data.sessions)).toHaveLength(1);
  const ended = { ...data, sessions: data.sessions.map((x) => ({ ...x, ...endOf(x, START + 3_600_000), updatedAt: '2026-12-27T21:00' })) };
  const other = mergeShishaData(data, JSON.parse(JSON.stringify(ended)));
  expect(runningSessions(other.sessions)).toEqual([]);
  expect(other.sessions[0].minutes).toBe(60);
});

it('is in the stats once it has ended', () => {
  const data = createInitialData(false);
  data.sessions = [
    s('a', { minutes: 60, coalSets: 2, coals: '3x 26mm' }),
    s('b', { minutes: 120, coalSets: 2 }),
    s('c', { coalSets: 5, running: true }),
    s('d'),
  ];
  expect(sessionStats(data)).toMatchObject({
    averageMinutes: 90, longestMinutes: 120, totalMinutes: 180, timedCount: 2, coalSets: 4, averageCoalSets: 2, coals: 6, minutesPerSet: 45,
  });
});

it('keeps a packed bowl waiting until it starts, and out of the stats', () => {
  let data = createInitialData(false);
  data = saveSession(data, { ...s('late'), packed: true, coalSets: 1 }, false, '2026-12-27T20:00');
  data = normalizeData(JSON.parse(JSON.stringify(data)));
  expect([packedSessions(data.sessions).length, runningSessions(data.sessions).length]).toEqual([1, 0]);
  expect(sessionStats(data).total).toBe(0);
  const started = { ...data.sessions[0], ...startOf(START + 1_800_000) };
  expect(packedSessions([started])).toEqual([]);
  expect(elapsedSeconds(started, START + 1_860_000)).toBe(60);
  expect(sessionStats({ ...data, sessions: [started] }).total).toBe(1);
});
