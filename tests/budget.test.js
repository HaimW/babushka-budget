import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addCategory, addExpense, addPayment, allMonths, allYears, changeExpense, changePayment, dateKey, deleteExpense,
  isNewMonth, isValidData, moneyLeft, monthFigures, openDays, paymentsTotal, perDay, readData,
  goalBalance, limitsNow, moveSavings, nextIncomes, removeCategory, removeGoal, saveGoal, searchExpenses, setLimit, yearFigures, removePayment, renameCategory, restoreExpense, setIncomes, skipsMonths, spendingByCategory, startMonth,
} from '../site/budget.js';
import { id, income, invalidData, sample, version1, version2 } from './helpers.js';

const december = new Date(2026, 11, 15, 12);
const january = new Date(2027, 0, 1, 0, 0);
const expense = (n, more) => ({ id: id(n), amountAgorot: 1000, category: 'food', note: '', now: december, ...more });
const withBudget = (agorot, now = december) => setIncomes(null, { incomes: income(agorot), base: null, now }).data;
const freeze = (value) => {
  if (value && typeof value === 'object') Object.values(Object.freeze(value)).forEach(freeze);
  return value;
};

test('AC2: a first budget makes valid data', () => {
  const data = withBudget(350000);
  assert.ok(isValidData(data));
  assert.equal(moneyLeft(data), 350000);
});

test('AC3, AC40: changing the incomes keeps everything else, and money left is all incomes minus what went out', () => {
  const before = freeze(sample());
  assert.equal(moneyLeft(before), 250000 + 100000 - 200000 - 1750);
  const { data } = setIncomes(before, { incomes: income(300000), base: before.incomes, now: december });
  assert.deepEqual(data, { ...sample(), incomes: income(300000) });
  assert.equal(moneyLeft(data), 300000 - 200000 - 1750);
  assert.ok(isValidData({ ...sample(), incomes: income(0) }));
});

test('AC25, AC36: incomes are not saved over another tab, or into a month that has ended', () => {
  const save = (data, base, now) => setIncomes(data, { incomes: income(5), base, now }).error;
  assert.equal(save(sample(), income(1), december), 'changed');
  assert.equal(save(sample(), null, december), 'changed');
  assert.equal(save(null, income(1), december), 'changed');
  assert.equal(save(sample(), sample().incomes, january), 'newMonth');
});

test('AC41: a new month offers regular incomes again, and one-time ones by name only', () => {
  assert.deepEqual(nextIncomes(sample().incomes, () => id(90)), [
    { id: id(90), kind: 'insurance', title: '', amountAgorot: 0 }, ...income(250000), { id: id(71), kind: 'other', title: 'Gift', amountAgorot: 0 }]);
});

test('AC4, AC30, AC34: opening a month keeps the old one and carries budget and payments over', () => {
  const before = freeze(sample());
  assert.equal(isNewMonth(before, new Date(2026, 11, 31, 23, 59)), false);
  assert.equal(isNewMonth(before, january), true);
  const { data } = startMonth(before, { from: '2026-12', base: sample().incomes, incomes: income(360000), now: january });
  assert.ok(isValidData(data));
  assert.equal(data.month, '2027-01');
  assert.equal(moneyLeft(data), 360000 - 200000, 'unspent money does not carry over');
  assert.deepEqual(data.expenses, before.expenses);
  assert.deepEqual(data.closedMonths.at(-1), {
    month: '2026-12',
    incomes: [{ kind: 'pension', title: '', amountAgorot: 250000 }, { kind: 'other', title: 'Gift', amountAgorot: 100000 }],
    payments: [{ title: 'Rent', amountAgorot: 200000 }],
  });
  assert.deepEqual(allMonths(data), ['2027-01', '2026-12', '2026-11', '2026-10']);
});

test('AC34: a month is opened once, and only when the calendar has moved on', () => {
  const start = (data, from, now) => startMonth(data, { from, base: sample().incomes, incomes: income(1), now }).error;
  assert.equal(start(sample(), '2026-12', december), 'changed');
  assert.equal(start(sample(), '2026-12', new Date(2026, 10, 1)), 'changed');
  assert.equal(start(sample(), '2026-11', january), 'changed', 'another tab already opened one');
  assert.equal(startMonth(sample(), { from: '2026-12', base: income(1), incomes: income(1), now: january }).error, 'changed');
  const later = startMonth(sample(), { from: '2026-12', base: sample().incomes, incomes: income(1), now: new Date(2027, 3, 9) }).data;
  assert.deepEqual(allMonths(later).slice(0, 2), ['2027-04', '2026-12'], 'months she skipped are not invented');
});

test('AC36: more than one month ahead needs a question first', () => {
  assert.equal(skipsMonths(sample(), january), false);
  assert.equal(skipsMonths(sample(), new Date(2027, 1, 1)), true);
  assert.equal(skipsMonths(sample(), new Date(2027, 11, 31)), true);
  assert.equal(skipsMonths(sample(), december), false);
});

test('AC35: later changes never alter a finished month', () => {
  let { data } = startMonth(sample(), { from: '2026-12', base: sample().incomes, incomes: income(360000), now: january });
  const finished = monthFigures(data, '2026-12');
  assert.equal(finished.left, moneyLeft(sample()));
  data = setIncomes(data, { incomes: income(100), base: data.incomes, now: january }).data;
  data = changePayment(data, { id: id(2), title: 'New', amountAgorot: 1 }).data;
  data = addExpense(data, expense(9, { now: january })).data;
  assert.deepEqual(monthFigures(data, '2026-12'), finished);
  assert.deepEqual(monthFigures(data, '2026-11'), {
    month: '2026-11', incomes: [{ kind: 'pension', title: '', amountAgorot: 320000 }], income: 320000, payments: [{ title: 'Rent', amountAgorot: 190000 }],
    expenses: [sample().expenses[0]], spent: 7000, saved: 15000, left: 320000 - 190000 - 7000 - 15000,
  });
  assert.equal(monthFigures(data, '2026-09'), null);
});

test('AC36: nothing is recorded until she opens the new month; a clock set back stays in the open month', () => {
  assert.deepEqual(addExpense(sample(), expense(9, { now: january })), { error: 'newMonth' });
  const { data } = addExpense(sample(), expense(9, { now: new Date(2026, 9, 20) }));
  assert.equal(data.expenses.at(-1).date, '2026-12-01');
  assert.ok(isValidData(data));
});

test('AC37: data from the first version is read without loss', () => {
  const data = readData(freeze(version1()), january);
  assert.ok(isValidData(data));
  const { version, budgetAgorot, ...rest } = version1();
  assert.equal(monthFigures(data, '2026-12').income, budgetAgorot);
  for (const key of Object.keys(rest)) assert.deepEqual(data[key], rest[key], key);
  assert.deepEqual(allMonths(data), ['2026-12', '2026-10']);
  assert.equal(monthFigures(data, '2026-10').left, 350000 - 200000 - 900);
  assert.equal(readData({ ...version1(), expenses: [] }, january).month, '2027-01');
  assert.deepEqual(readData(sample(), january), sample());
});

test('AC5: category is required and must exist, note is optional', () => {
  assert.equal(addExpense(sample(), expense(5, { category: id(1) })).data.expenses.length, 4);
  for (const category of [null, 'Cat', id(2), '__proto__', 'constructor']) {
    assert.deepEqual(addExpense(sample(), expense(5, { category })), { error: 'noCategory' });
  }
  assert.equal(addExpense(sample(), expense(5, { note: ' milk ' })).data.expenses.at(-1).note, 'milk');
  assert.ok(isValidData(addExpense(sample(), expense(5, { note: '🙂'.repeat(200) })).data));
  assert.deepEqual(addExpense(sample(), expense(5, { note: 'a'.repeat(201) })), { error: 'noteTooLong' });
});

test('AC42: the old "household bills" is no longer offered, but expenses recorded with it stay', () => {
  assert.equal(addExpense(sample(), expense(5, { category: 'bills' })).error, 'noCategory');
  const data = sample();
  data.expenses.at(-1).category = 'bills';
  assert.ok(isValidData(data));
  const deleted = deleteExpense(data, data.expenses.find((e) => e.id === id(4)));
  assert.deepEqual(restoreExpense(deleted.data, deleted.undo).data, data);
  assert.equal(addExpense(sample(), expense(5, { category: 'propertyTax' })).error, undefined);
});

test('AC37, AC41: after the first version, a new month asks about pension and National Insurance', () => {
  const { incomes } = readData(version1(), december);
  let n = 90;
  const next = nextIncomes(incomes, () => id(n++));
  assert.deepEqual(next.map((i) => [i.kind, i.amountAgorot]), [['pension', 0], ['insurance', 0], ['other', 0]]);
  assert.ok(isValidData({ ...sample(), incomes: next }));
});

test('AC10: 100.00 minus 0.10 and 0.20 is exactly 99.70', () => {
  let data = withBudget(10000);
  data = addExpense(data, expense(5, { amountAgorot: 10 })).data;
  data = addExpense(data, expense(6, { amountAgorot: 20 })).data;
  assert.equal(moneyLeft(data), 9970);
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
      assert.equal(moneyLeft(data), 9000, zone);
      assert.equal(isNewMonth(data, lastMinute), false, zone);
      assert.equal(isNewMonth(data, midnight), true, zone);
    }
    process.env.TZ = 'Asia/Jerusalem';
    const { data } = addExpense(withBudget(10000), expense(5, { now: new Date(2026, 11, 31, 23, 59) }));
    process.env.TZ = 'America/Los_Angeles';
    assert.equal(moneyLeft(readData(data, new Date(2026, 11, 31, 12))), 9000, 'moving timezone does not move the expense');
  } finally {
    if (before === undefined) delete process.env.TZ;
    else process.env.TZ = before;
  }
});

test('the same month of another year does not count', () => {
  const nextYear = new Date(2027, 11, 15);
  const { data } = startMonth(sample(), { from: '2026-12', base: sample().incomes, incomes: income(350000), now: nextYear });
  assert.equal(moneyLeft(data), 150000);
});

test('AC13: overspending is allowed, exactly 0 is not negative', () => {
  const zero = addExpense(withBudget(1000), expense(5)).data;
  assert.equal(moneyLeft(zero), 0);
  assert.equal(moneyLeft(addExpense(zero, expense(6, { amountAgorot: 1 })).data), -1);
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
  const unused = deleteExpense(sample(), sample().expenses.find((e) => e.id === id(4))).data;
  assert.deepEqual(removeCategory(unused, id(1)).data.categories, []);
});

test('AC29-AC31: monthly payments', () => {
  const { data } = addPayment(freeze(sample()), { id: id(5), title: ' Rent ', amountAgorot: 5000 });
  assert.ok(isValidData(data));
  assert.equal(paymentsTotal(data), 205000);
  assert.equal(moneyLeft(data), 350000 - 205000 - 1750);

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
  assert.equal(moneyLeft(full), -19);
  assert.deepEqual(addPayment(full, { id: id(50), title: 'p', amountAgorot: 1 }), { error: 'tooManyPayments' });
});

test('AC32: delete last, then undo restores the same record in the same place', () => {
  const data = freeze(sample());
  const deleted = deleteExpense(data, data.expenses.find((e) => e.id === id(4)));
  assert.equal(deleted.data.expenses.length, 2);
  assert.deepEqual(restoreExpense(deleted.data, deleted.undo).data, data);
});

test('AC32: undo is refused when its month is not in the data any more', () => {
  const deleted = deleteExpense(sample(), sample().expenses.find((e) => e.id === id(4)));
  assert.equal(restoreExpense(withBudget(1, january), deleted.undo).error, 'undoFailed');
  const { data } = startMonth(deleted.data, { from: '2026-12', base: sample().incomes, incomes: income(1), now: january });
  assert.equal(restoreExpense(data, deleted.undo).error, 'undoFailed', 'AC35: a finished month never changes');
});

test('AC32: undo keeps what another tab saved in between', () => {
  const deleted = deleteExpense(sample(), sample().expenses.find((e) => e.id === id(4)));
  const other = addExpense(deleted.data, expense(5)).data;
  const restored = restoreExpense(other, deleted.undo).data;
  assert.deepEqual(restored.expenses.map((e) => e.id), [id(6), id(3), id(4), id(5)]);
  assert.ok(isValidData(restored));

  assert.equal(restoreExpense(sample(), deleted.undo).error, 'undoFailed', 'already there');
  const removed = removeCategory(deleted.data, id(1)).data;
  assert.equal(restoreExpense(removed, deleted.undo).error, 'undoFailed', 'its category is gone');
});

test('AC35, AC49: an expense of a finished month cannot be changed or deleted', () => {
  const old = sample().expenses[0];
  const edit = { base: old, amountAgorot: 1, category: 'food', note: '', date: '2026-12-02', now: december };
  assert.equal(deleteExpense(sample(), old).error, 'changed');
  assert.equal(changeExpense(sample(), edit).error, 'changed');
});

test('AC49: any expense of this month can be changed, in its place', () => {
  const data = freeze(sample());
  const base = data.expenses[1];
  const edit = (more) => changeExpense(data, { base, amountAgorot: 5000, category: 'water', note: ' x ', date: '2026-12-10', now: december, ...more });
  const changed = edit().data;
  assert.deepEqual(changed.expenses[1], { id: base.id, amountAgorot: 5000, category: 'water', date: '2026-12-10', note: 'x' });
  assert.deepEqual([changed.expenses[0], changed.expenses[2]], [data.expenses[0], data.expenses[2]]);
  assert.ok(isValidData(changed));
  assert.equal(edit({ category: 'nope' }).error, 'noCategory');
  assert.equal(edit({ note: 'a'.repeat(201) }).error, 'noteTooLong');
  for (const date of ['2026-11-30', '2026-12-16', '2027-01-01', '']) assert.equal(edit({ date }).error, 'changed', date);
  // Another tab changed or deleted it in between.
  const args = { base, amountAgorot: 1, category: 'food', note: '', date: base.date, now: december };
  assert.equal(changeExpense(changed, args).error, 'changed');
  assert.equal(deleteExpense(changed, base).error, 'changed');
  assert.equal(changeExpense(deleteExpense(data, base).data, args).error, 'changed');
});

test('AC42, AC49: an old household bill can be corrected and keep its category', () => {
  const data = sample();
  data.expenses[1].category = 'bills';
  const edit = { base: data.expenses[1], amountAgorot: 7, category: 'bills', note: '', date: '2026-12-01', now: december };
  assert.ok(isValidData(changeExpense(data, edit).data));
});

test('AC50: an expense can have an earlier day of the open month', () => {
  assert.deepEqual(openDays(sample(), new Date(2026, 11, 3)), ['2026-12-03', '2026-12-02', '2026-12-01']);
  assert.deepEqual(openDays(sample(), new Date(2026, 9, 20)), ['2026-12-01'], 'clock set back');
  const add = (date) => addExpense(sample(), expense(9, { date }));
  assert.equal(add('2026-12-02').data.expenses.at(-1).date, '2026-12-02');
  assert.equal(add(null).data.expenses.at(-1).date, '2026-12-15');
  for (const date of ['2026-12-16', '2026-11-30']) assert.equal(add(date).error, 'changed');
});

test('AC51: spending by category, beside the month before', () => {
  const data = sample();
  data.expenses.push({ id: id(5), amountAgorot: 600, category: 'food', date: '2026-12-05', note: '' });
  assert.deepEqual(spendingByCategory(data, '2026-12'), { previous: '2026-11', rows: [
    { category: 'food', amountAgorot: 1850, before: 0 },
    { category: id(1), amountAgorot: 500, before: 0 },
    { category: 'gifts', amountAgorot: 0, before: 7000 },
  ] });
  assert.deepEqual(spendingByCategory(data, '2026-10'), { previous: null, rows: [] });
});

test('AC52: money per day, whole shekels, today included', () => {
  const data = withBudget(100000);
  assert.equal(perDay(data, new Date(2026, 11, 22)), 10000);
  assert.equal(perDay(data, new Date(2026, 11, 29)), 33300);
  assert.equal(perDay(data, new Date(2026, 11, 31)), 0, 'the last day needs no division');
  assert.equal(perDay(data, january), 0);
  assert.equal(perDay(addExpense(data, expense(5, { amountAgorot: 200000 })).data, december), 0);
});

test('AC19: the shared validator', () => {
  assert.ok(isValidData(sample()));
  for (const [name, data] of invalidData()) assert.equal(readData(data, december), null, name);
});

test('a category named like a built-in one stays readable if the built-in wording changes later', () => {
  const data = sample();
  data.categories[0].title = 'Другое';
  assert.ok(isValidData(data));
});

test('AC58: data from before limits and goals is read without loss', () => {
  assert.deepEqual(readData(freeze(version2()), december), { ...sample(), limits: [], goals: [] });
});

test('AC59: a limit is set, changed and removed, and goes with its category', () => {
  const data = freeze(sample());
  const set = (category, amountAgorot, base) => setLimit(data, { category, amountAgorot, base });
  assert.ok(isValidData(set('water', 5000, null).data));
  assert.deepEqual(set('food', 1, 150000).data.limits.at(-1), { category: 'food', amountAgorot: 1 });
  assert.equal(set('food', null, 150000).data.limits.length, 1);
  assert.equal(set('food', 1, null).error, 'changed', 'set in another tab');
  assert.equal(set('bills', 1, null).error, 'changed');
  const unused = { ...sample(), expenses: [] };
  assert.ok(isValidData(removeCategory(unused, id(1)).data));
});

test('AC59: near from 80%, over only above the limit, this month only', () => {
  const state = (limit, ...spent) => {
    let data = { ...sample(), expenses: sample().expenses.slice(0, 1), limits: [{ category: 'gifts', amountAgorot: limit }] };
    spent.forEach((amountAgorot, n) => { data = addExpense(data, expense(20 + n, { category: 'gifts', amountAgorot })).data; });
    return limitsNow(data)[0].state;
  };
  assert.equal(state(1000), 'ok');
  assert.equal(state(1000, 799), 'ok');
  assert.equal(state(1000, 500, 300), 'near');
  assert.equal(state(1000, 1000), 'near');
  assert.equal(state(1000, 1001), 'over');
  assert.deepEqual(limitsNow(sample()).map((l) => [l.category, l.spent, l.state]), [['food', 1250, 'ok'], [id(1), 500, 'near']]);
});

test('AC60: savings leave this month, and come back to it', () => {
  const data = freeze(sample());
  const left = moneyLeft(data);
  const november = monthFigures(data, '2026-11');
  const move = (from, amountAgorot) => moveSavings(from, { id: id(60), amountAgorot });
  let now = move(data, 3000).data;
  assert.ok(isValidData(now));
  assert.equal(moneyLeft(now), left - 3000);
  assert.equal(goalBalance(now.goals[0]), 23000);
  now = move(now, 1000).data;
  assert.deepEqual(now.goals[0].months.at(-1), { month: '2026-12', amountAgorot: 4000 });
  now = move(now, -23500).data;
  assert.ok(isValidData(now));
  assert.equal(moneyLeft(now), left + 19500);
  assert.equal(move(now, -501).error, 'notEnoughSaved');
  assert.equal(move(data, left + 1).error, 'notEnoughLeft');
  assert.equal(moneyLeft(move(data, left).data), 0);
  assert.deepEqual(move(move(data, 5).data, -5).data, data);
  assert.deepEqual(monthFigures(now, '2026-11'), november);
  assert.equal(moveSavings(data, { id: id(61), amountAgorot: 5 }).error, 'changed', 'a removed goal');
});

test('AC60: goals are added, changed and removed without touching finished months', () => {
  const data = freeze(sample());
  const add = (from, n, title = 'New') => saveGoal(from, { id: id(n), title, targetAgorot: 100, isNew: true });
  assert.ok(isValidData(add(data, 90).data));
  assert.equal(add(data, 90, ' ').error, 'titleEmpty');
  let full = data;
  for (let n = 0; n < 5; n += 1) full = add(full, 90 + n).data;
  assert.ok(isValidData(full));
  assert.equal(add(full, 99).error, 'tooManyGoals');
  assert.equal(saveGoal(data, { id: id(60), title: 'Bike', targetAgorot: 7, isNew: false }).data.goals[0].title, 'Bike');
  assert.equal(saveGoal(data, { id: id(61), title: 'Bike', targetAgorot: 7, isNew: false }).error, 'changed');

  const removed = removeGoal(data, { id: id(60), balance: 20000 }).data;
  assert.ok(isValidData(removed));
  assert.equal(moneyLeft(removed), moneyLeft(data) + 20000);
  assert.deepEqual(monthFigures(removed, '2026-11'), monthFigures(data, '2026-11'));
  assert.equal(removeGoal(data, { id: id(60), balance: 1 }).error, 'changed');
  assert.deepEqual(removeGoal(add(data, 90).data, { id: id(90), balance: 0 }).data, data, 'never used: gone completely');
});

test('AC61: search in notes and category names, in all months', () => {
  const names = (c) => ({ food: ['אוכל', 'Продукты'], gifts: ['מתנות', 'Подарки'], [id(1)]: ['Ёж'] })[c];
  const found = (query) => searchExpenses(sample(), query, names).map((e) => e.id);
  assert.deepEqual(found('OLD'), [id(6)]);
  assert.deepEqual(found('подар'), [id(6)]);
  assert.deepEqual(found('еж хлеб'), [id(4)]);
  assert.deepEqual(found('еж old'), []);
  assert.deepEqual(found('о'), [id(4), id(3), id(6)].filter((x) => found('о').includes(x)), 'newest first');
  assert.deepEqual(found('  '), []);
  assert.deepEqual(found('.*'), []);
});

test('AC62: a year with its months and totals', () => {
  assert.deepEqual(allYears(sample()), ['2026']);
  const { months, totals } = yearFigures(sample(), '2026');
  assert.deepEqual(months.map((m) => m.month), ['2026-10', '2026-11', '2026-12']);
  assert.deepEqual(months[1], { month: '2026-11', income: 320000, out: 197000, saved: 15000, left: 108000 });
  assert.equal(totals.left, totals.income - totals.out - totals.saved);
  const next = startMonth(sample(), { from: '2026-12', base: sample().incomes, incomes: income(5), now: january }).data;
  assert.deepEqual(allYears(next), ['2027', '2026']);
  assert.deepEqual(yearFigures(next, '2026').totals, totals);
});
