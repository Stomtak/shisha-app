import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  acknowledgeAt,
  backStep,
  cloneSteps,
  doneLabel,
  hasFollowUp,
  loadPersistedTimers,
  markInProgressAt,
  reconcileTimersAt,
  revertAt,
  skipAheadAt,
  startChain,
  timerOrder,
  type ActiveTimer,
} from '../store/useTimerStore';
import type { TimerStep } from '../types/shisha';
import { AlarmEngine, pickVoice } from './alarm';

const step = (id: string, extra: Partial<TimerStep> = {}): TimerStep => ({
  id,
  label: id,
  durationSeconds: 60,
  loop: false,
  ...extra,
});

/** Lets one timer finish and confirms it. */
function done(timers: ActiveTimer[], stepId: string, now = 0): ActiveTimer[] {
  const target = timers.find((t) => t.step.id === stepId);
  if (!target) throw new Error(`${stepId} is not running`);
  const ringing = timers.map((t) =>
    t === target ? { ...t, status: 'ringing' as const, remainingSeconds: 0, endsAt: null } : t,
  );
  return acknowledgeAt(ringing, target.id, now);
}

const show = (timers: ActiveTimer[]) => timers.map((t) => `${t.step.id} ${t.round}`);

const coalLoop = () => step('prepare', { nextSteps: [step('heat', { backTo: 'prepare' })] });

describe('done early and taken back', () => {
  const ids = (timers: ActiveTimer[]) => timers.map((t) => t.id);

  it('starts the next step before the time is up', () => {
    const start = startChain([step('heat', { nextSteps: [step('bowl')] })], 0);
    const next = acknowledgeAt(start, start[0].id, 20_000);
    expect(show(next)).toEqual(['bowl 1']);
    expect(next[0].endsAt).toBe(80_000);
  });

  it('goes back to the step before, with its clock still running', () => {
    const start = startChain([step('heat', { nextSteps: [step('bowl'), step('more')] })], 0);
    const next = acknowledgeAt(start, start[0].id, 10_000);
    expect(show(next)).toEqual(['bowl 1', 'more 1']);
    const back = revertAt(next, next[1].id, 25_000);
    expect(ids(back)).toEqual(ids(start));
    expect(back[0]).toMatchObject({ status: 'running', endsAt: 60_000, remainingSeconds: 35 });
    expect(revertAt(next, next[0].id, 70_000)[0].status).toBe('ringing');
  });

  it('10 min timer, done by mistake after 5, taken back a minute later: 4 min left', () => {
    const min = 60_000;
    const start = startChain([step('coals', { durationSeconds: 600, nextSteps: [step('bowl')] })], 0);
    const next = acknowledgeAt(start, start[0].id, 5 * min);
    const [back] = revertAt(next, next[0].id, 6 * min);
    expect(back).toMatchObject({ status: 'running', remainingSeconds: 4 * 60, endsAt: 10 * min });
  });

  it('also takes back what followed, but nothing else', () => {
    const other = startChain([step('other')], 0);
    const start = startChain([step('a', { nextSteps: [step('b', { nextSteps: [step('d')] }), step('c')] })], 0);
    let timers = acknowledgeAt([...other, ...start], start[0].id, 0);
    const c = timers.find((t) => t.step.id === 'c')!;
    timers = done(timers, 'b');
    expect(show(timers)).toEqual(['other 1', 'd 1', 'c 1']);
    expect(ids(revertAt(timers, c.id, 0))).toEqual([other[0].id, start[0].id]);
  });

  it('takes back a round of a repeating timer and of an endless chain', () => {
    const ash = startChain([step('ash', { loop: true })], 0);
    const second = acknowledgeAt(ash, ash[0].id, 0);
    expect(show(second)).toEqual(['ash 2']);
    expect(revertAt(second, second[0].id, 0)).toEqual(ash);

    let coals = startChain([coalLoop()], 0);
    for (let n = 0; n < 40; n += 1) coals = done(coals, n % 2 ? 'heat' : 'prepare');
    expect(show(coals)).toEqual(['prepare 21']);
    expect(JSON.stringify(coals).length).toBeLessThan(20_000);
    const steps: string[] = [];
    while (coals[0].undo) {
      coals = revertAt(coals, coals[0].id, 0);
      steps.push(show(coals)[0]);
    }
    expect(steps).toEqual(['heat 20', 'prepare 20', 'heat 19', 'prepare 19', 'heat 18']);
    expect(show(done(coals, 'heat'))).toEqual(['prepare 19']);
  });

  it('brings back a timer that the new round replaced', () => {
    const chain = [step('go', { nextSteps: [step('ash', { loop: true }), step('last', { backTo: 'go' })] })];
    let timers = done(startChain(chain, 0), 'go');
    timers = done(timers, 'last');
    const before = timers;
    timers = done(timers, 'go');
    const back = revertAt(timers, timers.find((t) => t.step.id === 'last')!.id, 0);
    expect(back.map((t) => t.id).sort()).toEqual(before.map((t) => t.id).sort());
  });

  it('does nothing without a step to go back to', () => {
    const start = startChain([step('a')], 0);
    expect(revertAt(start, start[0].id, 0)).toBe(start);
  });
});

describe('in-progress between step', () => {
  it('moves a ringing chained timer to in_progress before starting the next step', () => {
    const start = startChain([step('coals', { durationSeconds: 600, nextSteps: [step('bowl', { durationSeconds: 420 })] })], 0);
    expect(hasFollowUp(start[0])).toBe(true);

    const ringing = reconcileTimersAt(start, 600_000);
    expect(ringing[0].status).toBe('ringing');

    // Silencing the alarm puts coals in progress; bowl has NOT started yet
    const inProg = markInProgressAt(ringing, ringing[0].id, 610_000);
    expect(show(inProg)).toEqual(['coals 1']);
    expect(inProg[0]).toMatchObject({
      status: 'in_progress',
      remainingSeconds: 0,
      endsAt: null,
      finishedAt: 600_000,
      inProgressSince: 610_000,
      undo: undefined,
    });
    // Does not ring again as time passes
    expect(reconcileTimersAt(inProg, 900_000)).toBe(inProg);

    // After putting coals in the HMD, Done starts bowl from now (730s), not from 600s
    const bowl = acknowledgeAt(inProg, inProg[0].id, 730_000);
    expect(show(bowl)).toEqual(['bowl 1']);
    expect(bowl[0]).toMatchObject({ status: 'running', endsAt: 730_000 + 420_000 });

    // Undoing bowl returns to coals in_progress (silent), not ringing
    const back = revertAt(bowl, bowl[0].id, 740_000);
    expect(back[0]).toMatchObject({ status: 'in_progress', inProgressSince: 610_000 });
  });

  it('clears inProgressSince when a repeating timer starts its next round', () => {
    const start = startChain([step('ash', { durationSeconds: 900, loop: true })], 0);
    const ringing = reconcileTimersAt(start, 900_000);
    const inProg = markInProgressAt(ringing, ringing[0].id, 910_000);
    expect(inProg[0]).toMatchObject({ status: 'in_progress', inProgressSince: 910_000 });

    const round2 = acknowledgeAt(inProg, inProg[0].id, 960_000);
    expect(show(round2)).toEqual(['ash 2']);
    expect(round2[0].status).toBe('running');
    expect(round2[0].endsAt).toBe(960_000 + 900_000);
    expect(round2[0].inProgressSince).toBeUndefined();
  });

  it('lets an early in-progress transition be undone back to the running clock', () => {
    const min = 60_000;
    const start = startChain([step('coals', { durationSeconds: 600, nextSteps: [step('bowl')] })], 0);
    const inProg = markInProgressAt(start, start[0].id, 5 * min);
    expect(inProg[0].status).toBe('in_progress');
    expect(inProg[0].undo?.before[0].status).toBe('running');

    // Undo from bowl -> coals in_progress -> coals running with 4 min left
    const bowl = acknowledgeAt(inProg, inProg[0].id, 5.5 * min);
    const backToInProg = revertAt(bowl, bowl[0].id, 5.8 * min);
    expect(backToInProg[0].status).toBe('in_progress');
    const backToRunning = revertAt(backToInProg, backToInProg[0].id, 6 * min);
    expect(backToRunning[0]).toMatchObject({ status: 'running', remainingSeconds: 4 * 60, endsAt: 10 * min });
  });

  it('ignores solo timers without a follow-up and timers already in progress', () => {
    const solo = startChain([step('solo')], 0);
    expect(hasFollowUp(solo[0])).toBe(false);
    expect(markInProgressAt(solo, solo[0].id, 10_000)).toBe(solo);

    const chained = startChain([step('a', { nextSteps: [step('b')] })], 0);
    const inProg = markInProgressAt(chained, chained[0].id, 10_000);
    expect(markInProgressAt(inProg, inProg[0].id, 20_000)).toBe(inProg);
  });

  it('sorts ringing, then in_progress, then running soonest, then paused', () => {
    const [base] = startChain([step('a')], 0);
    const list: ActiveTimer[] = [
      { ...base, id: 'paused', status: 'paused', remainingSeconds: 10 },
      { ...base, id: 'slow', status: 'running', remainingSeconds: 120 },
      { ...base, id: 'inprog', status: 'in_progress', remainingSeconds: 0 },
      { ...base, id: 'fast', status: 'running', remainingSeconds: 30 },
      { ...base, id: 'ring', status: 'ringing', remainingSeconds: 0 },
    ];
    expect(list.sort((a, b) => timerOrder(a) - timerOrder(b)).map((t) => t.id)).toEqual([
      'ring',
      'inprog',
      'fast',
      'slow',
      'paused',
    ]);
  });
});

describe('chains that loop back', () => {
  it('goes round for ever and counts the rounds', () => {
    let timers = startChain([coalLoop()], 0, 'Coals');
    expect(show(timers)).toEqual(['prepare 1']);
    for (let round = 1; round <= 5; round++) {
      timers = done(timers, 'prepare');
      expect(show(timers)).toEqual([`heat ${round}`]);
      expect(doneLabel(timers[0])).toBe('Done, back to prepare');
      timers = done(timers, 'heat', 1000);
      expect(show(timers)).toEqual([`prepare ${round + 1}`]);
    }
    expect(timers[0]).toMatchObject({ presetName: 'Coals', status: 'running', endsAt: 61_000 });
  });

  it('loops in one branch and leaves the other alone', () => {
    const chain = [step('start', { nextSteps: [step('ash', { loop: true }), coalLoop()] })];
    let timers = done(startChain(chain, 0), 'start');
    expect(show(timers)).toEqual(['ash 1', 'prepare 1']);
    timers = done(timers, 'ash');
    timers = done(timers, 'prepare');
    timers = done(timers, 'heat');
    expect(show(timers)).toEqual(['ash 2', 'prepare 2']);
  });

  it('does not pile up copies when a loop passes a repeating step again', () => {
    const chain = [
      step('start', {
        nextSteps: [
          step('bowl', { nextSteps: [step('ash', { loop: true })] }),
          step('more', { backTo: 'start' }),
        ],
      }),
    ];
    let timers = startChain(chain, 0);
    for (let round = 1; round <= 3; round++) {
      timers = done(timers, 'start');
      timers = done(timers, 'bowl');
      expect(show(timers).sort()).toEqual([`ash ${round}`, `more ${round}`]);
      timers = done(timers, 'more');
    }
    expect(show(timers).sort()).toEqual(['ash 3', 'start 4']);
  });

  it('keeps two starts of the same preset apart', () => {
    const chain = [coalLoop()];
    let timers = [...startChain(chain, 0), ...startChain(chain, 0)];
    timers = done(timers, 'prepare');
    timers = done(timers, 'heat');
    expect(show(timers)).toEqual(['prepare 2', 'prepare 1']);
  });

  it('starts next steps and the loop together, and can skip ahead', () => {
    const chain = [step('a', { nextSteps: [step('b', { backTo: 'a', nextSteps: [step('c')] })] })];
    const timers = skipAheadAt(startChain(chain, 0), startChain(chain, 0)[0].id, 0);
    expect(show(timers)).toEqual(['a 1']); // unknown id changes nothing
    const atB = skipAheadAt(timers, timers[0].id, 0);
    expect(doneLabel(atB[0])).toBe('Done, back to a and start c');
    expect(show(skipAheadAt(atB, atB[0].id, 0))).toEqual(['c 1', 'a 2']);
  });

  it('ignores a link to a step that is gone', () => {
    const timers = startChain([step('a', { backTo: 'gone' })], 0);
    expect(backStep(timers[0])).toBeUndefined();
    expect(doneLabel(timers[0])).toBe('Done');
    expect(done(timers, 'a')).toEqual([]);
  });

  it('ignores a timer that is already gone', () => {
    const timers = done(startChain([step('ash', { loop: true })], 0), 'ash');
    expect(acknowledgeAt(timers, 'gone', 0)).toBe(timers);
  });

  it('points links inside a copy to the copy', () => {
    const [copy] = cloneSteps([coalLoop()]);
    expect(copy.id).not.toBe('prepare');
    expect(copy.nextSteps![0].backTo).toBe(copy.id);
  });
});

describe('timers saved by an older version', () => {
  const old = {
    id: 't1',
    presetName: 'Session',
    step: step('heat', { nextSteps: [step('bowl', { nextSteps: [step('ash', { loop: true })] })] }),
    durationSeconds: 60,
    remainingSeconds: 60,
    endsAt: 60_000,
    finishedAt: null,
    status: 'running',
    round: 1,
    spawnedBranches: false,
  };
  afterEach(() => vi.unstubAllGlobals());
  const stored = (value: unknown) =>
    vi.stubGlobal('localStorage', { getItem: () => JSON.stringify(value) });

  it('ring and go on without a chain', () => {
    stored([old]);
    let timers = loadPersistedTimers(90_000);
    expect(timers[0].status).toBe('ringing');
    timers = acknowledgeAt(timers, 't1', 90_000);
    expect(show(timers)).toEqual(['bowl 1']);
    timers = done(done(timers, 'bowl'), 'ash');
    expect(show(timers)).toEqual(['ash 2']);
    expect(timers[0].presetName).toBe('Session');
  });

  it('keeps the round of a repeating timer and survives a broken chain', () => {
    stored([{ ...old, step: step('ash', { loop: true }), round: 4, chain: 'broken' }]);
    expect(show(done(loadPersistedTimers(0), 'ash'))).toEqual(['ash 5']);
  });
});

describe('alarm', () => {
  const param = () => ({
    value: 1,
    setValueAtTime: vi.fn(),
    cancelScheduledValues: vi.fn(),
    exponentialRampToValueAtTime: vi.fn(),
  });
  let oscillators: Array<{ type: string; stop: ReturnType<typeof vi.fn>; disconnect: ReturnType<typeof vi.fn> }>;
  let speech: Record<string, ReturnType<typeof vi.fn>>;
  let vibrate: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.useFakeTimers();
    oscillators = [];
    speech = { getVoices: vi.fn(() => []), speak: vi.fn(), cancel: vi.fn(), resume: vi.fn() };
    vibrate = vi.fn();
    class FakeAudioContext {
      state = 'running';
      currentTime = 0;
      createGain = () => ({ gain: param(), connect: vi.fn() });
      createOscillator = () => {
        const osc = { type: '', frequency: param(), connect: vi.fn(), disconnect: vi.fn(), start: vi.fn(), stop: vi.fn() };
        oscillators.push(osc);
        return osc;
      };
    }
    vi.stubGlobal('window', { AudioContext: FakeAudioContext, speechSynthesis: speech });
    vi.stubGlobal('navigator', { vibrate });
    vi.stubGlobal('SpeechSynthesisUtterance', class { constructor(public text: string) {} });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('goes silent at once and stays silent', () => {
    const engine = new AlarmEngine();
    engine.startRinging({
      tones: ['classic'],
      volume: 1,
      title: 'Ash',
      speech: { text: 'Ash', language: 'en-US' },
    });
    vi.advanceTimersByTime(12_000);
    expect(speech.speak).toHaveBeenCalledTimes(2);
    engine.stopRinging();
    const played = oscillators.length;
    expect(oscillators.at(-1)!.disconnect).toHaveBeenCalled();
    expect(speech.cancel).toHaveBeenCalled();
    expect(vibrate).toHaveBeenLastCalledWith(0);
    vibrate.mockClear();
    vi.advanceTimersByTime(60_000);
    expect(oscillators).toHaveLength(played);
    expect(speech.speak).toHaveBeenCalledTimes(2);
    expect(vibrate).not.toHaveBeenCalled();
  });

  it('plays the sounds of several timers in turn', () => {
    const engine = new AlarmEngine();
    engine.startRinging({ tones: ['chime', 'pulse'], volume: 1, title: 'Two' });
    vi.advanceTimersByTime(3000);
    engine.stopRinging();
    const order = oscillators.map((o) => o.type).filter((t, i, all) => t !== all[i - 1]);
    expect(order).toEqual(['triangle', 'sawtooth', 'triangle']);
  });

  it('rings with the classic tone when the own sound is missing', () => {
    const engine = new AlarmEngine();
    engine.startRinging({ tones: ['custom'], volume: 1, title: 'Own' });
    expect(oscillators.map((o) => o.type)).toEqual(['square', 'square', 'square']);
    engine.stopRinging();
  });

  it('never throws when the browser features fail', () => {
    const fail = () => {
      throw new Error('blocked');
    };
    vi.stubGlobal('window', { AudioContext: fail, speechSynthesis: { cancel: fail, getVoices: fail } });
    vi.stubGlobal('navigator', { vibrate: fail });
    const engine = new AlarmEngine();
    engine.startRinging({ tones: ['classic'], volume: 1, title: 'x', speech: { text: 'x', language: 'en-US' } });
    vi.advanceTimersByTime(5000);
    engine.stopRinging();
  });

  it('picks the chosen voice, else one for the language', () => {
    const voice = (voiceURI: string, lang: string) => ({ voiceURI, lang }) as SpeechSynthesisVoice;
    const voices = [voice('a', 'en-GB'), voice('b', 'en-US'), voice('c', 'cs_CZ')];
    expect(pickVoice(voices, 'en-US')?.voiceURI).toBe('b');
    expect(pickVoice(voices, 'cs-CZ')?.voiceURI).toBe('c');
    expect(pickVoice(voices, 'en-GB|a')?.voiceURI).toBe('a');
    expect(pickVoice(voices, 'cs-CZ|not here')?.voiceURI).toBe('c');
    expect(pickVoice(voices, 'de-DE')).toBeUndefined();
  });
});
