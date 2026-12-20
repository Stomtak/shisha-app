import { describe, expect, it } from 'vitest';
import { createInitialData } from './seed';
import { checkMixAvailability, isTobaccoInStash, isTobaccoLowStock } from './stash';
import { applyImportBundle, buildExportBundle, mergeShishaData, normalizeTimerPresets, parseImportPayload } from './storage';
import { normalizeWebDavUrl } from './sync/webdav';
import { reconcileTimersAt, type ActiveTimer } from '../store/useTimerStore';

describe('stash tracking modes', () => {
  it('evaluates checkmark vs grams mode independently', () => {
    const data = createInitialData(true);
    const pinkman = data.tobaccos.find((t) => t.flavor === 'Pinkman')!;
    const caneMint = data.tobaccos.find((t) => t.flavor === 'Cane Mint')!;

    expect(isTobaccoInStash(pinkman, 'checkmark')).toBe(true);
    expect(isTobaccoInStash(pinkman, 'grams')).toBe(true);
    expect(isTobaccoInStash(caneMint, 'checkmark')).toBe(false);
    expect(isTobaccoInStash(caneMint, 'grams')).toBe(false);

    const low = { ...pinkman, grams: 20 };
    expect(isTobaccoLowStock(low, 'grams', 25)).toBe(true);
    expect(isTobaccoLowStock(low, 'checkmark', 25)).toBe(false);
  });

  it('computes mix makeability from current stash', () => {
    const data = createInitialData(true);
    const mix = data.mixes[0];

    const ok = checkMixAvailability(mix, data.tobaccos, 'checkmark');
    expect(ok.makeable).toBe(true);
    expect(ok.missingIngredients).toHaveLength(0);

    const withoutSupernova = data.tobaccos.map((t) =>
      t.flavor === 'Supernova' ? { ...t, inStash: false, grams: 0 } : t,
    );
    const missing = checkMixAvailability(mix, withoutSupernova, 'checkmark');
    expect(missing.makeable).toBe(false);
    expect(missing.availableCount).toBe(2);
    expect(missing.missingIngredients).toHaveLength(1);
  });
});

describe('export, friend import, and LWW cloud merge', () => {
  it('exports without stash and imports as friend ratings without overwriting personal rating', () => {
    const mine = createInitialData(true);
    const friendData = createInitialData(true);
    friendData.tobaccos[0] = {
      ...friendData.tobaccos[0],
      rating: 6.5,
      notes: 'Too sweet for me',
    };

    const bundle = buildExportBundle(friendData, {
      includeTobaccos: true,
      includeMixes: true,
      includeStash: false,
      author: 'Kuba',
    });
    expect(bundle.tobaccos.every((t) => t.inStash === false && t.grams === 0)).toBe(true);

    const parsed = parseImportPayload(JSON.stringify(bundle));
    const { next, updatedTobaccos } = applyImportBundle(mine, parsed, 'friend-ratings');

    expect(updatedTobaccos).toBe(4);
    const pinkman = next.tobaccos.find((t) => t.flavor === 'Pinkman')!;
    expect(pinkman.rating).toBe(9.0);
    expect(pinkman.friendRatings).toHaveLength(1);
    expect(pinkman.friendRatings![0]).toMatchObject({
      author: 'Kuba',
      rating: 6.5,
      notes: 'Too sweet for me',
    });
  });

  it('merges newer remote entities while keeping local sync credentials', () => {
    const local = createInitialData(true);
    local.settings.syncProvider = 'webdav';
    local.settings.webdav = {
      url: 'https://cloud.local',
      username: 'me',
      password: 'secret',
      filePath: '/shisha.json',
    };

    const remote = createInitialData(true);
    remote.tobaccos[0] = {
      ...remote.tobaccos[0],
      rating: 10,
      updatedAt: '2099-01-01T00:00:00.000Z',
    };
    remote.settings.webdav = undefined;

    const merged = mergeShishaData(local, remote);
    expect(merged.tobaccos.find((t) => t.id === remote.tobaccos[0].id)!.rating).toBe(10);
    expect(merged.settings.webdav?.password).toBe('secret');
  });

  it('migrates legacy single-step & nextPresetId presets into nested tree chains', () => {
    const legacy = [
      {
        id: 'p1',
        name: 'Warm-up',
        steps: [],
        durationSeconds: 300,
        autoRestartOnAck: false,
        nextPresetId: 'p2',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
      {
        id: 'p2',
        name: 'Ash Coals',
        steps: [],
        durationSeconds: 900,
        autoRestartOnAck: true,
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
    ];
    const migrated = normalizeTimerPresets(legacy);
    expect(migrated[0].steps).toHaveLength(1);
    expect(migrated[0].steps[0]).toMatchObject({ label: 'Warm-up', durationSeconds: 300, loop: false });
    expect(migrated[0].steps[0].nextSteps).toHaveLength(1);
    expect(migrated[0].steps[0].nextSteps![0]).toMatchObject({
      label: 'Ash Coals',
      durationSeconds: 900,
      loop: true,
    });
    expect(migrated[1].steps).toHaveLength(1);
    expect(migrated[1].steps[0].loop).toBe(true);
  });

  it('prepends https:// to WebDAV URLs missing a protocol', () => {
    expect(normalizeWebDavUrl('nextcloud.stotak.cz/remote.php/dav/files/stotak')).toBe(
      'https://nextcloud.stotak.cz/remote.php/dav/files/stotak',
    );
    expect(normalizeWebDavUrl('https://nextcloud.stotak.cz')).toBe('https://nextcloud.stotak.cz');
    expect(normalizeWebDavUrl('http://10.0.2.4')).toBe('http://10.0.2.4');
  });

  it('reconciles persisted active timers after tab unload/reload', () => {
    const base = 1_700_000_000_000;
    const saved: ActiveTimer[] = [
      {
        id: 't1',
        step: { id: 's1', label: 'Coal Heat-up', durationSeconds: 600, loop: false },
        durationSeconds: 600,
        remainingSeconds: 300,
        endsAt: base + 300_000,
        status: 'running',
        round: 1,
        spawnedBranches: false,
      },
      {
        id: 't2',
        step: { id: 's2', label: 'Prepare More Coals', durationSeconds: 4500, loop: false },
        durationSeconds: 4500,
        remainingSeconds: 4500,
        endsAt: base + 4_500_000,
        status: 'running',
        round: 1,
        spawnedBranches: false,
      },
    ];

    // Simulate unlocking phone 400s later: t1 is overdue & ringing, t2 still has 4100s left
    const reconciled = reconcileTimersAt(saved, base + 400_000);
    expect(reconciled[0].status).toBe('ringing');
    expect(reconciled[0].remainingSeconds).toBe(0);
    expect(reconciled[0].finishedAt).toBe(base + 300_000);
    expect(reconciled[1].status).toBe('running');
    expect(reconciled[1].remainingSeconds).toBe(4100);
  });
});
