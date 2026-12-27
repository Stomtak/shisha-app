// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { builtInClientId, cleanClientId, clearGoogleToken, GoogleDriveSyncProvider, googleTokenRemainingMs, requestGoogleAccessToken } from './gdrive';

type Config = {
  callback: (r: { access_token?: string; expires_in?: number; error?: string }) => void;
  error_callback?: (e: { type?: string }) => void;
};

const ID = '123456-abc9def.apps.googleusercontent.com';
const opened = vi.fn();
/** Stands in for Google's window; `answer` is what happens in it. */
function google(answer: (c: Config) => void) {
  vi.stubGlobal('window', {
    setTimeout: (f: () => void, ms: number) => setTimeout(f, ms),
    clearTimeout: (id: ReturnType<typeof setTimeout>) => clearTimeout(id),
    google: {
      accounts: {
        oauth2: {
          initTokenClient: (c: Config) => ({
            requestAccessToken: () => {
              opened();
              answer(c);
            },
          }),
        },
      },
    },
  });
}

beforeEach(() => {
  clearGoogleToken();
  opened.mockClear();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('Google sign-in', () => {
  it('ends with an explanation when the window is blocked or closed', async () => {
    google((c) => c.error_callback?.({ type: 'popup_failed_to_open' }));
    await expect(requestGoogleAccessToken(ID)).rejects.toThrow(/blocked/);
    google((c) => c.error_callback?.({ type: 'popup_closed' }));
    await expect(requestGoogleAccessToken(ID)).rejects.toThrow(/closed/);
  });

  it('gives up when Google never answers, but keeps a late sign-in', async () => {
    vi.useFakeTimers();
    let late: Config | undefined;
    google((c) => (late = c));
    const failed = expect(requestGoogleAccessToken(ID)).rejects.toThrow(/did not finish/);
    await vi.advanceTimersByTimeAsync(3 * 60_000);
    await failed;
    late?.callback({ access_token: 'late', expires_in: 3600 });
    await expect(requestGoogleAccessToken(ID, false)).resolves.toBe('late');
  });

  it('automatic sync never opens the window', async () => {
    google((c) => c.callback({ access_token: 'x' }));
    await expect(requestGoogleAccessToken(ID, false)).rejects.toThrow(/Sync Now/);
    expect(opened).not.toHaveBeenCalled();
  });

  it('explains a refused Drive request and asks to sign in again next time', async () => {
    google((c) => c.callback({ access_token: 'x', expires_in: 3600 }));
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 403 })));
    const drive = new GoogleDriveSyncProvider({ clientId: ID, fileName: 'a.json' });
    await expect(drive.pull()).rejects.toThrow(/Drive API is enabled/);
    await expect(drive.pull()).rejects.toThrow(/Drive API is enabled/);
    expect(opened).toHaveBeenCalledTimes(2);
  });

  it('persists the token in localStorage across tab reloads and clears it on sign out', async () => {
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => store.set(k, v),
      removeItem: (k: string) => store.delete(k),
    });
    google((c) => c.callback({ access_token: 'saved-tok', expires_in: 3600 }));
    await expect(requestGoogleAccessToken(ID, true)).resolves.toBe('saved-tok');
    expect(store.size).toBe(1);
    expect(googleTokenRemainingMs(ID)).toBeGreaterThan(3500_000);

    // Simulate a new tab by reading the same localStorage without reopening Google's window
    const savedRaw = [...store.entries()];
    clearGoogleToken();
    for (const [k, v] of savedRaw) store.set(k, v);
    await expect(requestGoogleAccessToken(ID, false)).resolves.toBe('saved-tok');
    expect(opened).toHaveBeenCalledTimes(1);

    // Sign out removes persisted token
    clearGoogleToken();
    expect(store.size).toBe(0);
    expect(googleTokenRemainingMs(ID)).toBe(0);
  });
});

describe('cleanClientId', () => {
  it('reads the ID the way phones and chat apps change it', () => {
    for (const text of [
      ID,
      ` ${ID}\n`,
      `http://${ID}/`,
      `https://${ID}`,
      '123456-abc9def.apps. googleusercontent.com',
      '123456-Abc9def.Apps.googleusercontent.com',
      `123456-abc\u200b9def.apps.googleusercontent.com`,
      `Client ID: ${ID}`,
    ])
      expect(cleanClientId(text)).toBe(ID);
  });

  it('refuses a secret or a cut-off ID', () => {
    for (const text of ['', 'GOCSPX-abcdef', '123456-abc9def', '123456-abc9def.apps.google'])
      expect(cleanClientId(text)).toBe('');
  });
});

describe('builtInClientId', () => {
  it('is only used where Google accepts it', () => {
    const id = builtInClientId('tabak.stotak.cz', false);
    expect(cleanClientId(id)).toBe(id);
    expect(builtInClientId('localhost', true)).toBe(id);
    for (const host of ['localhost', 'example.com', 'tabak.stotak.cz.example.com', '10.0.81.152'])
      expect(builtInClientId(host, false)).toBe('');
  });
});
