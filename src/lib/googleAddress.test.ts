import { describe, expect, it } from 'vitest';
import { googleAccepts } from '../components/GoogleDriveHelp';

describe('addresses Google accepts', () => {
  it.each([
    ['https:', 'tabak.stotak.cz', true],
    ['http:', 'localhost', true],
    ['http:', '127.0.0.1', true],
    ['http:', 'tabak.stotak.cz', false],
    ['https:', '10.0.81.152', false],
    ['https:', '[fd7a::1]', false],
  ])('%s//%s -> %s', (protocol, hostname, ok) => {
    expect(googleAccepts({ protocol, hostname })).toBe(ok);
  });
});
