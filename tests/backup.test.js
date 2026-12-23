import test from 'node:test';
import assert from 'node:assert/strict';
import { MAX_BACKUP_BYTES, buildBackup, readBackup } from '../site/backup.js';
import { invalidData, sample, version1, version2 } from './helpers.js';

const now = new Date(2026, 11, 3, 9, 5);
const file = (more) => JSON.stringify({ app: 'babushka-budget', exportedOn: '2026-12-03', ...sample(), ...more });

test('AC18: a dated file that restores identical data', () => {
  const { name, content } = buildBackup(sample(), now);
  assert.equal(name, 'babushka-budget-backup-2026-12-03-0905.json');
  assert.deepEqual(JSON.parse(content), { app: 'babushka-budget', exportedOn: '2026-12-03', ...sample() });
  assert.deepEqual(readBackup(content), { data: sample(), exportedOn: '2026-12-03' });
});

test('AC37: a backup from the first version can still be restored', () => {
  const old = (more) => JSON.stringify({ app: 'babushka-budget', exportedOn: '2026-12-03', ...version1(), ...more });
  const { data } = readBackup(old());
  assert.equal(data.version, 3);
  assert.deepEqual(data.expenses, version1().expenses);
  const empty = readBackup(old({ expenses: [] }));
  assert.equal(empty.data.month, '2026-12', 'the month it was exported in');
});

test('AC58: a backup from before limits and goals can still be restored', () => {
  const { data } = readBackup(JSON.stringify({ app: 'babushka-budget', exportedOn: '2026-12-03', ...version2() }));
  assert.deepEqual(data, { ...sample(), limits: [], goals: [] });
});

test('AC19: wrong files are rejected', () => {
  const wrong = {
    'not JSON': 'hello',
    'cut short': file().slice(0, -5),
    empty: '',
    null: 'null',
    number: '5',
    list: '[]',
    'no app': JSON.stringify(sample()),
    'other app': file({ app: 'other' }),
    'newer version': file({ version: 4 }),
    'no export date': file({ exportedOn: undefined }),
    'impossible export date': file({ exportedOn: '2026-02-30' }),
    'unknown field': file({ extra: 1 }),
    '__proto__ field': file().replace('{', '{"__proto__":{},'),
  };
  for (const [name, content] of Object.entries(wrong)) assert.deepEqual(readBackup(content), { error: 'badFile' }, name);
});

test('AC19: one invalid record rejects the whole file', () => {
  for (const [name, data] of invalidData()) {
    const content = JSON.stringify(data).replace(/^\{/, '{"app":"babushka-budget","exportedOn":"2026-12-03",');
    assert.deepEqual(readBackup(content), { error: 'badFile' }, name);
  }
});

test('AC19: a file over 20 MB is rejected', () => {
  assert.ok(readBackup(file() + ' '.repeat(1000)).data);
  assert.deepEqual(readBackup(file() + ' '.repeat(MAX_BACKUP_BYTES)), { error: 'badFile' });
});
