/** Just enough ZIP for the sync file: writes without compression (photos are compressed already). */

export const MAX_ZIP_ENTRIES = 1000;
export const MAX_ZIP_ENTRY_BYTES = 25 * 1024 * 1024;
export const MAX_ZIP_TOTAL_BYTES = 100 * 1024 * 1024;

const TABLE = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c;
});

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (const b of bytes) c = TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

async function inflateLimited(packed: Uint8Array<ArrayBuffer>, maxBytes: number): Promise<Uint8Array<ArrayBuffer>> {
  const stream = new Blob([packed]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        throw new Error('This ZIP file is too large to unpack safely.');
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const out = new Uint8Array(new ArrayBuffer(total));
  let pos = 0;
  for (const chunk of chunks) {
    out.set(chunk, pos);
    pos += chunk.byteLength;
  }
  return out;
}

export interface ZipEntry {
  name: string;
  data: Uint8Array<ArrayBuffer>;
}

export function writeZip(entries: ZipEntry[], now = new Date()): Blob {
  const time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
  const date = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  const parts: Uint8Array<ArrayBuffer>[] = [];
  const index: Uint8Array<ArrayBuffer>[] = [];
  let offset = 0;

  for (const { name, data } of entries) {
    const nameBytes = new TextEncoder().encode(name);
    // The fields both headers share: version, UTF-8 names, no compression, date, checksum, sizes
    const shared = new DataView(new ArrayBuffer(26));
    shared.setUint16(0, 20, true);
    shared.setUint16(2, 0x0800, true);
    shared.setUint16(6, time, true);
    shared.setUint16(8, date, true);
    shared.setUint32(10, crc32(data), true);
    shared.setUint32(14, data.length, true);
    shared.setUint32(18, data.length, true);
    shared.setUint16(22, nameBytes.length, true);
    const fields = new Uint8Array(shared.buffer);

    parts.push(Uint8Array.of(0x50, 0x4b, 3, 4), fields, nameBytes, data);
    const place = new DataView(new ArrayBuffer(14));
    place.setUint32(10, offset, true);
    index.push(Uint8Array.of(0x50, 0x4b, 1, 2, 20, 0), fields, new Uint8Array(place.buffer), nameBytes);
    offset += 30 + nameBytes.length + data.length;
  }

  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, entries.length, true);
  end.setUint16(10, entries.length, true);
  end.setUint32(12, index.reduce((sum, p) => sum + p.length, 0), true);
  end.setUint32(16, offset, true);
  return new Blob([...parts, ...index, new Uint8Array(end.buffer)], { type: 'application/zip' });
}

export const isZip = (bytes: Uint8Array) => bytes[0] === 0x50 && bytes[1] === 0x4b;

/** Also reads compressed ZIPs, in case someone unpacked the file and packed it again. */
export async function readZip(bytes: Uint8Array<ArrayBuffer>): Promise<ZipEntry[]> {
  if (bytes.length < 22) throw new Error('This ZIP file is damaged.');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let end = bytes.length - 22;
  const minEnd = Math.max(0, bytes.length - 65557);
  while (end >= minEnd && view.getUint32(end, true) !== 0x06054b50) end--;
  if (end < minEnd) throw new Error('This ZIP file is damaged.');

  const count = view.getUint16(end + 10, true);
  if (count > MAX_ZIP_ENTRIES) throw new Error('This ZIP file has too many entries.');

  const entries: ZipEntry[] = [];
  let at = view.getUint32(end + 16, true);
  let totalUncompressed = 0;

  for (let i = count; i > 0; i--) {
    if (at + 46 > end || view.getUint32(at, true) !== 0x02014b50) {
      throw new Error('This ZIP file is damaged.');
    }
    const method = view.getUint16(at + 10, true);
    const expectedCrc = view.getUint32(at + 16, true);
    const size = view.getUint32(at + 20, true);
    const uncompressedSize = view.getUint32(at + 24, true);
    const nameLength = view.getUint16(at + 28, true);
    const extraLength = view.getUint16(at + 30, true);
    const commentLength = view.getUint16(at + 32, true);
    const start = view.getUint32(at + 42, true);
    if (at + 46 + nameLength + extraLength + commentLength > end) {
      throw new Error('This ZIP file is damaged.');
    }
    const name = new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + nameLength));
    at += 46 + nameLength + extraLength + commentLength;
    if (name.endsWith('/')) continue;

    if (uncompressedSize > MAX_ZIP_ENTRY_BYTES || totalUncompressed + uncompressedSize > MAX_ZIP_TOTAL_BYTES) {
      throw new Error('This ZIP file is too large to unpack safely.');
    }
    if (start + 30 > bytes.length || view.getUint32(start, true) !== 0x04034b50) {
      throw new Error('This ZIP file is damaged.');
    }
    const from = start + 30 + view.getUint16(start + 26, true) + view.getUint16(start + 28, true);
    if (from + size > bytes.length) throw new Error('This ZIP file is damaged.');

    const packed = bytes.slice(from, from + size);
    let data: Uint8Array<ArrayBuffer>;
    if (method === 0) {
      if (packed.byteLength > MAX_ZIP_ENTRY_BYTES || totalUncompressed + packed.byteLength > MAX_ZIP_TOTAL_BYTES) {
        throw new Error('This ZIP file is too large to unpack safely.');
      }
      data = packed;
    } else if (method === 8) {
      const limit = Math.min(MAX_ZIP_ENTRY_BYTES, MAX_ZIP_TOTAL_BYTES - totalUncompressed);
      data = await inflateLimited(packed, limit);
    } else {
      throw new Error(`Unsupported ZIP compression method (${method}).`);
    }

    if (crc32(data) !== expectedCrc) throw new Error('This ZIP file is damaged (checksum mismatch).');
    totalUncompressed += data.byteLength;
    entries.push({ name, data });
  }
  return entries;
}
