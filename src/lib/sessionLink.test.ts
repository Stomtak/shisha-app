import { QRCodeDecoderErrorCorrectionLevel, QRCodeEncoder } from '@zxing/library';
import { describe, expect, it } from 'vitest';
import type { SmokeSession } from '../types/shisha';
import { base64UrlEncode } from './base64Url';
import { decodeSessionLink, encodeSessionLink, sessionHash } from './sessionLink';

const NOW = Date.parse('2026-12-27T21:00:00.000Z');
const session = (more: Partial<SmokeSession> = {}): SmokeSession => ({
  id: 'a1b2-c3', smokedAt: '2026-12-27T20:00:00.000Z', title: 'Večerní mix 🔥',
  items: [
    { tobaccoId: 'mine', brand: 'MustHave', flavor: 'Pinkman', grams: 12, share: 60, deductedGrams: 12 },
    { brand: 'Theo', flavor: 'French Diss', grams: 6, share: 40 },
  ],
  bowl: 'Phunnel', pack: 'Fluff', packing: 'layers', coals: '3x 26mm', company: 'Eva', rating: 9, notes: 'secret',
  running: true, coalSets: 2, createdAt: '1', updatedAt: '1', ...more,
});
const link = (more?: Partial<SmokeSession>) => encodeSessionLink(session(more), 'Štoťák', 'https://tabak.stotak.cz/');
const raw = (v: unknown) => `#session=${base64UrlEncode(JSON.stringify(v))}`;

describe('shared session', () => {
  it('brings everything about the bowl and who packed it', () => {
    expect(decodeSessionLink(link(), NOW)).toEqual({
      id: 'a1b2-c3', smokedAt: '2026-12-27T20:00:00.000Z', title: 'Večerní mix 🔥',
      items: [{ brand: 'MustHave', flavor: 'Pinkman', grams: 12, share: 60 }, { brand: 'Theo', flavor: 'French Diss', grams: 6, share: 40 }],
      bowl: 'Phunnel', pack: 'Fluff', packing: 'layers', coals: '3x 26mm', running: true, packed: undefined,
      minutes: undefined, coalSets: 2, packedBy: 'Štoťák',
    });
  });

  it('keeps rating, notes and company private', () => {
    const inside = JSON.stringify(decodeSessionLink(link(), NOW)) + atob(link().split('=')[1].replace(/-/g, '+').replace(/_/g, '/'));
    for (const secret of ['secret', 'Eva', '"rating"', 'mine']) expect(inside).not.toContain(secret);
  });

  it('names who really packed it when it is passed on', () => {
    expect(decodeSessionLink(link({ packedBy: 'Honza' }), NOW)?.packedBy).toBe('Honza');
  });

  it('does not start a session from yesterday, or one from the future', () => {
    expect(decodeSessionLink(link(), NOW + 13 * 3_600_000)?.running).toBeUndefined();
    expect(decodeSessionLink(link({ smokedAt: '2030-01-01T00:00:00.000Z' }), NOW)?.smokedAt).toBe(new Date(NOW).toISOString());
  });

  it('finds the session in any scanned address and ignores other codes', () => {
    expect(sessionHash(link())).toBe(new URL(link()).hash);
    for (const other of ['https://example.com', 'WIFI:S:x;;', '#session=', '#timer=abc']) expect(sessionHash(other)).toBeUndefined();
  });

  it('refuses broken and hostile links', () => {
    for (const bad of ['#session=abc', raw(null), raw({}), raw({ i: '../x', n: 'a', x: [['a', 'b', 1]] }), raw({ i: 'a', n: 'a', x: [] }), raw({ i: 'a', n: 'a', x: [[1, 2, 3], null] })])
      expect(decodeSessionLink(bad, NOW)).toBeNull();
    const odd = decodeSessionLink(raw({ i: 'a', n: 'x'.repeat(500), t: 'now', x: [['b', 'f'.repeat(500), 1e9, -5]], k: 'evil', m: 1e9, s: 'z' }), NOW)!;
    expect([odd.title.length, odd.items[0].flavor.length, odd.items[0].grams, odd.items[0].share, odd.packing, odd.minutes]).toEqual([80, 60, 200, 0, undefined, 1440]);
  });

  it('fits a QR code that phones still read easily', () => {
    const items = Array.from({ length: 5 }, (_, i) => ({ brand: 'Sapphire Crown', flavor: `Strawberry Cheesecake ${i}`, grams: 4, share: 20 }));
    const big = encodeSessionLink(session({ items, id: crypto.randomUUID() }), 'Stotak', 'https://tabak.stotak.cz/');
    const version = (text: string) => QRCodeEncoder.encode(text, QRCodeDecoderErrorCorrectionLevel.L).getVersion().getVersionNumber();
    expect(version(link())).toBeLessThanOrEqual(15);
    expect(version(big)).toBeLessThanOrEqual(20);
  });
});
