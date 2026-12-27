import type { ShishaData } from '../../types/shisha';
import { loadSyncFile, saveSyncFile } from '../blobStore';
import type { CloudSyncProvider } from './types';

interface FileSystemWritableFileStreamLike {
  write(data: string): Promise<void>;
  close(): Promise<void>;
}

export interface FileSystemFileHandleLike {
  name: string;
  getFile(): Promise<File>;
  createWritable(): Promise<FileSystemWritableFileStreamLike>;
  queryPermission?(opts: { mode: 'read' | 'readwrite' }): Promise<string>;
  requestPermission?(opts: { mode: 'read' | 'readwrite' }): Promise<string>;
}

declare global {
  interface Window {
    showOpenFilePicker?: (options?: unknown) => Promise<FileSystemFileHandleLike[]>;
    showSaveFilePicker?: (options?: unknown) => Promise<FileSystemFileHandleLike>;
  }
}

let activeFileHandle: FileSystemFileHandleLike | null = null;

/** Chrome and Edge can keep a file open, on Android since version 132. Others load and save it by hand. */
export function isLocalFileSyncSupported(): boolean {
  return typeof window !== 'undefined' && typeof window.showSaveFilePicker === 'function';
}

/** The file picked earlier, also before the page was reloaded. */
export async function boundLocalFile(): Promise<FileSystemFileHandleLike | null> {
  activeFileHandle ??= (await loadSyncFile().catch(() => undefined)) ?? null;
  return activeFileHandle;
}

/** Returns the file name, or null when the user closed the picker. */
export async function pickLocalSyncFile(mode: 'open' | 'create'): Promise<string | null> {
  const types = [{ description: 'Shisha Diary JSON', accept: { 'application/json': ['.json'] } }];
  let handle: FileSystemFileHandleLike;
  try {
    // Files from cloud apps often come without the JSON type, so opening doesn't filter by it
    handle =
      mode === 'open'
        ? (await window.showOpenFilePicker!())[0]
        : await window.showSaveFilePicker!({ suggestedName: 'shisha-diary.json', types });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') return null;
    throw err;
  }
  activeFileHandle = handle;
  await saveSyncFile(handle).catch(() => undefined); // still works until the page is reloaded
  return handle.name;
}

/** Reads a sync file. Refuses other files, so they can't be mixed into the diary. */
export function parseSyncFile(text: string): ShishaData | null {
  if (!text.trim()) return null;
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error('This is not a sync file.');
  }
  const found = (typeof json === 'object' && json !== null ? json : {}) as Record<string, unknown>;
  if (found.bundleType === 'shisha-share') {
    throw new Error("This is an exported diary, not a sync file. Use Import Friend's Diary for it.");
  }
  if (!Array.isArray(found.tobaccos)) {
    throw new Error('This is not a sync file.');
  }
  return json as ShishaData;
}

export class LocalFileSyncProvider implements CloudSyncProvider {
  readonly id = 'localfile';
  private readonly interactive: boolean;

  constructor(interactive = true) {
    this.interactive = interactive;
  }

  private async ensureHandle(): Promise<FileSystemFileHandleLike> {
    const handle = await boundLocalFile();
    if (!handle) throw new Error('Choose a sync file first.');
    if (handle.queryPermission && handle.requestPermission) {
      const mode = { mode: 'readwrite' } as const;
      if ((await handle.queryPermission(mode)) !== 'granted') {
        // The browser only asks after a click
        if (!this.interactive) {
          throw new Error('Press Sync Now to let the app use the sync file again.');
        }
        if ((await handle.requestPermission(mode)) !== 'granted') {
          throw new Error('The browser was not allowed to use the sync file.');
        }
      }
    }
    return handle;
  }

  async pull(): Promise<ShishaData | null> {
    const handle = await this.ensureHandle();
    let file: File;
    try {
      file = await handle.getFile();
    } catch {
      throw new Error('The sync file could not be opened. If it was moved or deleted, choose it again.');
    }
    return parseSyncFile(await file.text());
  }

  async push(data: ShishaData): Promise<void> {
    const handle = await this.ensureHandle();
    const writable = await handle.createWritable();
    await writable.write(JSON.stringify(data, null, 2));
    await writable.close();
  }
}
