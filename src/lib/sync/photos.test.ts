import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PhotoMark, ShishaData, Tobacco } from '../../types/shisha';

const here = vi.hoisted(() => new Map<string, { id: string; blob: Blob }>());
vi.mock('../blobStore', () => ({
  photoEdits: new Map<string, number>(),
  loadPhoto: async (id: string) => here.get(id)?.blob,
  loadPhotoId: async (id: string) => here.get(id)?.id,
  storePhoto: async (id: string, blob: Blob | null, photoId: string) =>
    void (blob ? here.set(id, { id: photoId, blob }) : here.delete(id)),
}));

import { photoEdits } from '../blobStore';
import { createInitialData } from '../seed';
import { buildExportBundle, mergeShishaData } from '../storage';
import { readZip } from '../zip';
import { forFile } from './engine';
import { photoIdOf, photoNote, photosInFile, syncPhotos } from './photos';
import { packSyncZip, readSyncFile } from './syncZip';
import type { PhotoStore } from './types';

const webp = (text: string) => new Blob([`RIFF${text}`], { type: 'image/webp' });
const tobacco = (id: string, photo?: PhotoMark, more: Partial<Tobacco> = {}): Tobacco => ({
  id, brand: 'B', flavor: id, rating: 0, tags: [], notes: '', inStash: false, grams: 0, createdAt: '1', updatedAt: '1', photo, ...more,
});
const mark = (id: string, at = '2026-12-27') => ({ id, at });
const diary = (tobaccos: Tobacco[]): ShishaData => ({ ...createInitialData(false), tobaccos });

function cloud(files: Record<string, { text: string; age?: number }> = {}) {
  const map = new Map(Object.entries(files));
  const log: string[] = [];
  const store: PhotoStore = {
    list: async () => new Map([...map].map(([id, f]) => [id, { ref: id, savedAt: Date.now() - (f.age ?? 0) * 3_600_000 }])),
    upload: async (id, photo) => { log.push(`up ${id}`); map.set(id, { text: await photo.text() }); },
    download: async (ref) => { log.push(`down ${ref}`); return new Blob([map.get(ref)!.text]); },
    remove: async (ref) => { log.push(`remove ${ref}`); map.delete(ref); },
  };
  return { store, log, map };
}
const sync = (list: Tobacco[], store: PhotoStore, clean = true) =>
  syncPhotos(list, store, { edits: new Map(photoEdits), clean });

beforeEach(() => {
  here.clear();
  photoEdits.clear();
});

describe('syncPhotos', () => {
  it('sends only what is missing on either side', async () => {
    here.set('a', { id: 'pa', blob: webp('a') });
    here.set('b', { id: 'pb', blob: webp('b') });
    const { store, log } = cloud({ pb: { text: 'RIFFb' }, pc: { text: 'RIFFc' } });
    const list = [tobacco('a', mark('pa')), tobacco('b', mark('pb')), tobacco('c', mark('pc')), tobacco('d', mark('pd')), tobacco('e')];
    expect(await sync(list, store)).toEqual({ missing: 1, failed: 0 });
    expect(log.sort()).toEqual(['down pc', 'up pa']);
    expect(here.get('c')).toMatchObject({ id: 'pc' });
    expect(here.get('c')!.blob.type).toBe('image/webp');
    log.length = 0;
    await sync(list, store);
    expect(log).toEqual([]);
  });

  it('takes over a replaced and a removed photo', async () => {
    here.set('a', { id: 'old', blob: webp('old') });
    here.set('b', { id: 'gone', blob: webp('gone') });
    const { store } = cloud({ new: { text: 'RIFFnew' } });
    await sync([tobacco('a', mark('new')), tobacco('b', mark(''))], store);
    expect(here.get('a')!.id).toBe('new');
    expect(here.has('b')).toBe(false);
  });

  it('leaves alone what the user changes during the sync', async () => {
    here.set('a', { id: 'old', blob: webp('old') });
    const { store } = cloud({ new: { text: 'RIFFnew' } });
    const edits = new Map(photoEdits);
    here.set('a', { id: 'mine', blob: webp('mine') });
    photoEdits.set('a', 1);
    await syncPhotos([tobacco('a', mark('new'))], store, { edits, clean: true });
    expect(here.get('a')!.id).toBe('mine');
  });

  it('removes unused photos only after a day and only when asked', async () => {
    const files = () => ({ used: { text: 'RIFF', age: 99 }, fresh: { text: 'RIFF', age: 1 }, unused: { text: 'RIFF', age: 99 }, deleted: { text: 'RIFF', age: 99 } });
    here.set('a', { id: 'used', blob: webp('') });
    const list = [tobacco('a', mark('used')), tobacco('x', mark('deleted'), { deleted: true })];
    const off = cloud(files());
    await sync(list, off.store, false);
    expect(off.log).toEqual([]);
    const on = cloud(files());
    await sync(list, on.store);
    expect(on.log.sort()).toEqual(['remove deleted', 'remove unused']);
  });

  it('counts failures, goes on with the rest and removes nothing', async () => {
    here.set('a', { id: 'pa', blob: webp('a') });
    here.set('b', { id: 'pb', blob: webp('b') });
    const { store, log } = cloud({ unused: { text: 'RIFF', age: 99 } });
    const upload = store.upload;
    store.upload = async (id, p) => { if (id === 'pa') throw new Error('Full.'); return upload(id, p); };
    const result = await sync([tobacco('a', mark('pa')), tobacco('b', mark('pb'))], store);
    expect(result).toEqual({ missing: 0, failed: 1, error: 'Full.' });
    expect(photoNote(result)).toBe('The diary is synced, but 1 photo could not be. Full.');
    expect(log).toEqual(['up pb']);
  });
});

describe('which photo counts', () => {
  const merged = (a: Tobacco, b: Tobacco) => mergeShishaData(diary([a]), diary([b])).tobaccos[0];
  it('the later change of the photo, not of the tobacco', () => {
    const rated = tobacco('a', mark('old', '2026-01-01'), { rating: 9, updatedAt: '5' });
    const photographed = tobacco('a', mark('new', '2026-02-01'), { updatedAt: '2' });
    for (const t of [merged(rated, photographed), merged(photographed, rated)])
      expect([t.rating, t.photo?.id]).toEqual([9, 'new']);
    expect(merged(rated, tobacco('a', mark('', '2026-03-01'))).photo?.id).toBe('');
  });
  it('an older version that knows no photos does not drop it', () => {
    expect(merged(tobacco('a', mark('p')), tobacco('a', undefined, { updatedAt: '9' })).photo?.id).toBe('p');
  });
  it('refuses an id that is not a plain name', () => {
    expect(merged(tobacco('b'), tobacco('a', mark('../../x'))).photo).toBeUndefined();
    expect(mergeShishaData(diary([]), diary([tobacco('a', mark('../x'))])).tobaccos[0].photo).toBeUndefined();
    expect(photoIdOf('../x.webp')).toBeUndefined();
  });
});

describe('photos in a sync file', () => {
  it('go through a ZIP and through a JSON', async () => {
    here.set('a', { id: 'pa', blob: webp('\u0000picture') });
    const data = diary([tobacco('a', mark('pa')), tobacco('b')]);
    const file = await forFile(data);
    const zip = await packSyncZip(file);
    const names = (await readZip(new Uint8Array(await zip.arrayBuffer()))).map((e) => e.name);
    expect(names).toEqual(['shisha-diary.json', 'photos/pa.webp']);
    for (const saved of [zip, new Blob([JSON.stringify(file)])]) {
      here.clear();
      const back = (await readSyncFile(saved))!;
      expect(back.tobaccos).toHaveLength(2);
      await syncPhotos(back.tobaccos, photosInFile(back.photos!), { edits: new Map(), clean: false });
      expect(await here.get('a')!.blob.text()).toBe('RIFF\u0000picture');
    }
  });

  it('explains a damaged ZIP and one without a diary', async () => {
    await expect(readSyncFile(new Blob(['PK\u0003\u0004nonsense']))).rejects.toThrow(/damaged/);
    const { writeZip } = await import('../zip');
    await expect(readSyncFile(writeZip([{ name: 'a.txt', data: new Uint8Array(1) }]))).rejects.toThrow(/no diary/);
  });

  it('stay out of the export for friends', () => {
    const bundle = buildExportBundle(diary([tobacco('a', mark('pa'))]), { includeTobaccos: true, includeMixes: true, includeStash: true, author: 'x' });
    expect(JSON.stringify(bundle)).not.toContain('pa');
  });
});
