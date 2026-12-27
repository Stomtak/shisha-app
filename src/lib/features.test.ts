import { describe, expect, it } from 'vitest';
import { featuresOf, visibleRoutine, visibleTabs, withFeature } from './features';
import { smokeSuggestions } from './insights';
import { createDefaultRoutines, createInitialData } from './seed';
import { touchSettings } from './settingsMerge';
import { mergeShishaData, normalizeData } from './storage';
import { forRemote } from './sync/engine';
import type { AppSettings, Feature, ShishaData } from '../types/shisha';

const set = (d: ShishaData, patch: Partial<AppSettings>, now: string): ShishaData => ({
  ...d,
  settings: touchSettings(d.settings, { ...d.settings, ...patch }, Object.keys(patch), now),
});
const off = (...hiddenFeatures: Feature[]) => featuresOf({ hiddenFeatures, hiddenHere: [] });

describe('hidden features', () => {
  it('take their tabs away, and Tobaccos leads when there are no mixes', () => {
    expect(visibleTabs(off())).toHaveLength(8);
    expect(visibleTabs(off('timers', 'sessions'))).toEqual(['all', 'tobaccos', 'mixes', 'stats', 'sync', 'settings']);
    expect(visibleTabs(off('mixes', 'stats', 'sessions', 'timers'))).toEqual(['tobaccos', 'sync', 'settings']);
  });

  it('change the routine that is gone through, not the saved one', () => {
    const [routine] = createDefaultRoutines();
    const before = structuredClone(routine);
    const actions = visibleRoutine(routine, off('timers', 'sessions')).steps.map((s) => s.action);
    expect(actions).not.toContain('timer');
    expect(actions).not.toContain('session');
    expect(actions).toHaveLength(routine.steps.length - 1);
    expect(routine).toEqual(before);
  });

  it('leave mixes out of the gamba', () => {
    const data = createInitialData(true);
    expect(smokeSuggestions(data).some((s) => s.kind === 'mix')).toBe(true);
    data.settings.hiddenHere = ['mixes'];
    expect(smokeSuggestions(data).some((s) => s.kind === 'mix')).toBe(false);
  });

  it('switch between on, this device and all devices', () => {
    const s = { hiddenFeatures: ['mixes'] as Feature[], hiddenHere: ['stats'] as Feature[] };
    expect(withFeature(s, 'timers', 'off-here')).toEqual({ hiddenHere: ['stats', 'timers'] });
    expect(withFeature(s, 'timers', 'off-everywhere')).toEqual({ hiddenFeatures: ['mixes', 'timers'] });
    expect(withFeature(s, 'mixes', 'off-here')).toEqual({ hiddenFeatures: [], hiddenHere: ['stats', 'mixes'] });
    expect(withFeature(s, 'stats', 'on')).toEqual({ hiddenHere: [] });
  });

  it('sync only what is hidden on all devices, and keep all data', () => {
    const base = createInitialData(true);
    const pc = set(base, { hiddenFeatures: ['timers'] }, '2026-12-27T10:00');
    const phone = set(base, { hiddenHere: ['mixes'] }, '2026-12-27T11:00');
    const toPhone = JSON.parse(JSON.stringify(forRemote(pc))) as ShishaData;
    const toPc = JSON.parse(JSON.stringify(forRemote(phone))) as ShishaData;
    expect('hiddenHere' in toPc.settings).toBe(false);
    const onPhone = mergeShishaData(phone, toPhone);
    const onPc = mergeShishaData(pc, toPc);
    expect([onPhone.settings.hiddenFeatures, onPhone.settings.hiddenHere]).toEqual([['timers'], ['mixes']]);
    expect([onPc.settings.hiddenFeatures, onPc.settings.hiddenHere]).toEqual([['timers'], []]);
    expect([onPhone.mixes.length, onPhone.timerPresets.length]).toEqual([base.mixes.length, base.timerPresets.length]);
  });

  it('survive data from older versions and broken lists', () => {
    const old = createInitialData(false) as Partial<ShishaData>;
    old.settings = { hiddenFeatures: 'x' } as unknown as AppSettings;
    expect(featuresOf(normalizeData(old).settings).timers).toBe(true);
  });
});
