import type { ShishaData } from '../../types/shisha';

export interface SyncResult {
  merged: ShishaData;
  syncedAt: string;
  provider: string;
  /** What to tell the user about photos, when not all of them went through */
  photoNote?: string;
}

export interface SyncStatus {
  state: 'idle' | 'syncing' | 'ok' | 'error';
  lastSyncedAt?: string;
  error?: string;
  photoNote?: string;
  photoProgress?: { done: number; total: number };
}

/** Where photos are kept next to the diary, one small file for each. */
export interface PhotoStore {
  list(): Promise<Map<string, { ref: string; savedAt: number }>>;
  upload(id: string, photo: Blob): Promise<void>;
  download(ref: string): Promise<Blob>;
  remove(ref: string): Promise<void>;
}

export interface CloudSyncProvider {
  readonly id: string;
  /** Missing when the photos have to go into the diary file itself */
  readonly photos?: PhotoStore;
  pull(): Promise<ShishaData | null>;
  push(data: ShishaData): Promise<void>;
  /** True when orphaned remote files are queued for removal once merged state is pushed. */
  hasPendingCleanup?(): boolean;
  /** Removes orphaned remote files after merged state has been safely pushed. */
  cleanup?(): Promise<void>;
}
