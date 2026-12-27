import type { ShishaData, WebDavConfig } from '../../types/shisha';
import { photoFileName, photoIdOf } from './photos';
import type { CloudSyncProvider, PhotoStore } from './types';

function encodeBasicAuth(username: string, password: string): string {
  const bytes = new TextEncoder().encode(`${username}:${password}`);
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return `Basic ${btoa(binary)}`;
}

export function normalizeWebDavUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed.replace(/^\/+/, '')}`;
}

function joinDavUrl(baseUrl: string, filePath: string): string {
  const cleanBase = normalizeWebDavUrl(baseUrl).replace(/\/+$/, '');
  const cleanPath = filePath.startsWith('/') ? filePath : `/${filePath}`;
  return `${cleanBase}${cleanPath}`;
}

function getParentUrl(fullUrl: string): string | null {
  const idx = fullUrl.lastIndexOf('/');
  if (idx <= 8) return null;
  return fullUrl.slice(0, idx);
}

export class WebDavSyncProvider implements CloudSyncProvider {
  readonly id = 'webdav';
  private readonly config: WebDavConfig;

  constructor(config: WebDavConfig) {
    this.config = config;
  }

  private get headers(): Record<string, string> {
    const h: Record<string, string> = {};
    if (this.config.username || this.config.password) {
      h.Authorization = encodeBasicAuth(this.config.username, this.config.password);
    }
    return h;
  }

  private get targetUrl(): string {
    if (!this.config.url.trim()) {
      throw new Error('WebDAV / Nextcloud URL is required.');
    }
    return joinDavUrl(this.config.url.trim(), this.config.filePath.trim() || '/ShishaApp/shisha-diary.json');
  }

  /** /ShishaApp/shisha-diary.json keeps its photos in /ShishaApp/shisha-diary-photos/ */
  private get photoFolder(): string {
    return `${this.targetUrl.replace(/\.json$/i, '')}-photos`;
  }

  private async photoFetch(url: string, method: string, body?: Blob): Promise<Response> {
    let res: Response;
    try {
      res = await fetch(url, {
        method,
        headers: { ...this.headers, ...(method === 'PROPFIND' ? { Depth: '1' } : {}) },
        body,
        cache: 'no-store',
      });
    } catch {
      throw new Error(`The server did not allow ${method} for photos. Check its CORS settings.`);
    }
    if (!res.ok && res.status !== 404) throw new Error(`The server refused a photo (${res.status}).`);
    return res;
  }

  private folderMade = false;

  readonly photos: PhotoStore = {
    list: async () => {
      const found = new Map<string, { ref: string; savedAt: number }>();
      const res = await this.photoFetch(`${this.photoFolder}/`, 'PROPFIND');
      if (res.status === 404) return found;
      this.folderMade = true;
      const xml = new DOMParser().parseFromString(await res.text(), 'text/xml');
      for (const entry of xml.getElementsByTagNameNS('DAV:', 'response')) {
        const text = (tag: string) => entry.getElementsByTagNameNS('DAV:', tag)[0]?.textContent ?? '';
        const name = text('href').split('/').pop() ?? '';
        const id = photoIdOf(name);
        if (id) found.set(id, { ref: name, savedAt: Date.parse(text('getlastmodified')) });
      }
      return found;
    },
    upload: async (id, photo) => {
      if (!this.folderMade) {
        // Fails when it exists already, which is fine
        await fetch(this.photoFolder, { method: 'MKCOL', headers: this.headers }).catch(() => undefined);
        this.folderMade = true;
      }
      const res = await this.photoFetch(`${this.photoFolder}/${photoFileName(id, photo)}`, 'PUT', photo);
      if (!res.ok) throw new Error('The photo folder could not be created on the server.');
    },
    download: async (ref) => {
      const res = await this.photoFetch(`${this.photoFolder}/${ref}`, 'GET');
      if (!res.ok) throw new Error('A photo is no longer on the server.');
      return res.blob();
    },
    remove: async (ref) => {
      await this.photoFetch(`${this.photoFolder}/${ref}`, 'DELETE');
    },
  };

  async pull(): Promise<ShishaData | null> {
    try {
      const res = await fetch(this.targetUrl, {
        method: 'GET',
        headers: this.headers,
        cache: 'no-store',
      });
      if (res.status === 404) return null;
      if (!res.ok) {
        throw new Error(`WebDAV GET failed (${res.status} ${res.statusText})`);
      }
      return (await res.json()) as ShishaData;
    } catch (err) {
      if (err instanceof TypeError) {
        throw new Error(
          'WebDAV network/CORS error. Ensure your Nextcloud server allows CORS from this origin or use Local File Sync with the Nextcloud desktop client.',
        );
      }
      throw err;
    }
  }

  async push(data: ShishaData): Promise<void> {
    const url = this.targetUrl;
    const parent = getParentUrl(url);

    try {
      if (parent) {
        // Best-effort create parent folder; 405/301/409 means it already exists.
        await fetch(parent, { method: 'MKCOL', headers: this.headers }).catch(() => undefined);
      }
      const res = await fetch(url, {
        method: 'PUT',
        headers: {
          ...this.headers,
          'Content-Type': 'application/json; charset=utf-8',
        },
        body: JSON.stringify(data, null, 2),
      });
      if (!res.ok) {
        throw new Error(`WebDAV PUT failed (${res.status} ${res.statusText})`);
      }
    } catch (err) {
      if (err instanceof TypeError) {
        throw new Error(
          'WebDAV network/CORS error during upload. Check CORS headers on your WebDAV/Nextcloud server.',
        );
      }
      throw err;
    }
  }
}
