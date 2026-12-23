import test from 'node:test';
import assert from 'node:assert/strict';
import { addExpense, setIncomes } from '../site/budget.js';
import { BACKGROUND_KEY, DATA_KEY, LANG_KEY, createStore } from '../site/store.js';
import { id, income, invalidData, sample, version1 } from './helpers.js';

function fakeStorage(initial = {}) {
  const items = new Map(Object.entries(initial));
  return {
    items,
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => { items.set(key, String(value)); },
    removeItem: (key) => { items.delete(key); },
    clear: () => assert.fail('clear() would erase other sites on this address'),
  };
}
const open = (storage) => createStore(() => storage);
const spend = (n) => (data) => addExpense(data, {
  id: id(n), amountAgorot: 100, category: 'food', note: '', now: new Date(2026, 11, 20),
});
const earn = (agorot) => (data) => setIncomes(data, {
  incomes: income(agorot), base: data?.incomes ?? null, now: new Date(2026, 11, 20),
});
const full = () => { throw new Error('QuotaExceededError'); };

test('AC1, AC2: empty at first, and a save survives a reload', () => {
  const storage = fakeStorage();
  assert.deepEqual(open(storage).load(), { status: 'empty', data: null });
  open(storage).update(earn(350000));
  assert.deepEqual(open(storage).load().data.incomes, income(350000));
});

test('AC22: a failed write reports it and keeps the old data', () => {
  const storage = fakeStorage({ [DATA_KEY]: JSON.stringify(sample()) });
  storage.setItem = full;
  assert.equal(open(storage).update(spend(9)).error, 'saveFailed');
  assert.equal(open(storage).replace(sample()).error, 'saveFailed');
  assert.deepEqual(open(storage).load().data, sample());
});

test('a rejected or invalid change writes nothing', () => {
  const storage = fakeStorage({ [DATA_KEY]: JSON.stringify(sample()) });
  let writes = 0;
  storage.setItem = () => { writes += 1; }; // the store catches errors thrown here, so count instead
  assert.equal(open(storage).update(() => ({ error: 'titleTaken' })).error, 'titleTaken');
  assert.equal(open(storage).update((data) => ({ data: { ...data, incomes: income(1.5) } })).error, 'saveFailed');
  assert.equal(open(storage).replace({}).error, 'saveFailed');
  assert.equal(writes, 0);
});

test('AC23: unreadable data is reported and never overwritten by a normal save', () => {
  const raws = ['', '{', 'null', '5', ...invalidData().map(([, data]) => JSON.stringify(data))];
  for (const raw of raws) {
    const storage = fakeStorage({ [DATA_KEY]: raw });
    assert.equal(open(storage).load().status, 'unreadable', raw);
    assert.equal(open(storage).update(earn(1)).error, 'unreadable');
    assert.equal(storage.getItem(DATA_KEY), raw);
  }
});

test('AC37: first-version data opens as it is and is rewritten only by her next change', () => {
  const raw = JSON.stringify(version1());
  const storage = fakeStorage({ [DATA_KEY]: raw });
  assert.equal(open(storage).load().status, 'ok');
  assert.equal(storage.getItem(DATA_KEY), raw);
  open(storage).update(spend(9));
  const stored = JSON.parse(storage.getItem(DATA_KEY));
  assert.equal(stored.version, 2);
  assert.deepEqual(stored.expenses.slice(0, 2), version1().expenses);
});

test('AC23: a confirmed import replaces unreadable data', () => {
  const storage = fakeStorage({ [DATA_KEY]: '{' });
  assert.equal(open(storage).replace(sample()).error, undefined);
  assert.deepEqual(open(storage).load(), { status: 'ok', data: sample() });
});

test('AC33: start over removes unreadable data and nothing else', () => {
  const storage = fakeStorage({ [DATA_KEY]: '{', [LANG_KEY]: 'ru', 'other-site': 'x' });
  assert.deepEqual(open(storage).startOver(), {});
  assert.equal(open(storage).load().status, 'empty');
  assert.deepEqual([...storage.items], [[LANG_KEY, 'ru'], ['other-site', 'x']]);
});

test('AC33: start over refuses if another tab has restored the data', () => {
  const storage = fakeStorage({ [DATA_KEY]: JSON.stringify(sample()) });
  assert.equal(open(storage).startOver().error, 'changed');
  assert.deepEqual(open(storage).load().data, sample());
});

test('AC25: two tabs never overwrite each other', () => {
  const storage = fakeStorage({ [DATA_KEY]: JSON.stringify(sample()) });
  const [a, b] = [open(storage), open(storage)];
  a.load();
  b.load();
  a.update(spend(8));
  b.update(spend(9));
  a.update(earn(400000));
  const { data } = a.load();
  assert.deepEqual(data.expenses.slice(-2).map((e) => e.id), [id(8), id(9)]);
  assert.deepEqual(data.incomes, income(400000));
});

test('blocked storage is unreadable, not a crash', () => {
  const store = createStore(() => { throw new Error('SecurityError'); });
  assert.equal(store.load().status, 'unreadable');
  assert.equal(store.startOver().error, 'saveFailed');
  assert.equal(store.loadChoice(LANG_KEY), null);
  store.saveChoice(LANG_KEY, 'ru');
});

test('AC15, AC43: the language and background are remembered', () => {
  const storage = fakeStorage();
  open(storage).saveChoice(LANG_KEY, 'ru');
  open(storage).saveChoice(BACKGROUND_KEY, 'mint');
  assert.equal(open(storage).loadChoice(LANG_KEY), 'ru');
  assert.equal(open(storage).loadChoice(BACKGROUND_KEY), 'mint');
});
