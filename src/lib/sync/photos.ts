import type { ShishaData, Tobacco } from '../../types/shisha';
import { loadPhoto, loadPhotoId, photoEdits, storePhoto } from '../blobStore';
import type { PhotoStore } from './types';

const DAY = 24 * 60 * 60_000;
const AT_ONCE = 4;

export interface PhotoResult {
  /** Known from another device, but not uploaded from there yet */
  missing: number;
  failed: number;
  error?: string;
}

/** WebP starts with "RIFF", everything else we save is a JPEG. */
export async function withImageType(data: Blob): Promise<Blob> {
  const riff = (await data.slice(0, 4).text()) === 'RIFF';
  return new Blob([data], { type: riff ? 'image/webp' : 'image/jpeg' });
}

export const photoFileName = (id: string, photo: Blob) =>
  `${id}.${photo.type === 'image/webp' ? 'webp' : 'jpg'}`;

export const photoIdOf = (fileName: string) => fileName.match(/^([\w-]+)\.(webp|jpg)$/)?.[1];

/**
 * Brings the photos on this device and in the sync storage to what the diary says.
 * A photo never changes under its id, so only the ones missing on either side are sent.
 */
export async function syncPhotos(
  tobaccos: Tobacco[],
  store: PhotoStore,
  options: {
    /** Photo changes counted when `tobaccos` was read. What the user changed since is left alone. */
    edits: Map<string, number>;
    /** Remove stored photos that no tobacco uses any more */
    clean: boolean;
    onProgress?: (done: number, total: number) => void;
  },
): Promise<PhotoResult> {
  const result: PhotoResult = { missing: 0, failed: 0 };
  const marked = tobaccos.filter((t) => t.photo && !t.deleted);
  if (!tobaccos.some((t) => t.photo)) return result;

  const stored = await store.list();
  const untouched = (id: string) => photoEdits.get(id) === options.edits.get(id);
  const jobs: Array<() => Promise<void>> = [];
  const used = new Set<string>();

  for (const { id, photo } of marked) {
    const wanted = photo!.id;
    if (wanted) used.add(wanted);
    const here = await loadPhotoId(id);
    if (here === (wanted || undefined)) {
      if (wanted && !stored.has(wanted)) {
        jobs.push(async () => {
          const blob = await loadPhoto(id);
          if (blob && untouched(id)) await store.upload(wanted, blob);
        });
      }
    } else if (!wanted) {
      if (untouched(id)) await storePhoto(id, null, '');
    } else if (stored.has(wanted)) {
      jobs.push(async () => {
        const blob = await withImageType(await store.download(stored.get(wanted)!.ref));
        if (untouched(id)) await storePhoto(id, blob, wanted);
      });
    } else {
      result.missing += 1;
    }
  }

  let next = 0;
  let done = 0;
  const work = async () => {
    while (next < jobs.length) {
      const job = jobs[next++];
      try {
        await job();
      } catch (err) {
        result.failed += 1;
        result.error ??= err instanceof Error ? err.message : undefined;
      }
      done += 1;
      options.onProgress?.(done, jobs.length);
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, work));

  if (options.clean && result.failed === 0) {
    for (const [id, file] of stored) {
      // A new file may belong to a change that this device hasn't received yet
      if (!used.has(id) && file.savedAt < Date.now() - DAY) {
        await store.remove(file.ref).catch(() => undefined);
      }
    }
  }
  return result;
}

export async function toBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let text = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(text);
}

export const fromBase64 = (text: string) => new Blob([Uint8Array.from(atob(text), (c) => c.charCodeAt(0))]);

/** Photos written inside the sync file, for when there is only that one file. */
export function photosInFile(photos: Record<string, string>): PhotoStore {
  return {
    list: async () => new Map(Object.keys(photos).map((id) => [id, { ref: id, savedAt: 0 }])),
    upload: async (id, photo) => {
      photos[id] = await toBase64(photo);
    },
    download: async (ref) => fromBase64(photos[ref]),
    remove: async (ref) => {
      delete photos[ref];
    },
  };
}

/** Photos from a sync file, without anything that isn't one. */
export function readPhotos(data: ShishaData | null): Record<string, string> {
  const found: unknown = data?.photos;
  if (typeof found !== 'object' || found === null) return {};
  return Object.fromEntries(
    Object.entries(found).filter(([id, text]) => /^[\w-]+$/.test(id) && typeof text === 'string'),
  );
}

export function photoNote({ missing, failed, error }: PhotoResult): string | undefined {
  const photos = (n: number) => (n === 1 ? '1 photo' : `${n} photos`);
  if (failed > 0) return `The diary is synced, but ${photos(failed)} could not be. ${error ?? ''}`.trim();
  if (missing > 0) {
    return `${photos(missing)} from another device ${missing === 1 ? 'is' : 'are'} not uploaded yet. Sync there too.`;
  }
  return undefined;
}
