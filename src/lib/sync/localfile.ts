import type { ShishaData } from '../../types/shisha';
import type { CloudSyncProvider } from './types';

interface FileSystemWritableFileStreamLike {
  write(data: string): Promise<void>;
  close(): Promise<void>;
}

interface FileSystemFileHandleLike {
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

export function isLocalFileSyncSupported(): boolean {
  return typeof window !== 'undefined' && typeof window.showSaveFilePicker === 'function';
}

export function getBoundLocalFileName(): string | null {
  return activeFileHandle?.name ?? null;
}

export async function pickLocalSyncFile(mode: 'open' | 'create'): Promise<string> {
  if (!isLocalFileSyncSupported()) {
    throw new Error('File System Access API is not supported in this browser (use Chrome/Edge/Brave).');
  }
  const pickerOptions = {
    suggestedName: 'shisha-diary.json',
    types: [
      {
        description: 'Shisha Diary JSON',
        accept: { 'application/json': ['.json'] },
      },
    ],
  };

  if (mode === 'open' && window.showOpenFilePicker) {
    const [handle] = await window.showOpenFilePicker(pickerOptions);
    activeFileHandle = handle;
  } else if (window.showSaveFilePicker) {
    activeFileHandle = await window.showSaveFilePicker(pickerOptions);
  }
  if (!activeFileHandle) {
    throw new Error('No file selected.');
  }
  return activeFileHandle.name;
}

export class LocalFileSyncProvider implements CloudSyncProvider {
  readonly id = 'localfile';

  private async ensureHandle(): Promise<FileSystemFileHandleLike> {
    if (!activeFileHandle) {
      throw new Error('No local sync file bound. Click "Bind Sync File" first.');
    }
    if (activeFileHandle.queryPermission && activeFileHandle.requestPermission) {
      const perm = await activeFileHandle.queryPermission({ mode: 'readwrite' });
      if (perm !== 'granted') {
        const req = await activeFileHandle.requestPermission({ mode: 'readwrite' });
        if (req !== 'granted') {
          throw new Error('Permission denied for local sync file.');
        }
      }
    }
    return activeFileHandle;
  }

  async pull(): Promise<ShishaData | null> {
    const handle = await this.ensureHandle();
    const file = await handle.getFile();
    const text = (await file.text()).trim();
    if (!text) return null;
    return JSON.parse(text) as ShishaData;
  }

  async push(data: ShishaData): Promise<void> {
    const handle = await this.ensureHandle();
    const writable = await handle.createWritable();
    await writable.write(JSON.stringify(data, null, 2));
    await writable.close();
  }
}
