import { describe, expect, it } from 'vitest';
import { MAX_ZIP_ENTRIES, readZip, writeZip } from './zip';
import { mergeSettings } from './settingsMerge';
import { createInitialData } from './seed';

describe('zip reader hardening', () => {
  it('round-trips valid entries and verifies CRC32', async () => {
    const payload = new TextEncoder().encode('{"ok":true}');
    const blob = writeZip([{ name: 'diary.json', data: payload }]);
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const entries = await readZip(bytes);
    expect(entries).toHaveLength(1);
    expect(entries[0].name).toBe('diary.json');
    expect(new TextDecoder().decode(entries[0].data)).toBe('{"ok":true}');
  });

  it('rejects corrupted payload with CRC32 mismatch', async () => {
    const payload = new TextEncoder().encode('hello world');
    const blob = writeZip([{ name: 'a.txt', data: payload }]);
    const bytes = new Uint8Array(await blob.arrayBuffer());
    // Flip a byte inside the stored file payload (right after 30-byte header + 5-byte name)
    bytes[35] ^= 0xff;
    await expect(readZip(bytes)).rejects.toThrow(/checksum/i);
  });

  it('rejects ZIP claiming more than MAX_ZIP_ENTRIES', async () => {
    const blob = writeZip([{ name: 'a.txt', data: new Uint8Array([1]) }]);
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const view = new DataView(bytes.buffer);
    view.setUint16(bytes.length - 12, MAX_ZIP_ENTRIES + 1, true);
    await expect(readZip(bytes)).rejects.toThrow(/too many entries/i);
  });
});

describe('settingsMerge allowlist', () => {
  it('ignores unknown and device-local keys from remote settings', () => {
    const local = createInitialData(false).settings;
    const remote = {
      ...local,
      currency: 'EUR',
      autoSyncEnabled: true,
      updatedAt: '2099-01-01T00:00:00.000Z',
      injectedEvilKey: 'nope',
    } as unknown as Partial<typeof local>;
    const merged = mergeSettings(local, remote);
    expect(merged.currency).toBe('EUR');
    expect(merged.autoSyncEnabled).toBe(local.autoSyncEnabled);
    expect('injectedEvilKey' in merged).toBe(false);
  });
});
