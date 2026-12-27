import { describe, expect, it } from 'vitest';
import { currentStep, finishStep, parseProgress, previousStep, reopenStep, startRoutine, packedBowls } from './routine';
import { createDefaultRoutines, createInitialData } from './seed';
import { mergeShishaData, normalizeData } from './storage';

const [routine] = createDefaultRoutines();

describe('preparation routine', () => {
  it('goes through every step, also when one is skipped or taken back', () => {
    let p = startRoutine(routine, 1000);
    expect(previousStep(routine, p)).toBeUndefined();
    p = finishStep(p, routine.steps[0].id, 'done');
    p = finishStep(p, routine.steps[1].id, 'skipped');
    expect(currentStep(routine, p)).toBe(routine.steps[2]);
    expect(previousStep(routine, p)).toBe(routine.steps[1]);
    p = reopenStep(p, routine.steps[1].id);
    expect(currentStep(routine, p)).toBe(routine.steps[1]);
    for (const s of routine.steps) p = finishStep(p, s.id, 'done');
    expect(currentStep(routine, p)).toBeUndefined();
    expect(p.done).toHaveLength(routine.steps.length);
    expect(p.skipped).toEqual([]);
  });

  it('continues after a reload but forgets old or broken progress', () => {
    const p = finishStep(startRoutine(routine, 1000), 'a', 'done');
    expect(parseProgress(JSON.stringify(p), 2000)).toEqual({ ...p, pick: undefined, setup: undefined });
    const packed = { ...p, setup: { bowl: 'Killer', pack: 'Dense', packing: 'layers' as const, gramsText: '20' } };
    expect(parseProgress(JSON.stringify(packed), 2000)?.setup).toEqual(packed.setup);
    expect(parseProgress(JSON.stringify({ ...p, setup: { bowl: 5 } }), 2000)?.setup).toBeUndefined();
    expect(parseProgress(JSON.stringify(p), 1000 + 13 * 3600_000)).toBeNull();
    for (const bad of [null, '', '{', 'null', '[]', '{"routineId":5}']) expect(parseProgress(bad)).toBeNull();
  });

  it('starts its timers with presets that exist', () => {
    const presets = createInitialData(true).timerPresets.map((t) => t.id);
    for (const s of routine.steps) if (s.action === 'timer') expect(presets).toContain(s.timerId);
  });

  it('is there for people updating from an older version, and stays deleted once deleted', () => {
    const { routines: _none, ...old } = createInitialData(true);
    expect(normalizeData(old).routines).toHaveLength(1);
    const gone = { ...createInitialData(true), routines: [{ ...routine, deleted: true, updatedAt: '2026-12-26T00:00:00.000Z' }] };
    expect(mergeShishaData(normalizeData(old), gone).routines[0].deleted).toBe(true);
    expect(mergeShishaData(gone, normalizeData(old)).routines[0].deleted).toBe(true);
    expect(normalizeData({ ...old, routines: [{ id: 'x' }] as never }).routines[0].steps).toEqual([]);
  });
});

it('remembers every packed bowl, and none that is broken', () => {
  const setup = { bowl: 'Phunnel', pack: '', gramsText: '18', packing: undefined };
  const saved = { routineId: 'r', done: [], skipped: [], startedAt: 1000, pick: 'tobacco:b', setup, bowls: [{ pick: 'tobacco:a', setup }, { pick: 5, setup }, null, { pick: 'x' }] };
  const back = parseProgress(JSON.stringify(saved), 2000)!;
  expect(packedBowls(back).map((b) => b.pick)).toEqual(['tobacco:a', 'tobacco:b']);
  expect(packedBowls({ ...back, pick: undefined }).map((b) => b.pick)).toEqual(['tobacco:a']);
  expect(packedBowls(parseProgress(JSON.stringify({ ...saved, bowls: undefined, setup: undefined }), 2000)!)).toEqual([]);
});
