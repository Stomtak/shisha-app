import { describe, expect, it } from 'vitest';
import type { TimerStep } from '../types/shisha';
import { coalSteps } from './coals';
import { decodeTimerLink, encodeTimerLink, findStep, stepsAfter } from './timerChain';

const step = (id: string, extra: Partial<TimerStep> = {}): TimerStep =>
  ({ id, label: id, durationSeconds: 60, loop: false, ...extra });
const linkOf = (bytes: Uint8Array) => {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return `#timer=${btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}`;
};
const utf8 = (text: string) => new TextEncoder().encode(text);
const link = (value: unknown) => linkOf(utf8(typeof value === 'string' ? value : JSON.stringify(value)));
const all = (steps: TimerStep[]): TimerStep[] => steps.flatMap((s) => [s, ...all(s.nextSteps ?? [])]);
/** Without ids, and backTo as a position, so two chains can be compared */
const shape = (steps: TimerStep[]) => {
  const ids = all(steps).map((s) => s.id);
  return all(steps).map((s) => [s.label, s.durationSeconds, s.loop, s.tone, s.backTo && ids.indexOf(s.backTo), s.nextSteps?.length ?? 0]);
};
const isValid = (steps: TimerStep[]) => {
  const list = all(steps);
  return (
    list.length > 0 && list.length <= 60 &&
    new Set(list.map((s) => s.id)).size === list.length &&
    list.every((s, i) =>
      s.label.trim() !== '' && [...s.label].length <= 80 &&
      Number.isInteger(s.durationSeconds) && s.durationSeconds >= 5 && s.durationSeconds <= 86400 &&
      typeof s.loop === 'boolean' &&
      (s.backTo === undefined || list.slice(0, i).some((x) => x.id === s.backTo)))
  );
};
const expectValid = (steps: TimerStep[]) => expect(isValid(steps), JSON.stringify(steps).slice(0, 300)).toBe(true);

describe('stepsAfter', () => {
  const child = step('child');
  const root = step('root', { nextSteps: [child, step('leaf', { backTo: 'root' })] });

  it('adds the step it goes back to once', () => {
    expect(stepsAfter(findStep([root], 'leaf')!, [root])).toEqual([root]);
    expect(stepsAfter({ ...root, backTo: 'child' }, [root])).toEqual(root.nextSteps);
  });
  it('ignores a missing step and a looping step pointing at itself', () => {
    expect(stepsAfter(step('x', { backTo: 'deleted' }), [root])).toEqual([]);
    expect(stepsAfter(step('x'), [])).toEqual([]);
    const self = step('x', { backTo: 'x', loop: true });
    expect(stepsAfter(self, [self])).toEqual([]);
  });
});

describe('timer links', () => {
  it('survive the round trip', () => {
    const steps = [
      step('a', {
        label: 'Žhavení uhlíků 🔥', durationSeconds: 1020, tone: 'chime',
        nextSteps: [
          step('b', { label: 'Příliš žluťoučký kůň', nextSteps: [step('c', { loop: true }), step('d', { backTo: 'a' })] }),
          step('e', { backTo: 'a', durationSeconds: 4500 }),
        ],
      }),
      step('f'),
    ];
    const url = encodeTimerLink({ name: 'Večerní dýmka', steps }, 'https://tabak.stotak.cz/');
    const back = decodeTimerLink(new URL(url).hash)!;
    expect(back.name).toBe('Večerní dýmka');
    expect(shape(back.steps)).toEqual(shape(steps));
    expectValid(back.steps);
  });

  it('leave out a custom sound and a step that was deleted', () => {
    const back = decodeTimerLink(encodeTimerLink({ name: 'x', steps: [step('a', { tone: 'custom', backTo: 'gone' })] }, ''))!;
    expect(back.steps[0].tone).toBeUndefined();
    expect(back.steps[0].backTo).toBeUndefined();
  });

  it('work for the longest chain with long labels, without cutting an emoji in half', () => {
    const steps = Array.from({ length: 60 }, (_, i) => step(`s${i}`, { label: `x${'🔥"'.repeat(100)}` }));
    const back = decodeTimerLink(encodeTimerLink({ name: 'n'.repeat(5000), steps }, ''))!;
    expectValid(back.steps);
    expect(back.steps).toHaveLength(60);
    expect(back.steps[0].label).not.toMatch(/\p{Surrogate}/u);
    expect(back.name).toHaveLength(80);
  });

  it('keep pointing at the right step when ids repeat', () => {
    const steps = [step('a', { nextSteps: [step('a', { label: 'again' }), step('b', { nextSteps: [step('c', { backTo: 'b' })] })] })];
    const back = all(decodeTimerLink(encodeTimerLink({ name: 'x', steps }, ''))!.steps);
    expect(back.find((s) => s.id === back[3].backTo)?.label).toBe('b');
  });

  it('only go back within a branch, like the editor', () => {
    const steps = [step('a', { nextSteps: [step('b'), step('c', { backTo: 'b' })] })];
    const back = decodeTimerLink(encodeTimerLink({ name: 'x', steps }, ''))!;
    expect(back.steps[0].nextSteps![1].backTo).toBeUndefined();
  });

  it('only go back to earlier steps', () => {
    for (const b of [0, 1, 2, 99, -1, 0.5, 1e99, '0', null, [0], { length: 1 }]) {
      const back = decodeTimerLink(link({ s: [{ l: 'a', s: 60, b, n: [{ l: 'b', s: 60 }] }] }))!;
      expect(back.steps[0].backTo, JSON.stringify(b)).toBeUndefined();
    }
    const good = decodeTimerLink(link({ s: [{ l: 'a', s: 60, n: [{ l: 'b', s: 60, b: 0 }] }] }))!;
    expect(good.steps[0].nextSteps![0].backTo).toBe(good.steps[0].id);
  });

  it('give null for anything broken', () => {
    let deep = '{"l":"a","s":60}';
    for (let i = 0; i < 1000; i += 1) deep = `{"l":"a","s":60,"n":[${deep}]}`;
    const broken = [
      '', '#', '#timer=', '#timer=%%%', '#timer=a', '#timer=AAAA', '#other=abc', `#timer=${'A'.repeat(1_000_000)}`,
      link('null'), link('[]'), link('"x"'), link('1'), link('{'), link('{}'),
      link({ s: null }), link({ s: [] }), link({ s: {} }), link({ s: 'abc' }), link({ s: [null] }), link({ s: [[]] }), link({ s: [1, 'a'] }),
      link({ s: [{ l: 5, s: 60 }] }), link({ s: [{ l: 'a', s: '60' }] }), link({ s: [{ l: 'a', s: null }] }), link({ s: [{ l: 'a' }] }),
      link('{"s":[{"l":"a","s":1e999}]}'), link('{"s":[{"l":"a","s":NaN}]}'),
      link({ s: [{ l: 'a', s: 60, n: 'x' }] }), link({ s: [{ l: 'a', s: 60, n: {} }] }),
      link({ s: Array.from({ length: 61 }, () => ({ l: 'a', s: 60 })) }),
      link(`{"s":[${deep}]}`), link(`{"s":${'['.repeat(20000)}`), link(`{"s":${'['.repeat(15000)}${']'.repeat(15000)}}`),
      link('{"__proto__":{"s":[{"l":"a","s":60}]}}'), link('{"s":[{"__proto__":{"l":"a","s":60}}]}'),
      linkOf(new Uint8Array([0x7b, 0x22, 0xff, 0xfe])),
      linkOf(new Uint8Array([...utf8('{"s":[{"l":"'), 0xff, ...utf8('","s":60}]}')])),
    ];
    for (const hash of broken) expect(decodeTimerLink(hash), hash.slice(0, 80)).toBeNull();
    expect(({} as Record<string, unknown>).l).toBeUndefined();
  });

  it('repair what can be repaired', () => {
    const { name, steps } = decodeTimerLink(link({
      n: 7, s: [{ l: '   ', s: -5, r: true, t: 'constructor' }, { l: 'y'.repeat(9999), s: 1e300, r: 1, t: 'pulse', n: null }],
    }))!;
    expect(name).toBe('Shared timer');
    expectValid(steps);
    expect(steps[0]).toMatchObject({ label: 'Timer', durationSeconds: 5, loop: false });
    expect(steps[0].tone).toBeUndefined();
    expect(steps[1]).toMatchObject({ durationSeconds: 86400, loop: true, tone: 'pulse' });
  });

  it('never throw on damaged links', () => {
    let seed = 7;
    const random = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
    const good = encodeTimerLink({ name: 'Žár', steps: coalSteps(9, 7, 12) }, '');
    const wrong: string[] = [];
    for (let n = 0; n < 5000; n += 1) {
      const chars = [...good];
      for (let k = 0; k < 1 + random() * 4; k += 1) {
        chars[7 + Math.floor(random() * (chars.length - 7))] = 'ABCxyz019-_'[Math.floor(random() * 11)];
      }
      const hash = chars.join('').slice(0, random() < 0.2 ? Math.floor(random() * chars.length) : undefined);
      const back = decodeTimerLink(hash);
      if (back && !isValid(back.steps)) wrong.push(hash);
    }
    expect(wrong).toEqual([]);
  });
});

describe('coalSteps', () => {
  it('chains heating, bowl and ashing, also with an empty field', () => {
    const [heat] = coalSteps(9, 7, 12);
    expect(all([heat]).map((s) => [s.durationSeconds, s.loop])).toEqual([[540, false], [420, false], [720, true]]);
    expect(all(coalSteps(NaN, 0, -1)).map((s) => s.durationSeconds)).toEqual([5, 5, 5]);
  });
});
