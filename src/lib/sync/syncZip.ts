import type { ShishaData } from '../../types/shisha';
import { isZip, readZip, writeZip } from '../zip';
import { parseSyncFile } from './localfile';
import { fromBase64, photoFileName, photoIdOf, toBase64, withImageType } from './photos';

const DIARY = 'shisha-diary.json';

/** The sync file with its photos as real pictures next to the diary. */
export async function packSyncZip({ photos = {}, ...diary }: ShishaData): Promise<Blob> {
  const entries = [{ name: DIARY, data: new TextEncoder().encode(JSON.stringify(diary, null, 2)) }];
  for (const [id, text] of Object.entries(photos)) {
    const photo = await withImageType(fromBase64(text));
    entries.push({
      name: `photos/${photoFileName(id, photo)}`,
      data: new Uint8Array(await photo.arrayBuffer()),
    });
  }
  return writeZip(entries);
}

/** Reads a sync file: the ZIP, or a JSON from an older version, the PC or "Send to an app". */
export async function readSyncFile(file: Blob): Promise<ShishaData | null> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!isZip(bytes)) return parseSyncFile(new TextDecoder().decode(bytes));

  let entries;
  try {
    entries = await readZip(bytes);
  } catch {
    throw new Error('This ZIP file is damaged.');
  }
  // Packed again by hand, everything may be inside one more folder
  const base = (name: string) => name.split('/').pop() ?? '';
  const diary = entries.find((e) => base(e.name) === DIARY);
  if (!diary) throw new Error('There is no diary in this ZIP file.');
  const data = parseSyncFile(new TextDecoder().decode(diary.data));
  if (!data) return null;

  const photos: Record<string, string> = { ...data.photos };
  for (const entry of entries) {
    const id = /(^|\/)photos\/[^/]+$/.test(entry.name) && photoIdOf(base(entry.name));
    if (id) photos[id] = await toBase64(new Blob([entry.data]));
  }
  return { ...data, photos };
}
