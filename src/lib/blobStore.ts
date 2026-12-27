import { openDb, STORE_NAME } from './storage';

/** Photos and the custom alarm sound. They stay on this device and are never synced. */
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
const SOUND_KEY = 'alarm-sound';

const listeners = new Set<(tobaccoId: string) => void>();
export function onPhotoChange(listener: (tobaccoId: string) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const loadPhoto = (id: string) =>
  run<Blob | undefined>('readonly', (s) => s.get(photoKey(id)));

export async function savePhoto(id: string, photo: Blob | null): Promise<void> {
  await run('readwrite', (s) =>
    photo ? (s.put(photo, photoKey(id)) as IDBRequest<unknown>) : (s.delete(photoKey(id)) as IDBRequest<unknown>),
  );
  listeners.forEach((l) => l(id));
}

export const clearPhotos = () =>
  run('readwrite', (s) => s.delete(IDBKeyRange.bound('photo:', 'photo:\uffff')));

export interface StoredSound {
  name: string;
  data: ArrayBuffer;
}

export const loadSound = () => run<StoredSound | undefined>('readonly', (s) => s.get(SOUND_KEY));
export const saveSound = (sound: StoredSound) =>
  run('readwrite', (s) => s.put(sound, SOUND_KEY) as IDBRequest<unknown>);

const PHOTO_SIDE = 900;

/** Scales a photo down to at most 900 px and re-encodes it, which also drops its location data. */
export async function shrinkPhoto(file: Blob): Promise<Blob> {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const scale = Math.min(1, PHOTO_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('This photo could not be read.'))),
      'image/jpeg',
      0.8,
    );
  });
}
