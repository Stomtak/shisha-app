import type { GoogleDriveConfig, ShishaData } from '../../types/shisha';
import { photoFileName, photoIdOf } from './photos';
import type { CloudSyncProvider, PhotoStore } from './types';

interface GoogleTokenResponse {
  access_token?: string;
  expires_in?: number;
  error?: string;
}

interface GoogleTokenClient {
  requestAccessToken: (overrideConfig?: { prompt?: string }) => void;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        oauth2?: {
          initTokenClient: (config: {
            client_id: string;
            scope: string;
            callback: (resp: GoogleTokenResponse) => void;
            error_callback?: (err: { type?: string }) => void;
          }) => GoogleTokenClient;
        };
      };
    };
  }
}

const GIS_SCRIPT_URL = 'https://accounts.google.com/gsi/client';
const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.appdata';

const SIGN_IN_LIMIT_MS = 3 * 60_000;
const REQUEST_LIMIT_MS = 60_000;
const TOKEN_STORAGE_KEY = 'shisha-gdrive-token-v1';

interface StoredGoogleToken {
  clientId: string;
  token: string;
  expiresAt: number;
}

let cachedToken: StoredGoogleToken | null = null;
let gisLoadedPromise: Promise<void> | null = null;

function readStoredToken(clientId: string): StoredGoogleToken | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(TOKEN_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredGoogleToken> | null;
    if (
      !parsed ||
      parsed.clientId !== clientId ||
      typeof parsed.token !== 'string' ||
      !parsed.token ||
      typeof parsed.expiresAt !== 'number'
    ) {
      return null;
    }
    if (Date.now() >= parsed.expiresAt - 30_000) return null;
    return { clientId: parsed.clientId, token: parsed.token, expiresAt: parsed.expiresAt };
  } catch {
    return null;
  }
}

function saveStoredToken(entry: StoredGoogleToken | null): void {
  try {
    if (typeof localStorage === 'undefined') return;
    if (entry) localStorage.setItem(TOKEN_STORAGE_KEY, JSON.stringify(entry));
    else localStorage.removeItem(TOKEN_STORAGE_KEY);
  } catch {
    // Storage blocked: in-memory token still works for this tab
  }
}

function getValidToken(clientId: string): StoredGoogleToken | null {
  const id = cleanClientId(clientId);
  if (!id) return null;
  if (cachedToken && cachedToken.clientId === id && Date.now() < cachedToken.expiresAt - 30_000) {
    return cachedToken;
  }
  const stored = readStoredToken(id);
  if (stored) {
    cachedToken = stored;
    return stored;
  }
  return null;
}

/** Remaining valid time (ms) for a persisted Google sign-in token, or 0 if signed out / expired. */
export function googleTokenRemainingMs(clientId: string): number {
  const valid = getValidToken(clientId);
  return valid ? Math.max(0, valid.expiresAt - Date.now()) : 0;
}

function loadGisScript(): Promise<void> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Google Drive sync requires a browser environment.'));
  }
  if (window.google?.accounts?.oauth2) return Promise.resolve();
  if (gisLoadedPromise) return gisLoadedPromise;

  gisLoadedPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = GIS_SCRIPT_URL;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => {
      gisLoadedPromise = null; // so the next try loads it again
      script.remove();
      reject(new Error('Google sign-in could not be loaded. Check the connection or your ad blocker.'));
    };
    document.head.appendChild(script);
  });
  return gisLoadedPromise;
}

/**
 * Finds the Client ID in pasted text. Chat apps turn it into a link and phone keyboards add
 * spaces or capitals, and Google then doesn't know the client. Empty when there is none.
 */
export function cleanClientId(text: string): string {
  const plain = text.replace(/[^\x21-\x7e]/g, '').toLowerCase();
  return plain.match(/\d+(-[a-z0-9]+)?\.apps\.googleusercontent\.com/)?.[0] ?? '';
}

// Public by design. Google only accepts it from the addresses registered for it, so an app
// hosted elsewhere needs its own.
const BUILT_IN = {
  host: 'tabak.stotak.cz',
  clientId: '757980199489-ilftnlaoca3pvi80bdfvjv8qvo1l1pef.apps.googleusercontent.com',
};

/** The Client ID that comes with the app, or empty where Google would refuse it. */
export function builtInClientId(host = window.location.hostname, dev = import.meta.env.DEV): string {
  return host === BUILT_IN.host || (dev && host === 'localhost') ? BUILT_IN.clientId : '';
}

/** What to tell the user when Google's window ends without an answer. */
export function signInProblem(type?: string): string {
  switch (type) {
    case 'popup_failed_to_open':
      return 'The browser blocked the Google window. Allow pop-ups for this page and press Sync Now again.';
    case 'popup_closed':
      return 'The Google window was closed before the sign-in finished. Press Sync Now to try again.';
    default:
      return 'Google sign-in did not finish. Press Sync Now to try again.';
  }
}

async function driveFetch(what: string, url: string, init: RequestInit): Promise<Response> {
  let res: Response;
  try {
    res = await fetch(url, { ...init, signal: AbortSignal.timeout(REQUEST_LIMIT_MS) });
  } catch {
    throw new Error('Google Drive did not answer. Check your connection and try again.');
  }
  if (res.ok) return res;
  if (res.status === 401) {
    clearGoogleToken();
    throw new Error('Google access has run out. Press Sync Now to sign in again.');
  }
  if (res.status === 403) {
    clearGoogleToken();
    throw new Error(
      'Google Drive refused access (403). Check that the Google Drive API is enabled in your project and that you allowed access when signing in.',
    );
  }
  throw new Error(`Google Drive ${what} failed (${res.status})`);
}

export async function requestGoogleAccessToken(
  clientId: string,
  interactive = true,
): Promise<string> {
  const id = cleanClientId(clientId);
  if (!id) {
    throw new Error('This is not a Google Client ID. It ends with .apps.googleusercontent.com.');
  }
  const valid = getValidToken(id);
  if (valid) {
    return valid.token;
  }
  // Without a click the browser blocks Google's window, so automatic sync doesn't open it
  if (!interactive) {
    throw new Error('Google needs you to sign in. Press Sync Now.');
  }

  await loadGisScript();
  const oauth2 = window.google?.accounts?.oauth2;
  if (!oauth2) {
    throw new Error('Google OAuth2 client unavailable.');
  }

  return new Promise((resolve, reject) => {
    // A sign-in finished after this still stores the token for the next try
    const limit = window.setTimeout(() => reject(new Error(signInProblem())), SIGN_IN_LIMIT_MS);
    const client = oauth2.initTokenClient({
      client_id: id,
      scope: DRIVE_SCOPE,
      error_callback: (err) => {
        window.clearTimeout(limit);
        reject(new Error(signInProblem(err?.type)));
      },
      callback: (resp) => {
        window.clearTimeout(limit);
        if (resp.error || !resp.access_token) {
          reject(new Error(resp.error ? `Google OAuth error: ${resp.error}` : 'No access token returned.'));
          return;
        }
        cachedToken = {
          clientId: id,
          token: resp.access_token,
          expiresAt: Date.now() + (resp.expires_in ?? 3600) * 1000,
        };
        saveStoredToken(cachedToken);
        resolve(resp.access_token);
      },
    });
    client.requestAccessToken({ prompt: '' });
  });
}

export function clearGoogleToken(): void {
  cachedToken = null;
  saveStoredToken(null);
}

export class GoogleDriveSyncProvider implements CloudSyncProvider {
  readonly id = 'gdrive';
  private readonly config: GoogleDriveConfig;
  private readonly interactive: boolean;
  private fileId: string | null = null;

  constructor(config: GoogleDriveConfig, interactive = true) {
    this.config = config;
    this.interactive = interactive;
  }

  private get fileName(): string {
    return this.config.fileName.trim() || 'shisha-diary.json';
  }

  private async findFileId(token: string): Promise<string | null> {
    if (this.fileId) return this.fileId;
    const q = encodeURIComponent(`name='${this.fileName.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}' and trashed=false`);
    const res = await driveFetch(
      'list',
      `https://www.googleapis.com/drive/v3/files?spaces=appDataFolder&q=${q}&fields=files(id,name,modifiedTime)`,
      { headers: { Authorization: `Bearer ${token}` } },
    );
    const json = (await res.json()) as { files?: Array<{ id: string }> };
    this.fileId = json.files?.[0]?.id ?? null;
    return this.fileId;
  }

  private async headers(): Promise<Record<string, string>> {
    const token = await requestGoogleAccessToken(this.config.clientId, this.interactive);
    return { Authorization: `Bearer ${token}` };
  }

  /** Each photo is its own file in the same hidden folder, named after the diary it belongs to. */
  readonly photos: PhotoStore = {
    list: async () => {
      const prefix = `${this.fileName}.photo.`;
      const found = new Map<string, { ref: string; savedAt: number }>();
      let page = '';
      do {
        const res = await driveFetch(
          'photo list',
          `https://www.googleapis.com/drive/v3/files?spaces=appDataFolder&pageSize=1000&fields=nextPageToken,files(id,name,createdTime)${page && `&pageToken=${encodeURIComponent(page)}`}`,
          { headers: await this.headers() },
        );
        const json = (await res.json()) as {
          nextPageToken?: string;
          files?: Array<{ id: string; name: string; createdTime: string }>;
        };
        for (const file of json.files ?? []) {
          const id = file.name.startsWith(prefix) && photoIdOf(file.name.slice(prefix.length));
          if (id) found.set(id, { ref: file.id, savedAt: Date.parse(file.createdTime) });
        }
        page = json.nextPageToken ?? '';
      } while (page);
      return found;
    },
    upload: async (id, photo) => {
      const boundary = `shisha_photo_${id}`;
      const metadata = JSON.stringify({
        name: `${this.fileName}.photo.${photoFileName(id, photo)}`,
        parents: ['appDataFolder'],
      });
      await driveFetch(
        'photo upload',
        'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id',
        {
          method: 'POST',
          headers: {
            ...(await this.headers()),
            'Content-Type': `multipart/related; boundary=${boundary}`,
          },
          body: new Blob([
            `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadata}\r\n`,
            `--${boundary}\r\nContent-Type: ${photo.type}\r\n\r\n`,
            photo,
            `\r\n--${boundary}--`,
          ]),
        },
      );
    },
    download: async (ref) => {
      const url = `https://www.googleapis.com/drive/v3/files/${ref}?alt=media`;
      return (await driveFetch('photo download', url, { headers: await this.headers() })).blob();
    },
    remove: async (ref) => {
      await driveFetch('photo removal', `https://www.googleapis.com/drive/v3/files/${ref}`, {
        method: 'DELETE',
        headers: await this.headers(),
      });
    },
  };

  async pull(): Promise<ShishaData | null> {
    const token = await requestGoogleAccessToken(this.config.clientId, this.interactive);
    const id = await this.findFileId(token);
    if (!id) return null;

    const res = await driveFetch('download', `https://www.googleapis.com/drive/v3/files/${id}?alt=media`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    return (await res.json()) as ShishaData;
  }

  async push(data: ShishaData): Promise<void> {
    const token = await requestGoogleAccessToken(this.config.clientId, this.interactive);
    const existingId = await this.findFileId(token);
    const body = JSON.stringify(data, null, 2);

    if (existingId) {
      await driveFetch(
        'update',
        `https://www.googleapis.com/upload/drive/v3/files/${existingId}?uploadType=media`,
        {
          method: 'PATCH',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json; charset=utf-8',
          },
          body,
        },
      );
      return;
    }

    const boundary = 'shisha_diary_boundary_' + Date.now();
    const metadata = JSON.stringify({
      name: this.fileName,
      parents: ['appDataFolder'],
    });
    const multipart = [
      `--${boundary}`,
      'Content-Type: application/json; charset=UTF-8',
      '',
      metadata,
      `--${boundary}`,
      'Content-Type: application/json; charset=UTF-8',
      '',
      body,
      `--${boundary}--`,
    ].join('\r\n');

    const res = await driveFetch(
      'create',
      'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id',
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': `multipart/related; boundary=${boundary}`,
        },
        body: multipart,
      },
    );
    const created = (await res.json()) as { id?: string };
    this.fileId = created.id ?? null;
  }
}
