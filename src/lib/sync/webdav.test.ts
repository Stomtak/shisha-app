// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createInitialData } from '../seed';
import { forRemote, sameRemoteDiary } from './engine';
import { WebDavSyncProvider } from './webdav';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('WebDavSyncProvider', () => {
  const cfg = {
    url: 'https://nextcloud.stotak.cz/remote.php/dav/files/stotak',
    username: 'stotak',
    password: 'pw',
    filePath: '/ShishaApp/shisha-diary.json',
  };

  it('retries 423 Locked responses on PUT and avoids MKCOL when folder exists', async () => {
    const calls: string[] = [];
    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
      calls.push(init?.method ?? 'GET');
      if (calls.length <= 2) return new Response('Locked', { status: 423, statusText: 'Locked' });
      return new Response(null, { status: 204 });
    });
    vi.stubGlobal('fetch', fetchMock);

    const dav = new WebDavSyncProvider(cfg, [1, 1, 1]);
    await dav.push(createInitialData(false));
    expect(calls).toEqual(['PUT', 'PUT', 'PUT']);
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

    const dav = new WebDavSyncProvider(cfg, [1]);
    await dav.push(createInitialData(false));
    expect(calls).toEqual(['PUT', 'MKCOL', 'PUT']);
  });
});

describe('sameRemoteDiary', () => {
  it('treats unchanged remote diary as equal so background polling skips PUT', () => {
    const local = createInitialData(false);
    const remote = JSON.parse(JSON.stringify(forRemote(local)));
    expect(sameRemoteDiary(local, remote)).toBe(true);

    const edited = { ...local, settings: { ...local.settings, authorName: 'Stotak' } };
    expect(sameRemoteDiary(edited, remote)).toBe(false);
  });
});
