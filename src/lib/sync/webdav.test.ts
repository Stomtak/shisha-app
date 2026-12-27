// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ShishaData } from '../../types/shisha';
import { createInitialData } from '../seed';
import { forRemote, runCloudSync, sameRemoteDiary } from './engine';
import {
  clearWebDavCache,
  ORPHAN_MAX_AGE_MS,
  parsePropfindEntries,
  WebDavSyncProvider,
} from './webdav';

const DAY_MS = 24 * 60 * 60 * 1000;

function propfindXml(
  basePath: string,
  files: Array<{ name: string; lastModified: string; etag: string; isDir?: boolean }>,
): string {
  const dirEntry = `
    <d:response>
      <d:href>${basePath}/</d:href>
      <d:propstat>
        <d:prop><d:resourcetype><d:collection/></d:resourcetype></d:prop>
        <d:status>HTTP/1.1 200 OK</d:status>
      </d:propstat>
    </d:response>`;
  const items = files
    .map(
      (f) => `
    <d:response>
      <d:href>${basePath}/${f.name}${f.isDir ? '/' : ''}</d:href>
      <d:propstat>
        <d:prop>
          ${f.isDir ? '<d:resourcetype><d:collection/></d:resourcetype>' : '<d:resourcetype/>'}
          <d:getlastmodified>${f.lastModified}</d:getlastmodified>
          <d:getetag>&quot;${f.etag}&quot;</d:getetag>
        </d:prop>
        <d:status>HTTP/1.1 200 OK</d:status>
      </d:propstat>
    </d:response>`,
    )
    .join('');
  return `<?xml version="1.0"?><d:multistatus xmlns:d="DAV:">${dirEntry}${items}</d:multistatus>`;
}

function makeTobacco(id: string, brand: string, flavor: string, updatedAt: string) {
  return {
    id,
    brand,
    flavor,
    rating: 8,
    tags: [],
    notes: '',
    inStash: true,
    grams: 50,
    createdAt: updatedAt,
    updatedAt,
  };
}

beforeEach(() => {
  clearWebDavCache();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('parsePropfindEntries', () => {
  it('parses SabreDAV XML entries, skips directories via isCollection, and strips ETag quotes', () => {
    const xml = propfindXml('/remote.php/dav/files/stotak/ShishaApp', [
      { name: 'shisha-diary.dev1.json', lastModified: 'Sun, 27 Dec 2026 04:00:00 GMT', etag: 'abc123' },
      { name: 'shisha-diary-photos', lastModified: 'Sun, 27 Dec 2026 04:00:00 GMT', etag: 'dir1', isDir: true },
    ]);
    const entries = parsePropfindEntries(xml);
    expect(entries).toHaveLength(3);
    expect(entries[0].isCollection).toBe(true);
    expect(entries[1]).toMatchObject({
      name: 'shisha-diary.dev1.json',
      isCollection: false,
      etag: 'abc123',
    });
    expect(entries[1].lastModifiedMs).toBe(Date.parse('Sun, 27 Dec 2026 04:00:00 GMT'));
    expect(entries[2].isCollection).toBe(true);
  });
});

describe('WebDavSyncProvider', () => {
  const cfg = {
    url: 'https://nextcloud.stotak.cz/remote.php/dav/files/stotak',
    username: 'stotak',
    password: 'pw',
    filePath: '/ShishaApp/shisha-diary.json',
  };

  it('writes to per-device filename, retries 423 Locked, and avoids MKCOL when folder exists', async () => {
    const calls: Array<{ method: string; url: string }> = [];
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      calls.push({ method: init?.method ?? 'GET', url });
      if (calls.length <= 2) return new Response('Locked', { status: 423, statusText: 'Locked' });
      return new Response(null, { status: 204 });
    });
    vi.stubGlobal('fetch', fetchMock);

    const dav = new WebDavSyncProvider(cfg, { retryDelays: [1, 1, 1], deviceId: 'devA1234' });
    await dav.push(createInitialData(false));
    expect(calls.map((c) => c.method)).toEqual(['PUT', 'PUT', 'PUT']);
    expect(calls[0].url).toBe(
      'https://nextcloud.stotak.cz/remote.php/dav/files/stotak/ShishaApp/shisha-diary.deva1234.json',
    );
  });

  it('creates parent folder with MKCOL only when PUT returns 404 or 409', async () => {
    const calls: string[] = [];
    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
      const m = init?.method ?? 'GET';
      calls.push(m);
      if (m === 'PUT' && calls.length === 1) return new Response('Conflict', { status: 409 });
      return new Response('', { status: 201 });
    });
    vi.stubGlobal('fetch', fetchMock);

    const dav = new WebDavSyncProvider(cfg, { retryDelays: [1], deviceId: 'devA1234' });
    await dav.push(createInitialData(false));
    expect(calls).toEqual(['PUT', 'MKCOL', 'PUT']);
  });

  it('pulls and merges multiple device files + legacy file and uses ETag cache on subsequent polls', async () => {
    const now = Date.parse('2026-12-27T05:00:00Z');
    const base = createInitialData(false);
    const legacy: ShishaData = {
      ...base,
      tobaccos: [makeTobacco('t-legacy', 'Tangiers', 'Cane Mint', '2026-12-01T10:00:00Z')],
    };
    const devA: ShishaData = {
      ...base,
      tobaccos: [makeTobacco('t-a', 'Darkside', 'Supernova', '2026-12-27T04:00:00Z')],
      exportedAt: '2026-12-27T04:00:00Z',
    };
    const devB: ShishaData = {
      ...base,
      tobaccos: [makeTobacco('t-b', 'Blackburn', 'Tropical', '2026-12-27T04:30:00Z')],
      exportedAt: '2026-12-27T04:30:00Z',
    };

    const xml = propfindXml('/remote.php/dav/files/stotak/ShishaApp', [
      { name: 'shisha-diary.json', lastModified: 'Tue, 01 Dec 2026 10:00:00 GMT', etag: 'e-legacy' },
      { name: 'shisha-diary.deva.json', lastModified: 'Sun, 27 Dec 2026 04:00:00 GMT', etag: 'e-a' },
      { name: 'shisha-diary.devb.json', lastModified: 'Sun, 27 Dec 2026 04:30:00 GMT', etag: 'e-b' },
      { name: 'unrelated-notes.json', lastModified: 'Sun, 27 Dec 2026 04:30:00 GMT', etag: 'e-other' },
    ]);

    const gets: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        const m = init?.method ?? 'GET';
        if (m === 'PROPFIND') return new Response(xml, { status: 207 });
        gets.push(url);
        if (url.endsWith('/shisha-diary.json')) return new Response(JSON.stringify(legacy), { status: 200 });
        if (url.endsWith('/shisha-diary.deva.json')) return new Response(JSON.stringify(devA), { status: 200 });
        if (url.endsWith('/shisha-diary.devb.json')) return new Response(JSON.stringify(devB), { status: 200 });
        return new Response('Not found', { status: 404 });
      }),
    );

    const dav = new WebDavSyncProvider(cfg, { retryDelays: [1], deviceId: 'deva', now: () => now });
    const merged = await dav.pull();
    expect(merged?.tobaccos.map((t) => t.id).sort()).toEqual(['t-a', 't-b', 't-legacy']);
    expect(gets).toHaveLength(3);
    expect(dav.hasPendingCleanup()).toBe(false);

    // Second poll with same ETags skips all GETs
    const mergedAgain = await dav.pull();
    expect(mergedAgain?.tobaccos.map((t) => t.id).sort()).toEqual(['t-a', 't-b', 't-legacy']);
    expect(gets).toHaveLength(3);
  });

  it('merges 6-month+ orphaned peer file, pushes own file first, then trashes only the orphan', async () => {
    const now = Date.parse('2026-12-27T05:00:00Z');
    const oldDate = new Date(now - ORPHAN_MAX_AGE_MS - 5 * DAY_MS);
    const recentDate = new Date(now - 10 * DAY_MS);

    const base = createInitialData(false);
    const orphanData: ShishaData = {
      ...base,
      tobaccos: [makeTobacco('t-old', 'MustHave', 'Pinkman', oldDate.toISOString())],
      exportedAt: oldDate.toISOString(),
    };
    const activePeerData: ShishaData = {
      ...base,
      tobaccos: [makeTobacco('t-peer', 'Element', 'Water', recentDate.toISOString())],
      exportedAt: recentDate.toISOString(),
    };
    const legacyData: ShishaData = {
      ...base,
      tobaccos: [makeTobacco('t-legacy', 'Tangiers', 'Kosmik', oldDate.toISOString())],
      exportedAt: oldDate.toISOString(),
    };

    const xml = propfindXml('/remote.php/dav/files/stotak/ShishaApp', [
      { name: 'shisha-diary.json', lastModified: oldDate.toUTCString(), etag: 'e-legacy' },
      { name: 'shisha-diary.oldpeer.json', lastModified: oldDate.toUTCString(), etag: 'e-old' },
      { name: 'shisha-diary.activepeer.json', lastModified: recentDate.toUTCString(), etag: 'e-active' },
      { name: 'shisha-diary.own12345.json', lastModified: oldDate.toUTCString(), etag: 'e-own' },
    ]);

    const actions: string[] = [];
    let pushedBody: ShishaData | null = null;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        const m = init?.method ?? 'GET';
        const file = url.split('/').pop() ?? '';
        actions.push(`${m}:${file}`);
        if (m === 'PROPFIND') return new Response(xml, { status: 207 });
        if (m === 'GET') {
          if (file === 'shisha-diary.json') return new Response(JSON.stringify(legacyData), { status: 200 });
          if (file === 'shisha-diary.oldpeer.json') return new Response(JSON.stringify(orphanData), { status: 200 });
          if (file === 'shisha-diary.activepeer.json') return new Response(JSON.stringify(activePeerData), { status: 200 });
          if (file === 'shisha-diary.own12345.json') return new Response(JSON.stringify(base), { status: 200 });
        }
        if (m === 'PUT') {
          pushedBody = JSON.parse(String(init?.body)) as ShishaData;
          return new Response(null, { status: 204 });
        }
        if (m === 'DELETE') return new Response(null, { status: 204 });
        return new Response('Not found', { status: 404 });
      }),
    );

    const dav = new WebDavSyncProvider(cfg, { retryDelays: [1], deviceId: 'own12345', now: () => now });
    const remote = await dav.pull();
    expect(dav.hasPendingCleanup()).toBe(true);
    expect(remote?.tobaccos.map((t) => t.id).sort()).toEqual(['t-legacy', 't-old', 't-peer']);

    // Push merged state first, then cleanup
    await dav.push(forRemote(remote!));
    await dav.cleanup();

    expect((pushedBody as ShishaData | null)?.tobaccos.map((t) => t.id).sort()).toEqual([
      't-legacy',
      't-old',
      't-peer',
    ]);
    const putIdx = actions.indexOf('PUT:shisha-diary.own12345.json');
    const delIdx = actions.indexOf('DELETE:shisha-diary.oldpeer.json');
    expect(putIdx).toBeGreaterThan(-1);
    expect(delIdx).toBeGreaterThan(putIdx);
    // Active peer, own file, and legacy shisha-diary.json must NOT be deleted
    expect(actions.filter((a) => a.startsWith('DELETE:'))).toEqual(['DELETE:shisha-diary.oldpeer.json']);
  });

  it('does not delete orphaned peer file if PUT fails during runCloudSync', async () => {
    const oldDate = new Date(Date.now() - ORPHAN_MAX_AGE_MS - 30 * DAY_MS);
    const local = createInitialData(false);
    local.settings.syncProvider = 'webdav';
    local.settings.webdav = cfg;

    const orphanData: ShishaData = {
      ...createInitialData(false),
      tobaccos: [makeTobacco('t-old', 'MustHave', 'Pinkman', oldDate.toISOString())],
      exportedAt: oldDate.toISOString(),
    };
    const xml = propfindXml('/remote.php/dav/files/stotak/ShishaApp', [
      { name: 'shisha-diary.oldpeer.json', lastModified: oldDate.toUTCString(), etag: 'e-old' },
    ]);

    const methods: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, init?: RequestInit) => {
        const m = init?.method ?? 'GET';
        methods.push(m);
        if (m === 'PROPFIND') return new Response(xml, { status: 207 });
        if (m === 'GET') return new Response(JSON.stringify(orphanData), { status: 200 });
        if (m === 'PUT') return new Response('Server Error', { status: 500 });
        return new Response(null, { status: 204 });
      }),
    );

    await expect(runCloudSync(local, false)).rejects.toThrow(/WebDAV PUT failed/);
    expect(methods).not.toContain('DELETE');
  });

  it('falls back to single target file if server rejects PROPFIND with 405', async () => {
    const data = createInitialData(false);
    const urls: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        const m = init?.method ?? 'GET';
        urls.push(`${m}:${url.split('/').pop()}`);
        if (m === 'PROPFIND') return new Response('Not Allowed', { status: 405 });
        if (m === 'GET') return new Response(JSON.stringify(data), { status: 200 });
        return new Response(null, { status: 204 });
      }),
    );

    const dav = new WebDavSyncProvider(cfg, { retryDelays: [1], deviceId: 'deva' });
    const pulled = await dav.pull();
    expect(pulled).not.toBeNull();
    await dav.push(data);
    expect(urls).toEqual(['PROPFIND:', 'GET:shisha-diary.json', 'PUT:shisha-diary.json']);
  });
});

describe('sameRemoteDiary', () => {
  it('treats unchanged remote diary as equal regardless of entity array order', () => {
    const local = createInitialData(false);
    local.tobaccos = [
      makeTobacco('t-2', 'B', 'Two', '2026-12-27T01:00:00Z'),
      makeTobacco('t-1', 'A', 'One', '2026-12-27T01:00:00Z'),
    ];
    const remote = JSON.parse(JSON.stringify(forRemote(local))) as ShishaData;
    remote.tobaccos = [...remote.tobaccos].reverse();

    expect(sameRemoteDiary(local, remote)).toBe(true);

    const edited = { ...local, settings: { ...local.settings, authorName: 'Stotak' } };
    expect(sameRemoteDiary(edited, remote)).toBe(false);
  });
});
