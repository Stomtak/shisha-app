import type { ShishaData, WebDavConfig } from '../../types/shisha';
import { mergeShishaData, normalizeData } from '../storage';
import { photoFileName, photoIdOf } from './photos';
import type { CloudSyncProvider, PhotoStore } from './types';

const LEGACY_WEBDAV_DEVICE_KEY = 'shisha-device-id-v1';
const SHARED_DEVICE_KEY = 'shisha-device-id';
const DEVICE_ID_RE = /^[a-z0-9]{4,32}$/i;

/** Peer device files untouched for 180 days (~6 months) are merged and trashed. */
export const ORPHAN_MAX_AGE_MS = 180 * 24 * 60 * 60 * 1000;

let fallbackDeviceId: string | null = null;

function generateDeviceId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID().replace(/-/g, '').slice(0, 8).toLowerCase();
  }
  return Math.random().toString(36).slice(2, 10).padEnd(8, '0');
}

/** Persistent per-browser identifier used to give each device its own WebDAV sync file. */
export function getWebDavDeviceId(): string {
  try {
    if (typeof localStorage !== 'undefined') {
      for (const key of [LEGACY_WEBDAV_DEVICE_KEY, SHARED_DEVICE_KEY]) {
        const existing = localStorage.getItem(key)?.trim();
        if (existing && DEVICE_ID_RE.test(existing)) return existing.toLowerCase();
      }
      const created = generateDeviceId();
      localStorage.setItem(SHARED_DEVICE_KEY, created);
      return created;
    }
  } catch {
    // Ignore storage access errors (private mode / quota)
  }
  if (!fallbackDeviceId) fallbackDeviceId = generateDeviceId();
  return fallbackDeviceId;
}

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

function splitTargetUrl(targetUrl: string): { parentUrl: string | null; fileName: string; baseStem: string } {
  const clean = targetUrl.replace(/\/+$/, '');
  const idx = clean.lastIndexOf('/');
  const parentUrl = idx > 8 ? clean.slice(0, idx) : null;
  const fileName = idx > 8 ? clean.slice(idx + 1) : 'shisha-diary.json';
  const baseStem = fileName.replace(/\.json$/i, '') || 'shisha-diary';
  return { parentUrl, fileName, baseStem };
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function decodeXmlEntities(s: string): string {
  return s
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

function cleanEtag(raw: string | null | undefined): string {
  if (!raw) return '';
  return decodeXmlEntities(raw).trim().replace(/^W\//i, '').replace(/^"+|"+$/g, '');
}

function decodeSegment(seg: string): string {
  try {
    return decodeURIComponent(seg);
  } catch {
    return seg;
  }
}

export interface DavPropEntry {
  href: string;
  name: string;
  isCollection: boolean;
  lastModifiedMs: number;
  etag: string;
}

/** Parses WebDAV PROPFIND multistatus XML in both browser (DOMParser) and Node runtimes. */
export function parsePropfindEntries(xmlText: string): DavPropEntry[] {
  const entries: DavPropEntry[] = [];
  if (typeof DOMParser !== 'undefined') {
    const xml = new DOMParser().parseFromString(xmlText, 'text/xml');
    for (const node of xml.getElementsByTagNameNS('DAV:', 'response')) {
      const text = (tag: string) => node.getElementsByTagNameNS('DAV:', tag)[0]?.textContent?.trim() ?? '';
      const href = text('href');
      if (!href) continue;
      const isCollection =
        href.endsWith('/') || node.getElementsByTagNameNS('DAV:', 'collection').length > 0;
      const cleanHref = href.replace(/\/+$/, '');
      const name = decodeSegment(cleanHref.split('/').pop() ?? '');
      const lm = Date.parse(text('getlastmodified'));
      entries.push({
        href,
        name,
        isCollection,
        lastModifiedMs: Number.isFinite(lm) ? lm : 0,
        etag: cleanEtag(text('getetag')),
      });
    }
    return entries;
  }

  const responseRe = /<(?:[a-z0-9_-]+:)?response\b[^>]*>([\s\S]*?)<\/(?:[a-z0-9_-]+:)?response>/gi;
  const tagText = (block: string, tag: string): string => {
    const m = block.match(
      new RegExp(`<(?:[a-z0-9_-]+:)?${tag}\\b[^>]*>([\\s\\S]*?)<\\/(?:[a-z0-9_-]+:)?${tag}>`, 'i'),
    );
    return m ? decodeXmlEntities(m[1]).trim() : '';
  };

  for (const match of xmlText.matchAll(responseRe)) {
    const block = match[1];
    const href = tagText(block, 'href');
    if (!href) continue;
    const isCollection =
      href.endsWith('/') || /<(?:[a-z0-9_-]+:)?collection\b/i.test(block);
    const cleanHref = href.replace(/\/+$/, '');
    const name = decodeSegment(cleanHref.split('/').pop() ?? '');
    const lm = Date.parse(tagText(block, 'getlastmodified'));
    entries.push({
      href,
      name,
      isCollection,
      lastModifiedMs: Number.isFinite(lm) ? lm : 0,
      etag: cleanEtag(tagText(block, 'getetag')),
    });
  }
  return entries;
}

const LOCK_RETRY_DELAYS_MS = [350, 750, 1500, 2500];

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Retries Nextcloud transactional file locks (423 Locked) and transient 503s with jittered backoff. */
async function fetchWithLockRetry(
  url: string,
  init: RequestInit,
  delays = LOCK_RETRY_DELAYS_MS,
): Promise<Response> {
  let res = await fetch(url, init);
  for (let i = 0; i < delays.length && (res.status === 423 || res.status === 503); i++) {
    const jitter = Math.round(Math.random() * 150);
    await wait(delays[i] + jitter);
    res = await fetch(url, init);
  }
  return res;
}

/** In-memory ETag cache so unchanged peer device files are not re-downloaded on every poll. */
const fileCache = new Map<string, { etag: string; data: ShishaData }>();

export function clearWebDavCache(): void {
  fileCache.clear();
}

export interface WebDavOptions {
  retryDelays?: number[];
  deviceId?: string;
  now?: () => number;
  orphanMaxAgeMs?: number;
}

export class WebDavSyncProvider implements CloudSyncProvider {
  readonly id = 'webdav';
  private readonly config: WebDavConfig;
  private readonly retryDelays: number[];
  private readonly deviceId: string;
  private readonly now: () => number;
  private readonly orphanMaxAgeMs: number;
  private singleFileFallback = false;
  private pendingOrphans: string[] = [];

  constructor(config: WebDavConfig, options: WebDavOptions | number[] = {}) {
    this.config = config;
    const opts: WebDavOptions = Array.isArray(options) ? { retryDelays: options } : options;
    this.retryDelays = opts.retryDelays ?? LOCK_RETRY_DELAYS_MS;
    this.deviceId = (opts.deviceId ?? getWebDavDeviceId()).toLowerCase();
    this.now = opts.now ?? (() => Date.now());
    this.orphanMaxAgeMs = opts.orphanMaxAgeMs ?? ORPHAN_MAX_AGE_MS;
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

  /** Per-device diary file next to targetUrl, e.g. /ShishaApp/shisha-diary.a1b2c3d4.json */
  get ownFileUrl(): string {
    const { parentUrl, baseStem } = splitTargetUrl(this.targetUrl);
    if (!parentUrl) return this.targetUrl;
    return `${parentUrl}/${baseStem}.${this.deviceId}.json`;
  }

  /** /ShishaApp/shisha-diary.json keeps its photos in /ShishaApp/shisha-diary-photos/ */
  private get photoFolder(): string {
    return `${this.targetUrl.replace(/\.json$/i, '')}-photos`;
  }

  private async photoFetch(url: string, method: string, body?: Blob): Promise<Response> {
    let res: Response;
    try {
      res = await fetchWithLockRetry(
        url,
        {
          method,
          headers: { ...this.headers, ...(method === 'PROPFIND' ? { Depth: '1' } : {}) },
          body,
          cache: 'no-store',
        },
        this.retryDelays,
      );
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
      for (const entry of parsePropfindEntries(await res.text())) {
        if (entry.isCollection) continue;
        const id = photoIdOf(entry.name);
        if (id) found.set(id, { ref: entry.name, savedAt: entry.lastModifiedMs });
      }
      return found;
    },
    upload: async (id, photo) => {
      if (!this.folderMade) {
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

  private async fetchSingleFile(url: string): Promise<ShishaData | null> {
    const res = await fetchWithLockRetry(
      url,
      {
        method: 'GET',
        headers: this.headers,
        cache: 'no-store',
      },
      this.retryDelays,
    );
    if (res.status === 404) return null;
    if (!res.ok) {
      throw new Error(`WebDAV GET failed (${res.status} ${res.statusText})`);
    }
    return (await res.json()) as ShishaData;
  }

  async pull(): Promise<ShishaData | null> {
    this.pendingOrphans = [];
    const target = this.targetUrl;
    const { parentUrl, fileName, baseStem } = splitTargetUrl(target);

    if (!parentUrl) {
      this.singleFileFallback = true;
      return this.pullSingleFallback(target);
    }

    let entries: DavPropEntry[];
    try {
      const res = await fetchWithLockRetry(
        `${parentUrl}/`,
        {
          method: 'PROPFIND',
          headers: { ...this.headers, Depth: '1' },
          cache: 'no-store',
        },
        this.retryDelays,
      );
      if (res.status === 404) return null;
      if (res.status === 405 || res.status === 501) {
        this.singleFileFallback = true;
        return this.pullSingleFallback(target);
      }
      if (!res.ok) {
        throw new Error(`WebDAV PROPFIND failed (${res.status} ${res.statusText})`);
      }
      entries = parsePropfindEntries(await res.text());
    } catch (err) {
      if (err instanceof TypeError) {
        throw new Error(
          'WebDAV network/CORS error. Ensure your Nextcloud server allows CORS from this origin or use Local File Sync with the Nextcloud desktop client.',
        );
      }
      throw err;
    }

    const deviceFileRe = new RegExp(`^${escapeRegExp(baseStem)}\\.([a-z0-9-]+)\\.json$`, 'i');
    const matched: Array<{
      url: string;
      entry: DavPropEntry;
      isOwn: boolean;
      isLegacy: boolean;
    }> = [];

    for (const entry of entries) {
      if (entry.isCollection || !entry.name) continue;
      if (entry.name === fileName) {
        matched.push({
          url: `${parentUrl}/${encodeURIComponent(entry.name)}`,
          entry,
          isOwn: false,
          isLegacy: true,
        });
        continue;
      }
      const m = entry.name.match(deviceFileRe);
      if (m) {
        matched.push({
          url: `${parentUrl}/${encodeURIComponent(entry.name)}`,
          entry,
          isOwn: m[1].toLowerCase() === this.deviceId,
          isLegacy: false,
        });
      }
    }

    if (matched.length === 0) return null;

    // Sort oldest-first so newer files win any equal-timestamp ties during folding
    matched.sort((a, b) => a.entry.lastModifiedMs - b.entry.lastModifiedMs);

    const loaded: Array<{ data: ShishaData; item: (typeof matched)[number] }> = [];
    for (const item of matched) {
      const cached = item.entry.etag ? fileCache.get(item.url) : undefined;
      if (cached && cached.etag === item.entry.etag) {
        loaded.push({ data: cached.data, item });
        continue;
      }
      try {
        const data = await this.fetchSingleFile(item.url);
        if (!data) continue;
        if (item.entry.etag) fileCache.set(item.url, { etag: item.entry.etag, data });
        loaded.push({ data, item });
      } catch (err) {
        if (err instanceof TypeError) {
          throw new Error(
            'WebDAV network/CORS error. Ensure your Nextcloud server allows CORS from this origin or use Local File Sync with the Nextcloud desktop client.',
          );
        }
        // Only abort if the failed file is the sole file; otherwise skip broken peer without trashing it
        if (matched.length === 1) throw err;
      }
    }

    if (loaded.length === 0) return null;

    const nowMs = this.now();
    for (const { data, item } of loaded) {
      if (item.isOwn || item.isLegacy) continue;
      const exportedMs = data.exportedAt ? Date.parse(data.exportedAt) : 0;
      const latestMs = Math.max(
        item.entry.lastModifiedMs || 0,
        Number.isFinite(exportedMs) ? exportedMs : 0,
      );
      if (latestMs > 0 && nowMs - latestMs >= this.orphanMaxAgeMs) {
        this.pendingOrphans.push(item.url);
      }
    }

    if (loaded.length === 1) return loaded[0].data;

    let combined = normalizeData(loaded[0].data);
    for (let i = 1; i < loaded.length; i++) {
      combined = mergeShishaData(combined, loaded[i].data);
    }
    return combined;
  }

  private async pullSingleFallback(url: string): Promise<ShishaData | null> {
    try {
      return await this.fetchSingleFile(url);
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
    const url = this.singleFileFallback ? this.targetUrl : this.ownFileUrl;
    const { parentUrl } = splitTargetUrl(url);
    const init: RequestInit = {
      method: 'PUT',
      headers: {
        ...this.headers,
        'Content-Type': 'application/json; charset=utf-8',
      },
      body: JSON.stringify(data, null, 2),
    };

    try {
      let res = await fetchWithLockRetry(url, init, this.retryDelays);
      // Only create parent folder when missing (404/409); avoids extra directory locks on every write
      if ((res.status === 404 || res.status === 409) && parentUrl) {
        await fetch(parentUrl, { method: 'MKCOL', headers: this.headers }).catch(() => undefined);
        res = await fetchWithLockRetry(url, init, this.retryDelays);
      }
      if (!res.ok) {
        throw new Error(`WebDAV PUT failed (${res.status} ${res.statusText})`);
      }
      const etag = cleanEtag(res.headers.get('etag'));
      if (etag) {
        fileCache.set(url, { etag, data });
      } else {
        fileCache.delete(url);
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

  hasPendingCleanup(): boolean {
    return this.pendingOrphans.length > 0;
  }

  async cleanup(): Promise<void> {
    if (this.pendingOrphans.length === 0) return;
    const urls = [...this.pendingOrphans];
    this.pendingOrphans = [];
    for (const url of urls) {
      try {
        const res = await fetchWithLockRetry(
          url,
          { method: 'DELETE', headers: this.headers },
          this.retryDelays,
        );
        if (res.ok || res.status === 404) {
          fileCache.delete(url);
        }
      } catch {
        // Best-effort cleanup; next sync will retry
      }
    }
  }
}
