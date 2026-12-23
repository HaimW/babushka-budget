// The shape of the data and every rule about it. No browser, storage or clock in here.
// Each change takes the current data and returns { data, ... } or { error: <key in text.js> }.
import { MAX_AGOROT, isAmount, isIncomeAmount } from './money.js';
import { text } from './text.js';

export const BUILT_IN_CATEGORIES = [
  'food', 'health', 'electricity', 'water', 'propertyTax', 'internet', 'tv', 'mobile', 'gardening',
  'vet', 'dogFood', 'transport', 'gifts', 'other',
];
// No longer offered, but expenses recorded with it must stay readable. Never remove a key from here.
const RETIRED_CATEGORIES = ['bills'];
/** Each month asks about the regular ones. An income without a title of its own shows the name of its kind. */
export const REGULAR_INCOMES = ['pension', 'insurance'];
export const INCOME_KINDS = [...REGULAR_INCOMES, 'other'];
export const MAX_INCOMES = 12;
export const MAX_CATEGORIES = 12;
export const MAX_PAYMENTS = 20;
export const MAX_GOALS = 6;
const MAX_TITLE = 30;
const MAX_NOTE = 200;

const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

// --- Dates: always the PC's local calendar, never toISOString() ---

export function dateKey(now) {
  const year = String(now.getFullYear()).padStart(4, '0');
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function isDateKey(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

const monthOf = (date) => date.slice(0, 7);
const isMonthKey = (value) => typeof value === 'string' && isDateKey(`${value}-01`);

/** True once the calendar has passed the open month. She then opens the new one herself. */
export const isNewMonth = (data, now) => monthOf(dateKey(now)) > data.month;

// --- Titles ---

const lengthOf = (value) => [...value].length;
export const cleanTitle = (value) => value.replace(/\s+/g, ' ').trim();
const titleKey = (value) => cleanTitle(value).normalize('NFC').toLowerCase();

export function titleError(title) {
  // Needs something she can see: invisible marks alone would make a blank button.
  if (!/[\p{L}\p{N}\p{P}\p{S}]/u.test(title)) return 'titleEmpty';
  if (lengthOf(title) > MAX_TITLE) return 'titleTooLong';
  return null;
}

function categoryTitleError(data, title, ownId) {
  const error = titleError(title);
  if (error) return error;
  const key = titleKey(title);
  const taken = data.categories.some((c) => c.id !== ownId && titleKey(c.title) === key)
    || Object.values(text).some((t) => BUILT_IN_CATEGORIES.some((c) => titleKey(t[`cat.${c}`]) === key));
  return taken ? 'titleTaken' : null;
}

// --- Validation, shared by storage and import ---

export function hasExactly(value, keys) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false;
  const own = Object.keys(value);
  return own.length === keys.length && keys.every((key) => Object.hasOwn(value, key));
}

export function isValidData(data) {
  const fields = ['version', 'month', 'incomes', 'categories', 'monthlyPayments', 'closedMonths', 'expenses', 'limits', 'goals'];
  if (!hasExactly(data, fields)) return false;
  const { version, month, incomes, categories, monthlyPayments, closedMonths, expenses, limits, goals } = data;
  if (version !== 3 || !isMonthKey(month)) return false;
  if (!Array.isArray(incomes) || incomes.length > MAX_INCOMES) return false;
  if (!Array.isArray(categories) || categories.length > MAX_CATEGORIES) return false;
  if (!Array.isArray(monthlyPayments) || monthlyPayments.length > MAX_PAYMENTS) return false;
  if (!Array.isArray(expenses)) return false;

  const ids = new Set();
  const isNewId = (id) => {
    if (typeof id !== 'string' || !UUID.test(id) || ids.has(id)) return false;
    ids.add(id);
    return true;
  };
  const isTitle = (title) => typeof title === 'string' && title === cleanTitle(title) && !titleError(title);

  // A clash with a built-in title is checked when she types a title, not here: otherwise
  // rewording a built-in category later could make her saved data unreadable.
  const titles = new Set();
  const isCategory = (c) => {
    if (!hasExactly(c, ['id', 'title']) || !isNewId(c.id) || !isTitle(c.title)) return false;
    if (titles.has(titleKey(c.title))) return false;
    titles.add(titleKey(c.title));
    return true;
  };
  const isPayment = (p) => hasExactly(p, ['id', 'title', 'amountAgorot'])
    && isNewId(p.id) && isTitle(p.title) && isAmount(p.amountAgorot);
  const isIncomeRecord = (i) => INCOME_KINDS.includes(i.kind) && (i.title === '' || isTitle(i.title))
    && isIncomeAmount(i.amountAgorot);
  const isIncome = (i) => hasExactly(i, ['id', 'kind', 'title', 'amountAgorot']) && isNewId(i.id) && isIncomeRecord(i);
  if (!incomes.every(isIncome) || !categories.every(isCategory) || !monthlyPayments.every(isPayment)) return false;

  // Oldest first, each month once, all before the open one.
  const months = new Set();
  let previous = '';
  const isClosedPayment = (p) => hasExactly(p, ['title', 'amountAgorot']) && isTitle(p.title) && isAmount(p.amountAgorot);
  const isClosedIncome = (i) => hasExactly(i, ['kind', 'title', 'amountAgorot']) && isIncomeRecord(i);
  const isClosedMonth = (c) => {
    if (!hasExactly(c, ['month', 'incomes', 'payments']) || !isMonthKey(c.month)) return false;
    if (!Array.isArray(c.incomes) || c.incomes.length > MAX_INCOMES || !c.incomes.every(isClosedIncome)) return false;
    if (c.month <= previous || c.month >= month) return false;
    if (!Array.isArray(c.payments) || c.payments.length > MAX_PAYMENTS || !c.payments.every(isClosedPayment)) return false;
    previous = c.month;
    months.add(c.month);
    return true;
  };
  if (!Array.isArray(closedMonths) || !closedMonths.every(isClosedMonth)) return false;
  months.add(month);

  const known = new Set([...BUILT_IN_CATEGORIES, ...RETIRED_CATEGORIES, ...categories.map((c) => c.id)]);
  const isExpense = (e) => hasExactly(e, ['id', 'amountAgorot', 'category', 'date', 'note'])
    && isNewId(e.id) && isAmount(e.amountAgorot) && known.has(e.category) && isDateKey(e.date) && months.has(monthOf(e.date))
    && typeof e.note === 'string' && lengthOf(e.note) <= MAX_NOTE;
  if (!expenses.every(isExpense)) return false;

  // At most one limit for each category she can choose.
  const limitable = new Set([...BUILT_IN_CATEGORIES, ...categories.map((c) => c.id)]);
  const isLimit = (l) => hasExactly(l, ['category', 'amountAgorot']) && isAmount(l.amountAgorot) && limitable.delete(l.category);
  if (!Array.isArray(limits) || !limits.every(isLimit)) return false;

  // What went in (or, negative, came out) each month, oldest first. It can never go below nothing.
  const isGoal = (g) => {
    if (!hasExactly(g, ['id', 'title', 'targetAgorot', 'done', 'months']) || !isNewId(g.id) || !isTitle(g.title)) return false;
    if (!isAmount(g.targetAgorot) || typeof g.done !== 'boolean' || !Array.isArray(g.months)) return false;
    let last = '';
    let balance = 0;
    const isPart = (p) => {
      if (!hasExactly(p, ['month', 'amountAgorot']) || !Number.isInteger(p.amountAgorot) || p.amountAgorot === 0) return false;
      if (!months.has(p.month) || p.month <= last) return false;
      last = p.month;
      balance += p.amountAgorot;
      return balance >= 0 && balance <= MAX_AGOROT;
    };
    return g.months.every(isPart) && (!g.done || balance === 0);
  };
  return Array.isArray(goals) && goals.every(isGoal) && goals.filter((g) => !g.done).length <= MAX_GOALS;
}

// --- Reading older data ---

const closeMonth = (month, incomes, payments) => ({
  month,
  incomes: incomes.map(({ kind, title, amountAgorot }) => ({ kind, title, amountAgorot })),
  payments: payments.map(({ title, amountAgorot }) => ({ title, amountAgorot })),
});

// Fixed, so reading the same old data twice gives the same result.
const OLD_BUDGET_ID = '00000000-0000-4000-8000-00000000b0d9';

/** Version 1 had no months or incomes: one amount and one list of payments applied to all months. */
function fromVersion1(old, now) {
  if (!hasExactly(old, ['version', 'budgetAgorot', 'categories', 'monthlyPayments', 'expenses'])) return null;
  if (!Array.isArray(old.expenses) || !old.expenses.every((e) => isDateKey(e?.date))) return null;
  if (!Array.isArray(old.monthlyPayments) || !old.monthlyPayments.every((p) => p !== null && typeof p === 'object')) return null;
  const months = [...new Set(old.expenses.map((e) => monthOf(e.date)))].sort();
  const month = months.pop() ?? monthOf(dateKey(now));
  const { budgetAgorot, ...rest } = old;
  if (!isAmount(budgetAgorot)) return null;
  const incomes = [{ id: OLD_BUDGET_ID, kind: 'other', title: '', amountAgorot: budgetAgorot }];
  const closedMonths = months.map((m) => closeMonth(m, incomes, old.monthlyPayments));
  return { ...rest, version: 2, month, incomes, closedMonths };
}

/** Version 2 had no limits and no goals. */
function fromVersion2(old) {
  if (Object.hasOwn(old, 'limits') || Object.hasOwn(old, 'goals')) return null;
  return { ...old, version: 3, limits: [], goals: [] };
}

/** Returns valid data in today's format, or null. Every stored value and backup is read through here. */
export function readData(value, now) {
  let data = value?.version === 1 ? fromVersion1(value, now) : value;
  if (data?.version === 2) data = fromVersion2(data);
  return isValidData(data) ? data : null;
}

// --- Figures ---

const sum = (items) => items.reduce((total, item) => total + item.amountAgorot, 0);

export const paymentsTotal = (data) => sum(data.monthlyPayments);

/** All months she has, newest first. */
export const allMonths = (data) => [data.month, ...data.closedMonths.map((c) => c.month).reverse()];

/** One month's figures, or null if there is no such month. `left` is negative when she spent more than came in. */
export function monthFigures(data, month) {
  const { incomes, payments } = month === data.month
    ? { incomes: data.incomes, payments: data.monthlyPayments }
    : data.closedMonths.find((c) => c.month === month) ?? {};
  if (!payments) return null;
  const expenses = data.expenses.filter((e) => monthOf(e.date) === month);
  const spent = sum(expenses);
  const income = sum(incomes);
  const saved = sum(data.goals.flatMap((g) => g.months.filter((p) => p.month === month)));
  return { month, incomes, income, payments, expenses, spent, saved, left: income - sum(payments) - spent - saved };
}

export const moneyLeft = (data) => monthFigures(data, data.month).left;

/** Whole shekels, in agorot, she can spend each day until the month ends, today included. 0 when it says nothing. */
export function perDay(data, now) {
  if (monthOf(dateKey(now)) !== data.month) return 0;
  const days = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate() - now.getDate() + 1;
  return days > 1 ? Math.max(0, Math.floor(moneyLeft(data) / days / 100) * 100) : 0;
}

/** Spending by category, largest first, beside the month before it in her list, if there is one. */
export function spendingByCategory(data, month) {
  const months = allMonths(data);
  const previous = months[months.indexOf(month) + 1] ?? null;
  const totals = new Map();
  const add = (which, field) => {
    for (const { category, amountAgorot } of monthFigures(data, which).expenses) {
      const row = totals.get(category) ?? { category, amountAgorot: 0, before: 0 };
      row[field] += amountAgorot;
      totals.set(category, row);
    }
  };
  add(month, 'amountAgorot');
  if (previous) add(previous, 'before');
  return { previous, rows: [...totals.values()].sort((a, b) => b.amountAgorot - a.amountAgorot || b.before - a.before) };
}

/** What is left of each limit this month, in the order the categories are shown. */
export function limitsNow(data) {
  const { expenses } = monthFigures(data, data.month);
  const order = [...BUILT_IN_CATEGORIES, ...data.categories.map((c) => c.id)];
  return data.limits.map(({ category, amountAgorot: limit }) => {
    const spent = sum(expenses.filter((e) => e.category === category));
    return { category, limit, spent, state: spent > limit ? 'over' : spent * 5 >= limit * 4 ? 'near' : 'ok' };
  }).sort((a, b) => order.indexOf(a.category) - order.indexOf(b.category));
}

export const goalBalance = (goal) => sum(goal.months);

/** Years she has, newest first, as text. */
export const allYears = (data) => [...new Set(allMonths(data).map((m) => m.slice(0, 4)))];

/** The months of one year, oldest first, and their totals. `out` is monthly payments and expenses together. */
export function yearFigures(data, year) {
  const months = allMonths(data).filter((m) => m.startsWith(`${year}-`)).reverse().map((month) => {
    const { income, payments, spent, saved, left } = monthFigures(data, month);
    return { month, income, out: sum(payments) + spent, saved, left };
  });
  const totals = { income: 0, out: 0, saved: 0, left: 0 };
  for (const m of months) for (const key of Object.keys(totals)) totals[key] += m[key];
  return { year, months, totals };
}

const searchKey = (value) => value.normalize('NFC').toLowerCase().replaceAll('\u0451', '\u0435'); // Russian yo is often typed as ye

/**
 * Expenses of all months that hold every word she typed, in the note or the category's name,
 * newest first. `namesOf` gives the names of a category in all languages.
 */
export function searchExpenses(data, query, namesOf) {
  const words = searchKey(query).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const names = new Map();
  const nameKey = (category) => {
    if (!names.has(category)) names.set(category, searchKey(namesOf(category).join('\n')));
    return names.get(category);
  };
  return newestFirst(data.expenses.filter(({ category, note }) => {
    const all = `${nameKey(category)}\n${searchKey(note)}`;
    return words.every((word) => all.includes(word));
  }));
}

/** By date, and within a day the last one entered first. */
export const newestFirst = (expenses) => [...expenses].reverse().sort((a, b) => b.date.localeCompare(a.date));

/** Days an expense can have: the open month up to today, newest first. */
export function openDays(data, now) {
  const today = dateKey(now);
  // With the PC's clock set back, only the first day is sure to be in the open month.
  const last = monthOf(today) === data.month ? Number(today.slice(8)) : 1;
  return Array.from({ length: last }, (_, i) => `${data.month}-${String(last - i).padStart(2, '0')}`);
}

// --- Changes ---

/**
 * `base` is the list her form was opened with, or null on first use. If another tab has changed
 * the incomes since, this refuses rather than overwrite them. `now` only matters on first use.
 */
export function setIncomes(data, { incomes, base, now }) {
  if (data ? !sameIncomes(data, base) : base !== null) return { error: 'changed' };
  if (data && isNewMonth(data, now)) return { error: 'newMonth' };
  const rest = data ?? {
    version: 3, month: monthOf(dateKey(now)), categories: [], monthlyPayments: [], closedMonths: [], expenses: [], limits: [], goals: [],
  };
  return { data: { ...rest, incomes } };
}

const sameIncomes = (data, base) => JSON.stringify(data.incomes) === JSON.stringify(base);

/** Rows for the regular incomes missing from the list. */
export const missingRegular = (incomes, newId) => REGULAR_INCOMES
  .filter((kind) => !incomes.some((i) => i.kind === kind))
  .map((kind) => ({ id: newId(), kind, title: '', amountAgorot: 0 }));

/** What to offer for a new month: regular incomes as they were, the others by name with no amount. */
export const nextIncomes = (incomes, newId) => [
  ...missingRegular(incomes, newId),
  ...incomes.map((i) => (i.kind === 'other' ? { ...i, amountAgorot: 0 } : i)),
].slice(0, MAX_INCOMES);

/** More than one month ahead: she was away, or the PC's clock is wrong. Opening it cannot be undone. */
export function skipsMonths(data, now) {
  const [year, month] = data.month.split('-').map(Number);
  return (now.getFullYear() - year) * 12 + now.getMonth() + 1 - month > 1;
}

/** Closes the open month as it stands and opens the current one. `from` is the month she was shown. */
export function startMonth(data, { from, base, incomes, now }) {
  if (data.month !== from || !sameIncomes(data, base) || !isNewMonth(data, now)) return { error: 'changed' };
  const closed = closeMonth(data.month, data.incomes, data.monthlyPayments);
  return {
    data: { ...data, month: monthOf(dateKey(now)), incomes, closedMonths: [...data.closedMonths, closed] },
  };
}

const knowsCategory = (data, category) => BUILT_IN_CATEGORIES.includes(category)
  || data.categories.some((c) => c.id === category);

/** Without a `date`, the expense is from today. */
export function addExpense(data, { id, amountAgorot, category, note, now, date = null }) {
  if (isNewMonth(data, now)) return { error: 'newMonth' };
  const trimmed = note.trim();
  if (!knowsCategory(data, category)) return { error: 'noCategory' };
  if (lengthOf(trimmed) > MAX_NOTE) return { error: 'noteTooLong' };
  const days = openDays(data, now);
  if (date && !days.includes(date)) return { error: 'changed' };
  const expense = { id, amountAgorot, category, date: date ?? days[0], note: trimmed };
  return { data: { ...data, expenses: [...data.expenses, expense] } };
}

// Only expenses of the open month change: a finished month stays as it was. `base` is the expense
// as she was shown it, so a change from another tab is never overwritten.
const shownExpense = (data, base) => data.expenses.find((e) => e.id === base.id
  && monthOf(e.date) === data.month && JSON.stringify(e) === JSON.stringify(base));

export function changeExpense(data, { base, amountAgorot, category, note, date, now }) {
  const expense = shownExpense(data, base);
  if (!expense || (date !== base.date && !openDays(data, now).includes(date))) return { error: 'changed' };
  if (category !== base.category && !knowsCategory(data, category)) return { error: 'noCategory' };
  const trimmed = note.trim();
  if (lengthOf(trimmed) > MAX_NOTE) return { error: 'noteTooLong' };
  const changed = { ...expense, amountAgorot, category, date, note: trimmed };
  return { data: { ...data, expenses: data.expenses.map((e) => (e === expense ? changed : e)) } };
}

export function deleteExpense(data, base) {
  const expense = shownExpense(data, base);
  if (!expense) return { error: 'changed' };
  const index = data.expenses.indexOf(expense);
  return { data: { ...data, expenses: data.expenses.filter((e) => e !== expense) }, undo: { expense, index } };
}

export function restoreExpense(data, { expense, index }) {
  // Another tab may have opened a new month since: a finished month never changes.
  const gone = !(knowsCategory(data, expense.category) || RETIRED_CATEGORIES.includes(expense.category))
    || monthOf(expense.date) !== data.month;
  if (gone || data.expenses.some((e) => e.id === expense.id)) {
    return { error: 'undoFailed' };
  }
  const expenses = [...data.expenses.slice(0, index), expense, ...data.expenses.slice(index)];
  return { data: { ...data, expenses } };
}

export function addCategory(data, { id, title }) {
  if (data.categories.length >= MAX_CATEGORIES) return { error: 'tooManyCategories' };
  const clean = cleanTitle(title);
  const error = categoryTitleError(data, clean);
  if (error) return { error };
  return { data: { ...data, categories: [...data.categories, { id, title: clean }] } };
}

export function renameCategory(data, { id, title }) {
  if (!data.categories.some((c) => c.id === id)) return { error: 'changed' };
  const clean = cleanTitle(title);
  const error = categoryTitleError(data, clean, id);
  if (error) return { error };
  return { data: { ...data, categories: data.categories.map((c) => (c.id === id ? { id, title: clean } : c)) } };
}

export function removeCategory(data, id) {
  if (!data.categories.some((c) => c.id === id)) return { error: 'changed' };
  if (data.expenses.some((e) => e.category === id)) return { error: 'categoryInUse' };
  return {
    data: {
      ...data,
      categories: data.categories.filter((c) => c.id !== id),
      limits: data.limits.filter((l) => l.category !== id),
    },
  };
}

export function addPayment(data, { id, title, amountAgorot }) {
  if (data.monthlyPayments.length >= MAX_PAYMENTS) return { error: 'tooManyPayments' };
  const clean = cleanTitle(title);
  const error = titleError(clean);
  if (error) return { error };
  return { data: { ...data, monthlyPayments: [...data.monthlyPayments, { id, title: clean, amountAgorot }] } };
}

export function changePayment(data, { id, title, amountAgorot }) {
  if (!data.monthlyPayments.some((p) => p.id === id)) return { error: 'changed' };
  const clean = cleanTitle(title);
  const error = titleError(clean);
  if (error) return { error };
  const changed = { id, title: clean, amountAgorot };
  return { data: { ...data, monthlyPayments: data.monthlyPayments.map((p) => (p.id === id ? changed : p)) } };
}

export function removePayment(data, id) {
  if (!data.monthlyPayments.some((p) => p.id === id)) return { error: 'changed' };
  return { data: { ...data, monthlyPayments: data.monthlyPayments.filter((p) => p.id !== id) } };
}

// --- Limits and savings ---

export const limitOf = (data, category) => data.limits.find((l) => l.category === category)?.amountAgorot ?? null;

/** `amountAgorot` null removes the limit. `base` is the limit she was shown. */
export function setLimit(data, { category, amountAgorot, base }) {
  if (!knowsCategory(data, category) || limitOf(data, category) !== base) return { error: 'changed' };
  const limits = data.limits.filter((l) => l.category !== category);
  if (amountAgorot !== null) limits.push({ category, amountAgorot });
  return { data: { ...data, limits } };
}

export const openGoals = (data) => data.goals.filter((g) => !g.done);
const replaceGoal = (data, goal) => ({ ...data, goals: data.goals.map((g) => (g.id === goal.id ? goal : g)) });

/** Adds a goal, or changes the one with this `id`. */
export function saveGoal(data, { id, title, targetAgorot, isNew }) {
  const goal = openGoals(data).find((g) => g.id === id);
  if (!isNew && !goal) return { error: 'changed' };
  if (isNew && openGoals(data).length >= MAX_GOALS) return { error: 'tooManyGoals' };
  const clean = cleanTitle(title);
  const error = titleError(clean);
  if (error) return { error };
  if (goal) return { data: replaceGoal(data, { ...goal, title: clean, targetAgorot }) };
  return { data: { ...data, goals: [...data.goals, { id, title: clean, targetAgorot, done: false, months: [] }] } };
}

/** Puts money from this month into a goal, or with a negative amount takes it back into this month. */
export function moveSavings(data, { id, amountAgorot }) {
  const goal = openGoals(data).find((g) => g.id === id);
  if (!goal) return { error: 'changed' };
  const balance = goalBalance(goal) + amountAgorot;
  if (balance < 0) return { error: 'notEnoughSaved' };
  if (amountAgorot > 0 && amountAgorot > moneyLeft(data)) return { error: 'notEnoughLeft' };
  if (balance > MAX_AGOROT) return { error: 'tooBig' };
  const before = goal.months.find((p) => p.month === data.month)?.amountAgorot ?? 0;
  const months = goal.months.filter((p) => p.month !== data.month);
  if (before + amountAgorot !== 0) months.push({ month: data.month, amountAgorot: before + amountAgorot });
  return { data: replaceGoal(data, { ...goal, months }) };
}

/** What is still in the goal returns to this month. Finished months keep what they set aside. */
export function removeGoal(data, { id, balance }) {
  const goal = openGoals(data).find((g) => g.id === id);
  if (!goal || goalBalance(goal) !== balance) return { error: 'changed' };
  const { data: emptied } = balance ? moveSavings(data, { id, amountAgorot: -balance }) : { data };
  const { months } = emptied.goals.find((g) => g.id === id);
  if (months.length) return { data: replaceGoal(emptied, { ...goal, months, done: true }) };
  return { data: { ...emptied, goals: emptied.goals.filter((g) => g.id !== id) } };
}
