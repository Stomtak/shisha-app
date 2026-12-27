import { expect, it } from 'vitest';
import changelog from '../../CHANGELOG.md?raw';
import { version } from '../../package.json';
import { changelogLink } from './changelog';

it('describes this version, newest first, where the link in the app points', () => {
  const versions = [...changelog.matchAll(/^## (.+)$/gm)].map((m) => m[1]);
  expect(versions[0]).toBe(version);
  expect(versions).toEqual([...versions].sort((a, b) => b.localeCompare(a, 'en', { numeric: true })));
  expect(changelogLink('0.4.0')).toMatch(/CHANGELOG\.md#040$/);
});
