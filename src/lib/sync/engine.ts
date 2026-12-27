import type { AppSettings, ShishaData } from '../../types/shisha';
import { photoEdits } from '../blobStore';
import { mergeShishaData } from '../storage';
import { builtInClientId, GoogleDriveSyncProvider } from './gdrive';
import { LocalFileSyncProvider } from './localfile';
import { photoNote, photosInFile, readPhotos, syncPhotos } from './photos';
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
    case 'gdrive': {
      const clientId = settings.gdrive?.clientId.trim() || builtInClientId();
      if (!clientId) throw new Error('Enter your Google Client ID first.');
      return new GoogleDriveSyncProvider(
        { fileName: settings.gdrive?.fileName ?? '', clientId },
        interactive,
      );
    }
    case 'localfile':
      return new LocalFileSyncProvider(interactive);
    default:
      return null;
  }
}

/** The diary as it goes into a sync file: without this device's sign-in details and own choices. */
export function forRemote(data: ShishaData): ShishaData {
  const { hiddenHere: _hiddenHere, ...settings } = data.settings;
  return {
    ...data,
    exportedAt: new Date().toISOString(),
    exportedBy: data.settings.authorName || undefined,
    settings: { ...settings, webdav: undefined, gdrive: undefined } as ShishaData['settings'],
  };
}

/** The diary for a sync file that also has to hold the photos. */
export async function forFile(
  data: ShishaData,
  photos: Record<string, string> = {},
  edits = new Map(photoEdits),
): Promise<ShishaData> {
  await syncPhotos(data.tobaccos, photosInFile(photos), { edits, clean: true });
  const file = forRemote(data);
  return Object.keys(photos).length > 0 ? { ...file, photos } : file;
}

const sortById = <T extends { id: string }>(arr?: T[]): T[] =>
  Array.isArray(arr) ? [...arr].sort((a, b) => a.id.localeCompare(b.id)) : [];

/** Canonical remote-facing payload without volatile export metadata or array-order noise. */
export function remoteComparable(data: ShishaData): string {
  const {
    exportedAt: _at,
    exportedBy: _by,
    photos: _photos,
    settings,
    tobaccos,
    mixes,
    timerPresets,
    sessions,
    routines,
    ...rest
  } = data;
  const {
    hiddenHere: _hiddenHere,
    syncProvider: _provider,
    autoSyncEnabled: _auto,
    webdav: _webdav,
    gdrive: _gdrive,
    ...sharedSettings
  } = settings ?? ({} as ShishaData['settings']);
  const sortedSettings = Object.fromEntries(
    Object.entries(sharedSettings)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => a.localeCompare(b)),
  );
  return JSON.stringify({
    ...rest,
    tobaccos: sortById(tobaccos),
    mixes: sortById(mixes),
    timerPresets: sortById(timerPresets),
    sessions: sortById(sessions),
    routines: sortById(routines),
    settings: sortedSettings,
  });
}

export function sameRemoteDiary(merged: ShishaData, remote: ShishaData | null): boolean {
  if (!remote) return false;
  return remoteComparable(merged) === remoteComparable(remote);
}

export async function runCloudSync(
  localData: ShishaData,
  interactive = true,
  hooks: {
    /** The diary is through, photos may take longer */
    onMerged?: (merged: ShishaData) => void;
    onPhotos?: (done: number, total: number) => void;
  } = {},
): Promise<SyncResult> {
  const provider = createSyncProvider(localData.settings, interactive);
  if (!provider) {
    throw new Error('No cloud sync provider configured.');
  }
  const edits = new Map(photoEdits);

  const remote = await provider.pull();
  const merged = remote ? mergeShishaData(localData, remote) : localData;
  const result = () => ({ merged, syncedAt: new Date().toISOString(), provider: provider.id });

  if (!provider.photos) {
    await provider.push(await forFile(merged, readPhotos(remote), edits));
    hooks.onMerged?.(merged);
    return result();
  }

  // Skip PUT when remote already holds the exact merged diary (unless orphaned files await cleanup)
  const needsPush = !sameRemoteDiary(merged, remote) || Boolean(provider.hasPendingCleanup?.());
  if (needsPush) {
    await provider.push(forRemote(merged));
    await provider.cleanup?.();
  }
  hooks.onMerged?.(merged);
  // Trouble with photos must not look like the diary didn't sync
  const photos = await syncPhotos(merged.tobaccos, provider.photos, {
    edits,
    clean: remote !== null,
    onProgress: hooks.onPhotos,
  }).catch((err: unknown) => ({
    missing: 0,
    failed: merged.tobaccos.filter((t) => t.photo?.id && !t.deleted).length,
    error: err instanceof Error ? err.message : undefined,
  }));
  return { ...result(), photoNote: photoNote(photos) };
}
