import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { currentVersion, siteFiles, writtenVersion } from '../tools/stamp.mjs';

test('AC57: the offline copy holds every file of the app', () => {
  const source = readFileSync(new URL('../site/sw.js', import.meta.url), 'utf8');
  const files = source.match(/const FILES = \[([^\]]+)\]/)[1].match(/[\w.]+(?=')/g);
  assert.deepEqual(files.sort(), siteFiles());
});

test('AC57: the version in sw.js is up to date', () => {
  assert.equal(writtenVersion(), currentVersion(), 'run `npm run stamp` after changing files in site/');
});
