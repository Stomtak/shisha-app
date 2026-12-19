import type { AppSettings, ShishaData } from '../../types/shisha';
import { mergeShishaData } from '../storage';
import { GoogleDriveSyncProvider } from './gdrive';
import { LocalFileSyncProvider } from './localfile';
import type { CloudSyncProvider, SyncResult } from './types';
import { WebDavSyncProvider } from './webdav';

export function createSyncProvider(
  settings: AppSettings,
  interactive = true,
): CloudSyncProvider | null {
  switch (settings.syncProvider) {
    case 'webdav':
      if (!settings.webdav?.url) return null;
      return new WebDavSyncProvider(settings.webdav);
    case 'gdrive':
      if (!settings.gdrive?.clientId) return null;
      return new GoogleDriveSyncProvider(settings.gdrive, interactive);
    case 'localfile':
      return new LocalFileSyncProvider();
    default:
      return null;
  }
}

export async function runCloudSync(
  localData: ShishaData,
  interactive = true,
): Promise<SyncResult> {
  const provider = createSyncProvider(localData.settings, interactive);
  if (!provider) {
    throw new Error('No cloud sync provider configured.');
  }

  const remote = await provider.pull();
  const merged = remote ? mergeShishaData(localData, remote) : localData;

  // Strip local credentials before pushing to remote storage
  const sanitizedForRemote: ShishaData = {
    ...merged,
    exportedAt: new Date().toISOString(),
    exportedBy: merged.settings.authorName || undefined,
    settings: {
      ...merged.settings,
      webdav: undefined,
      gdrive: undefined,
    },
  };

  await provider.push(sanitizedForRemote);

  return {
    merged,
    syncedAt: new Date().toISOString(),
    provider: provider.id,
  };
}
