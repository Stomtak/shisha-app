import { openDb, STORE_NAME } from './storage';
import type { FileSystemFileHandleLike } from './sync/localfile';

/** Photos, the custom alarm sound and the link to the sync file. Only photos are synced. */
async function run<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDb();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, mode);
      const request = work(tx.objectStore(STORE_NAME));
      tx.oncomplete = () => resolve(request.result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

const photoKey = (tobaccoId: string) => `photo:${tobaccoId}`;
const photoIdKey = (tobaccoId: string) => `photo-id:${tobaccoId}`;
const SOUND_KEY = 'alarm-sound';

const listeners = new Set<(tobaccoId: string) => void>();
export function onPhotoChange(listener: (tobaccoId: string) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const loadPhoto = (id: string) =>
  run<Blob | undefined>('readonly', (s) => s.get(photoKey(id)));

/** Id of the photo stored here, to compare with the one the diary asks for. */
export const loadPhotoId = (id: string) =>
  run<string | undefined>('readonly', (s) => s.get(photoIdKey(id)));

export async function storePhoto(id: string, photo: Blob | null, photoId: string): Promise<void> {
  await run('readwrite', (s) => {
    if (photo) {
      s.put(photoId, photoIdKey(id));
      return s.put(photo, photoKey(id)) as IDBRequest<unknown>;
    }
    s.delete(photoIdKey(id));
    return s.delete(photoKey(id)) as IDBRequest<unknown>;
  });
  listeners.forEach((l) => l(id));
}

/** How often the user changed each photo since the start, so a running sync doesn't undo it. */
export const photoEdits = new Map<string, number>();
export const notePhotoEdit = (id: string) => photoEdits.set(id, (photoEdits.get(id) ?? 0) + 1);

export const clearPhotos = () =>
  run('readwrite', (s) => {
    s.delete(IDBKeyRange.bound('photo-id:', 'photo-id:\uffff'));
    return s.delete(IDBKeyRange.bound('photo:', 'photo:\uffff'));
  });

/**
 * Photos from before they were synced have no id and are larger. Gives them one and shrinks them.
 * Returns the photo id for every tobacco with a photo.
 */
export async function preparePhotos(): Promise<Map<string, string>> {
  const keys = await run('readonly', (s) => s.getAllKeys(IDBKeyRange.bound('photo:', 'photo:\uffff')));
  const found = new Map<string, string>();
  for (const key of keys) {
    const id = String(key).slice('photo:'.length);
    let photoId = await loadPhotoId(id);
    if (!photoId) {
      const photo = await loadPhoto(id);
      if (!photo) continue;
      const smaller = await shrinkPhoto(photo).catch(() => photo);
      photoId = crypto.randomUUID();
      await storePhoto(id, smaller.size < photo.size ? smaller : photo, photoId);
    }
    found.set(id, photoId);
  }
  return found;
}

export interface StoredSound {
  name: string;
  data: ArrayBuffer;
}

export const loadSound = () => run<StoredSound | undefined>('readonly', (s) => s.get(SOUND_KEY));
export const saveSound = (sound: StoredSound) =>
  run('readwrite', (s) => s.put(sound, SOUND_KEY) as IDBRequest<unknown>);

const SYNC_FILE_KEY = 'sync-file';
/** The browser's link to the chosen sync file, not the file itself. */
export const loadSyncFile = () =>
  run<FileSystemFileHandleLike | undefined>('readonly', (s) => s.get(SYNC_FILE_KEY));
export const saveSyncFile = (file: FileSystemFileHandleLike) =>
  run('readwrite', (s) => s.put(file, SYNC_FILE_KEY) as IDBRequest<unknown>);

const PHOTO_SIDE = 800;
const PHOTO_QUALITY = 0.75;

/** Scales a photo down to at most 800 px, about 20 to 40 KB, which also drops its location data. */
export async function shrinkPhoto(file: Blob): Promise<Blob> {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const scale = Math.min(1, PHOTO_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const encode = (type: string) =>
    new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, PHOTO_QUALITY));
  // Safari can't write WebP and returns a much larger PNG instead
  const webp = await encode('image/webp');
  const photo = webp?.type === 'image/webp' ? webp : await encode('image/jpeg');
  if (!photo) throw new Error('This photo could not be read.');
  return photo;
}
