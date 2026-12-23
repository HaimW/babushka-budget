import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addCategory, addExpense, addPayment, changePayment, dateKey, deleteLastExpense, isValidData,
  lastExpense, moneyLeft, paymentsTotal, removeCategory, removePayment, renameCategory,
  restoreExpense, setBudget,
} from '../site/budget.js';
import { id, invalidData, sample } from './helpers.js';

const december = new Date(2026, 11, 15, 12);
const january = new Date(2027, 0, 1, 0, 0);
const expense = (n, more) => ({ id: id(n), amountAgorot: 1000, category: 'food', note: '', now: december, ...more });
const withBudget = (agorot) => setBudget(null, agorot).data;
const freeze = (value) => {
  if (value && typeof value === 'object') Object.values(Object.freeze(value)).forEach(freeze);
  return value;
};

test('AC2: a first budget makes valid data', () => {
  const data = withBudget(350000);
  assert.ok(isValidData(data));
  assert.equal(moneyLeft(data, december), 350000);
});

test('AC3: changing the budget keeps everything else', () => {
  const before = freeze(sample());
  const { data } = setBudget(before, 300000);
  assert.deepEqual(data, { ...sample(), budgetAgorot: 300000 });
  assert.equal(moneyLeft(data, december), 300000 - 200000 - 1750);
});

test('AC4, AC30: budget and payments carry over, unspent money does not', () => {
  assert.equal(moneyLeft(sample(), december), 350000 - 200000 - 1750);
  assert.equal(moneyLeft(sample(), january), 350000 - 200000);
});

test('AC5: category is required and must exist, note is optional', () => {
  assert.equal(addExpense(sample(), expense(5, { category: id(1) })).data.expenses.length, 3);
  for (const category of [null, 'Cat', id(2), '__proto__', 'constructor']) {
    assert.deepEqual(addExpense(sample(), expense(5, { category })), { error: 'noCategory' });
  }
  assert.equal(addExpense(sample(), expense(5, { note: ' milk ' })).data.expenses.at(-1).note, 'milk');
  assert.ok(isValidData(addExpense(sample(), expense(5, { note: '🙂'.repeat(200) })).data));
  assert.deepEqual(addExpense(sample(), expense(5, { note: 'a'.repeat(201) })), { error: 'noteTooLong' });
});

test('AC10: 100.00 minus 0.10 and 0.20 is exactly 99.70', () => {
  let data = withBudget(10000);
  data = addExpense(data, expense(5, { amountAgorot: 10 })).data;
  data = addExpense(data, expense(6, { amountAgorot: 20 })).data;
  assert.equal(moneyLeft(data, december), 9970);
});

test('AC11: the month is the local calendar month, in any timezone', () => {
  const before = process.env.TZ;
  try {
    for (const zone of ['Asia/Jerusalem', 'UTC', 'America/Los_Angeles', 'Pacific/Kiritimati']) {
      process.env.TZ = zone;
      const lastMinute = new Date(2026, 11, 31, 23, 59);
      const midnight = new Date(2027, 0, 1, 0, 0);
      assert.equal(dateKey(lastMinute), '2026-12-31', zone);
      assert.equal(dateKey(midnight), '2027-01-01', zone);
      const { data } = addExpense(withBudget(10000), expense(5, { now: lastMinute }));
      assert.equal(moneyLeft(data, lastMinute), 9000, zone);
      assert.equal(moneyLeft(data, midnight), 10000, zone);
      assert.equal(data.expenses.length, 1);
    }
    process.env.TZ = 'Asia/Jerusalem';
    const { data } = addExpense(withBudget(10000), expense(5, { now: new Date(2026, 11, 31, 23, 59) }));
    process.env.TZ = 'America/Los_Angeles';
    assert.equal(moneyLeft(data, new Date(2026, 11, 31, 12)), 9000, 'moving timezone does not move the expense');
  } finally {
    if (before === undefined) delete process.env.TZ;
    else process.env.TZ = before;
  }
});

test('the same month of another year does not count', () => {
  assert.equal(moneyLeft(sample(), new Date(2027, 11, 15)), 150000);
});

test('AC13: overspending is allowed, exactly 0 is not negative', () => {
  const zero = addExpense(withBudget(1000), expense(5)).data;
  assert.equal(moneyLeft(zero, december), 0);
  assert.equal(moneyLeft(addExpense(zero, expense(6, { amountAgorot: 1 })).data, december), -1);
});

test('AC26, AC27: own categories', () => {
  const { data } = addCategory(freeze(sample()), { id: id(5), title: '  Книги  и журналы ' });
  assert.deepEqual(data.categories.at(-1), { id: id(5), title: 'Книги и журналы' });
  assert.ok(isValidData(data));

  const error = (title) => addCategory(sample(), { id: id(5), title }).error;
  assert.equal(error('a'.repeat(30)), undefined);
  assert.equal(error('🙂'.repeat(30)), undefined);
  assert.equal(error('constructor'), undefined);
  assert.equal(error('a'.repeat(31)), 'titleTooLong');
  for (const title of ['', '   ', '\u200f\u200b']) assert.equal(error(title), 'titleEmpty');
  for (const title of ['cat', ' CAT ', 'продукты', 'אחר', 'ЗДОРОВЬЕ и  аптека']) assert.equal(error(title), 'titleTaken', title);

  let full = sample();
  for (let n = 1; n < 12; n += 1) full = addCategory(full, { id: id(10 + n), title: `c${n}` }).data;
  assert.equal(full.categories.length, 12);
  assert.ok(isValidData(full));
  assert.deepEqual(addCategory(full, { id: id(50), title: 'more' }), { error: 'tooManyCategories' });
});

test('AC28: rename keeps expenses, remove only when unused', () => {
  const renamed = renameCategory(freeze(sample()), { id: id(1), title: 'CAT' }).data;
  assert.equal(renamed.categories[0].title, 'CAT');
  assert.deepEqual(renamed.expenses, sample().expenses);
  assert.equal(renameCategory(sample(), { id: id(1), title: 'Другое' }).error, 'titleTaken');
  assert.equal(renameCategory(sample(), { id: id(9), title: 'x' }).error, 'changed');
  assert.equal(removeCategory(sample(), id(1)).error, 'categoryInUse');
  assert.equal(removeCategory(sample(), id(9)).error, 'changed');
  const unused = deleteLastExpense(sample(), id(4), december).data;
  assert.deepEqual(removeCategory(unused, id(1)).data.categories, []);
});

test('AC29-AC31: monthly payments', () => {
  const { data } = addPayment(freeze(sample()), { id: id(5), title: ' Rent ', amountAgorot: 5000 });
  assert.ok(isValidData(data));
  assert.equal(paymentsTotal(data), 205000);
  assert.equal(moneyLeft(data, december), 350000 - 205000 - 1750);

  const changed = changePayment(data, { id: id(5), title: 'Phone', amountAgorot: 7000 }).data;
  assert.deepEqual(changed.monthlyPayments[1], { id: id(5), title: 'Phone', amountAgorot: 7000 });
  assert.equal(removePayment(changed, id(2)).data.monthlyPayments.length, 1);
  for (const title of ['', 'a'.repeat(31)]) {
    assert.ok(addPayment(data, { id: id(6), title, amountAgorot: 1 }).error);
    assert.ok(changePayment(data, { id: id(5), title, amountAgorot: 1 }).error);
  }
  assert.equal(changePayment(data, { id: id(9), title: 'x', amountAgorot: 1 }).error, 'changed');
  assert.equal(removePayment(data, id(9)).error, 'changed');

  let full = withBudget(1);
  for (let n = 1; n <= 20; n += 1) full = addPayment(full, { id: id(n), title: 'p', amountAgorot: 1 }).data;
  assert.ok(isValidData(full));
  assert.equal(moneyLeft(full, december), -19);
  assert.deepEqual(addPayment(full, { id: id(50), title: 'p', amountAgorot: 1 }), { error: 'tooManyPayments' });
});

test('AC32: delete last, then undo restores the same record in the same place', () => {
  const data = freeze(sample());
  assert.equal(lastExpense(data, december).id, id(4));
  const deleted = deleteLastExpense(data, id(4), december);
  assert.equal(deleted.data.expenses.length, 1);
  assert.deepEqual(restoreExpense(deleted.data, deleted.undo).data, data);
});

test('AC32: the place is kept when a newer entry belongs to another month', () => {
  const data = sample();
  data.expenses.push({ id: id(5), amountAgorot: 1, category: 'food', date: '2027-01-02', note: '' });
  const deleted = deleteLastExpense(data, id(4), december);
  assert.deepEqual(deleted.data.expenses.map((e) => e.id), [id(3), id(5)]);
  assert.deepEqual(restoreExpense(deleted.data, deleted.undo).data, data);
});

test('AC32: undo keeps what another tab saved in between', () => {
  const deleted = deleteLastExpense(sample(), id(4), december);
  const other = addExpense(deleted.data, expense(5)).data;
  const restored = restoreExpense(other, deleted.undo).data;
  assert.deepEqual(restored.expenses.map((e) => e.id), [id(3), id(4), id(5)]);
  assert.ok(isValidData(restored));

  assert.equal(restoreExpense(sample(), deleted.undo).error, 'undoFailed', 'already there');
  const removed = removeCategory(deleted.data, id(1)).data;
  assert.equal(restoreExpense(removed, deleted.undo).error, 'undoFailed', 'its category is gone');
});

test('AC12, AC32: only the expense she was shown is deleted', () => {
  assert.equal(deleteLastExpense(sample(), id(3), december).error, 'changed');
  assert.equal(deleteLastExpense(sample(), id(4), january).error, 'changed');
  assert.equal(lastExpense(sample(), january), null);
});

test('AC19: the shared validator', () => {
  assert.ok(isValidData(sample()));
  for (const [name, data] of invalidData()) assert.equal(isValidData(data), false, name);
});

test('a category named like a built-in one stays readable if the built-in wording changes later', () => {
  const data = sample();
  data.categories[0].title = 'Другое';
  assert.ok(isValidData(data));
});
