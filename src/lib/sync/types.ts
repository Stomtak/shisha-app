import type { ShishaData } from '../../types/shisha';

export interface SyncResult {
  merged: ShishaData;
  syncedAt: string;
  provider: string;
}

export interface SyncStatus {
  state: 'idle' | 'syncing' | 'ok' | 'error';
  lastSyncedAt?: string;
  error?: string;
}

export interface CloudSyncProvider {
  readonly id: string;
  pull(): Promise<ShishaData | null>;
  push(data: ShishaData): Promise<void>;
}
