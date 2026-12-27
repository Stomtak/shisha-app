import { expect, it } from 'vitest';
import { fileToShare } from './shareFile';

it('shares a .txt on Android, where .json is refused, and a .json elsewhere', async () => {
  const android = fileToShare('{"a":1}', 'diary', true);
  expect([android.name, android.type, await android.text()]).toEqual(['diary.txt', 'text/plain', '{"a":1}']);
  const other = fileToShare('{"a":1}', 'diary', false);
  expect([other.name, other.type, await other.text()]).toEqual(['diary.json', 'application/json', '{"a":1}']);
});
