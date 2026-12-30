import { describe, expect, it } from 'vitest';
import {
  blocksOf, currentStep, finishStep, newlyRung, nextUp, packedBowls, parseProgress, possibleWaits, previousStep, reopenStep, startRoutine,
  type RoutineProgress, type RunningTimer,
} from './routine';
import type { Routine, RoutineStep } from '../types/shisha';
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

describe('steps that wait', () => {
  const step = (id: string, more: Partial<RoutineStep> = {}): RoutineStep => ({ id, label: id, action: 'check', ...more });
  const r: Routine = {
    id: 'r', name: 'R', updatedAt: '',
    steps: [
      step('coals', { action: 'timer', timerId: 'x' }),
      step('pack'),
      step('cover', { waitFor: [{ stepId: 'pack', until: 'done' }] }),
      step('heat', { waitFor: [{ stepId: 'cover', until: 'done' }, { stepId: 'coals', until: 'timer' }] }),
      step('water'),
    ],
  };
  const timer = (more: Partial<RunningTimer> = {}): RunningTimer => ({
    runId: 'run', step: { id: 't1', label: 'Coals', durationSeconds: 60, loop: false }, round: 1, status: 'running', remainingSeconds: 40, ...more,
  });
  const begun = (...done: string[]): RoutineProgress => {
    let p = startRoutine(r, 1);
    for (const id of done) p = finishStep(p, id, 'done');
    return done.includes('coals') ? { ...p, runs: { coals: { run: 'run', first: 't1' } } } : p;
  };
  const blocked = (id: string, p: RoutineProgress, timers: RunningTimer[] = []) =>
    blocksOf(r.steps.find((s) => s.id === id)!, r, p, timers).map((b) => [b.step.id, b.seconds]);

  it('are passed over, and the rest can be done in any order', () => {
    expect(blocked('cover', begun())).toEqual([['pack', undefined]]);
    expect(currentStep(r, { ...begun(), focus: 'water' })?.id).toBe('water');
    expect(currentStep(r, { ...begun(), focus: 'heat' })?.id).toBe('coals'); // can't be chosen yet
    expect(currentStep(r, begun('coals', 'pack', 'cover'), [timer()])?.id).toBe('water');
  });

  it('wait for the timer another step started, not only for the step', () => {
    const p = begun('coals', 'pack', 'cover', 'water');
    expect(currentStep(r, p, [timer()])).toBeUndefined();
    expect(nextUp(r, p, [timer()])).toMatchObject({ step: { id: 'heat' }, block: { step: { id: 'coals' }, seconds: 40 } });
    for (const over of [
      [],
      [timer({ status: 'ringing' })],
      [timer({ status: 'in_progress', remainingSeconds: 0 })],
      [timer({ round: 2 })],
      [timer({ step: { ...timer().step, id: 't2' } })],
      [timer({ runId: 'other' })],
    ])
      expect(currentStep(r, p, over)?.id).toBe('heat');
    expect(currentStep(r, p, [timer({ status: 'paused' })])).toBeUndefined();
  });

  it('stay open once the timer has rung, although a chain comes back to it', () => {
    const p = begun('coals', 'pack', 'cover', 'water');
    expect(newlyRung(p, [timer()])).toEqual([]);
    expect(newlyRung(p, [timer({ status: 'ringing' })])).toEqual(['coals']);
    expect(newlyRung(p, [timer({ status: 'in_progress', remainingSeconds: 0 })])).toEqual(['coals']);
    const kept = { ...p, rung: ['coals'] };
    expect(newlyRung(kept, [])).toEqual([]);
    expect(currentStep(r, kept, [timer()])?.id).toBe('heat');
    // Taking the coals back means waiting again
    expect(blocked('heat', reopenStep(kept, 'coals'))).toEqual([['coals', undefined]]);
  });

  it('are not held up by a skipped or removed step, or when the user insists', () => {
    let p = finishStep(finishStep(begun(), 'coals', 'skipped'), 'pack', 'skipped');
    expect(blocked('cover', p)).toEqual([]);
    p = finishStep(p, 'cover', 'done');
    expect(blocked('heat', p, [timer()])).toEqual([]);
    expect(blocked('heat', { ...begun(), forced: ['heat'] })).toEqual([]);
    expect(blocksOf(step('x', { waitFor: [{ stepId: 'gone', until: 'done' }] }), r, begun(), [])).toEqual([]);
  });

  it('go back in the order things were done, and survive a reload', () => {
    const p = { ...begun('water', 'coals'), rung: ['coals'], forced: ['heat'] };
    expect(previousStep(r, p)?.id).toBe('coals');
    expect(previousStep(r, reopenStep(p, 'coals'))?.id).toBe('water');
    expect(parseProgress(JSON.stringify(p), 2)).toEqual({ ...p, focus: undefined, pick: undefined, setup: undefined });
    // Saved by a version without rules
    const old = { routineId: 'r', done: ['coals'], skipped: [], startedAt: 1 };
    expect(blocked('heat', parseProgress(JSON.stringify(old), 2)!, [timer()])).toEqual([['cover', undefined]]);
  });

  it('can not wait for each other in a circle', () => {
    const ids = (id: string) => possibleWaits(r.steps.find((s) => s.id === id)!, r.steps).map((s) => s.id);
    expect(ids('pack')).toEqual(['coals', 'water']);
    expect(ids('heat')).toEqual(['coals', 'pack', 'cover', 'water']);
  });

  it('keep their rules through storage and syncing', () => {
    const data = { ...createInitialData(false), routines: [{ ...r, updatedAt: '2026', steps: [...r.steps, { ...step('odd'), waitFor: 'x', required: 'yes' } as never, step('must', { required: true })] }] };
    const back = normalizeData(JSON.parse(JSON.stringify(data))).routines[0].steps;
    expect(back[3].waitFor).toEqual(r.steps[3].waitFor);
    expect([back[5].waitFor, back[5].required, back[6].required]).toEqual([[], undefined, true]);
  });

  it('let the default routine be finished without getting stuck', () => {
    let p = startRoutine(routine, 1);
    const order: string[] = [];
    for (let s = currentStep(routine, p); s; s = currentStep(routine, p)) { order.push(s.id); p = finishStep(p, s.id, 'done'); }
    expect(order).toEqual(routine.steps.map((s) => s.id));
  });

  it('waits on a timer started on another synced device using endsAt until it expires', () => {
    const t0 = 1_700_000_000_000;
    const coalsStep = routine.steps.find((s) => s.waitFor?.some((w) => w.until === 'timer'))!;
    const timerStepId = coalsStep.waitFor!.find((w) => w.until === 'timer')!.stepId;
    const started = {
      ...finishStep(startRoutine(routine, t0), timerStepId, 'done'),
      runs: {
        [timerStepId]: {
          run: 'remote-run',
          first: 'step-heat-17',
          endsAt: t0 + 120_000,
          device: 'phone-1',
        },
      },
    };
    // On desktop ('pc-1') with no local timers yet: still waits 90s instead of unlocking early
    const blocksMid = blocksOf(coalsStep, routine, started, [], t0 + 30_000, 'pc-1');
    expect(blocksMid.some((b) => b.step.id === timerStepId && b.seconds === 90)).toBe(true);
    expect(newlyRung(started, [], t0 + 30_000, 'pc-1')).toEqual([]);

    // Once endsAt passes, it unlocks cleanly
    expect(newlyRung(started, [], t0 + 125_000, 'pc-1')).toEqual([timerStepId]);
  });
});
