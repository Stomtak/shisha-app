// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearGoogleToken, GoogleDriveSyncProvider, requestGoogleAccessToken } from './gdrive';

type Config = {
  callback: (r: { access_token?: string; expires_in?: number; error?: string }) => void;
  error_callback?: (e: { type?: string }) => void;
};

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
    await expect(requestGoogleAccessToken('id')).rejects.toThrow(/blocked/);
    google((c) => c.error_callback?.({ type: 'popup_closed' }));
    await expect(requestGoogleAccessToken('id')).rejects.toThrow(/closed/);
  });

  it('gives up when Google never answers, but keeps a late sign-in', async () => {
    vi.useFakeTimers();
    let late: Config | undefined;
    google((c) => (late = c));
    const failed = expect(requestGoogleAccessToken('id')).rejects.toThrow(/did not finish/);
    await vi.advanceTimersByTimeAsync(3 * 60_000);
    await failed;
    late?.callback({ access_token: 'late', expires_in: 3600 });
    await expect(requestGoogleAccessToken('id', false)).resolves.toBe('late');
  });

  it('automatic sync never opens the window', async () => {
    google((c) => c.callback({ access_token: 'x' }));
    await expect(requestGoogleAccessToken('id', false)).rejects.toThrow(/Sync Now/);
    expect(opened).not.toHaveBeenCalled();
  });

  it('explains a refused Drive request and asks to sign in again next time', async () => {
    google((c) => c.callback({ access_token: 'x', expires_in: 3600 }));
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 403 })));
    const drive = new GoogleDriveSyncProvider({ clientId: 'id', fileName: 'a.json' });
    await expect(drive.pull()).rejects.toThrow(/Drive API is enabled/);
    await expect(drive.pull()).rejects.toThrow(/Drive API is enabled/);
    expect(opened).toHaveBeenCalledTimes(2);
  });
});
