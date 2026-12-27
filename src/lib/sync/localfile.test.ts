import { describe, expect, it } from 'vitest';
import { createInitialData } from '../seed';
import { forRemote } from './engine';
import { parseSyncFile } from './localfile';

describe('sync file', () => {
  it('comes back as it was saved, without sign-in details', () => {
    const data = createInitialData(true);
    data.settings.webdav = { url: 'https://x', username: 'me', password: 'pa55word', filePath: '/a' };
    const text = JSON.stringify(forRemote(data));
    expect(text).not.toContain('pa55word');
    expect(parseSyncFile(text)?.tobaccos).toEqual(JSON.parse(JSON.stringify(data.tobaccos)));
  });

  it('treats an empty file as new', () => {
    expect(parseSyncFile(' \n')).toBeNull();
  });

  it('takes a file without settings', () => {
    expect(parseSyncFile('{"tobaccos":[]}')).toEqual({ tobaccos: [] });
  });

  it('refuses other files', () => {
    const share = JSON.stringify({ bundleType: 'shisha-share', tobaccos: [], mixes: [] });
    expect(() => parseSyncFile(share)).toThrow(/Import Friend/);
    for (const text of ['hello', 'null', '[]', '{}', '{"tobaccos":1}'])
      expect(() => parseSyncFile(text)).toThrow(/not a sync file/);
  });
});
