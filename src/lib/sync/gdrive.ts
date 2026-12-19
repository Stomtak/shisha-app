import type { GoogleDriveConfig, ShishaData } from '../../types/shisha';
import type { CloudSyncProvider } from './types';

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
          }) => GoogleTokenClient;
        };
      };
    };
  }
}

const GIS_SCRIPT_URL = 'https://accounts.google.com/gsi/client';
const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.appdata';

let cachedToken: { token: string; expiresAt: number } | null = null;
let gisLoadedPromise: Promise<void> | null = null;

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
    script.onerror = () => reject(new Error('Failed to load Google Identity Services script.'));
    document.head.appendChild(script);
  });
  return gisLoadedPromise;
}

export async function requestGoogleAccessToken(
  clientId: string,
  interactive = true,
): Promise<string> {
  if (!clientId.trim()) {
    throw new Error('Google OAuth Client ID is required.');
  }
  if (cachedToken && Date.now() < cachedToken.expiresAt - 30_000) {
    return cachedToken.token;
  }

  await loadGisScript();
  const oauth2 = window.google?.accounts?.oauth2;
  if (!oauth2) {
    throw new Error('Google OAuth2 client unavailable.');
  }

  return new Promise((resolve, reject) => {
    const client = oauth2.initTokenClient({
      client_id: clientId.trim(),
      scope: DRIVE_SCOPE,
      callback: (resp) => {
        if (resp.error || !resp.access_token) {
          reject(new Error(resp.error ? `Google OAuth error: ${resp.error}` : 'No access token returned.'));
          return;
        }
        cachedToken = {
          token: resp.access_token,
          expiresAt: Date.now() + (resp.expires_in ?? 3600) * 1000,
        };
        resolve(resp.access_token);
      },
    });
    client.requestAccessToken({ prompt: interactive ? '' : 'none' });
  });
}

export function clearGoogleToken(): void {
  cachedToken = null;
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
    const q = encodeURIComponent(`name='${this.fileName.replace(/'/g, "\\'")}' and trashed=false`);
    const res = await fetch(
      `https://www.googleapis.com/drive/v3/files?spaces=appDataFolder&q=${q}&fields=files(id,name,modifiedTime)`,
      { headers: { Authorization: `Bearer ${token}` } },
    );
    if (!res.ok) {
      throw new Error(`Google Drive list failed (${res.status})`);
    }
    const json = (await res.json()) as { files?: Array<{ id: string }> };
    this.fileId = json.files?.[0]?.id ?? null;
    return this.fileId;
  }

  async pull(): Promise<ShishaData | null> {
    const token = await requestGoogleAccessToken(this.config.clientId, this.interactive);
    const id = await this.findFileId(token);
    if (!id) return null;

    const res = await fetch(`https://www.googleapis.com/drive/v3/files/${id}?alt=media`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) {
      throw new Error(`Google Drive download failed (${res.status})`);
    }
    return (await res.json()) as ShishaData;
  }

  async push(data: ShishaData): Promise<void> {
    const token = await requestGoogleAccessToken(this.config.clientId, this.interactive);
    const existingId = await this.findFileId(token);
    const body = JSON.stringify(data, null, 2);

    if (existingId) {
      const res = await fetch(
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
      if (!res.ok) {
        throw new Error(`Google Drive update failed (${res.status})`);
      }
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

    const res = await fetch(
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
    if (!res.ok) {
      throw new Error(`Google Drive create failed (${res.status})`);
    }
    const created = (await res.json()) as { id?: string };
    this.fileId = created.id ?? null;
  }
}
