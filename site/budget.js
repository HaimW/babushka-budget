// The shape of the data and every rule about it. No browser, storage or clock in here.
// Each change takes the current data and returns { data, ... } or { error: <key in text.js> }.
import { isAmount } from './money.js';
import { text } from './text.js';

export const BUILT_IN_CATEGORIES = ['food', 'health', 'bills', 'transport', 'gifts', 'other'];
export const MAX_CATEGORIES = 12;
export const MAX_PAYMENTS = 20;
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

const inMonthOf = (now) => {
  const month = dateKey(now).slice(0, 7);
  return (expense) => expense.date.slice(0, 7) === month;
};

// --- Titles ---

const lengthOf = (value) => [...value].length;
const cleanTitle = (value) => value.replace(/\s+/g, ' ').trim();
const titleKey = (value) => cleanTitle(value).normalize('NFC').toLowerCase();

function titleError(title) {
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
  if (!hasExactly(data, ['version', 'budgetAgorot', 'categories', 'monthlyPayments', 'expenses'])) return false;
  const { version, budgetAgorot, categories, monthlyPayments, expenses } = data;
  if (version !== 1 || !isAmount(budgetAgorot)) return false;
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
  if (!categories.every(isCategory) || !monthlyPayments.every(isPayment)) return false;

  const known = new Set([...BUILT_IN_CATEGORIES, ...categories.map((c) => c.id)]);
  const isExpense = (e) => hasExactly(e, ['id', 'amountAgorot', 'category', 'date', 'note'])
    && isNewId(e.id) && isAmount(e.amountAgorot) && known.has(e.category) && isDateKey(e.date)
    && typeof e.note === 'string' && lengthOf(e.note) <= MAX_NOTE;
  return expenses.every(isExpense);
}

// --- Figures ---

const sum = (items) => items.reduce((total, item) => total + item.amountAgorot, 0);

export const paymentsTotal = (data) => sum(data.monthlyPayments);

/** Negative when over budget. */
export function moneyLeft(data, now) {
  return data.budgetAgorot - paymentsTotal(data) - sum(data.expenses.filter(inMonthOf(now)));
}

export function lastExpense(data, now) {
  return data.expenses.findLast(inMonthOf(now)) ?? null;
}

// --- Changes ---

export function setBudget(data, budgetAgorot) {
  const base = data ?? { version: 1, budgetAgorot, categories: [], monthlyPayments: [], expenses: [] };
  return { data: { ...base, budgetAgorot } };
}

const knowsCategory = (data, category) => BUILT_IN_CATEGORIES.includes(category)
  || data.categories.some((c) => c.id === category);

export function addExpense(data, { id, amountAgorot, category, note, now }) {
  const trimmed = note.trim();
  if (!knowsCategory(data, category)) return { error: 'noCategory' };
  if (lengthOf(trimmed) > MAX_NOTE) return { error: 'noteTooLong' };
  const expense = { id, amountAgorot, category, date: dateKey(now), note: trimmed };
  return { data: { ...data, expenses: [...data.expenses, expense] } };
}

/** Deletes only if `id` is still this month's last expense, so she never deletes one she was not shown. */
export function deleteLastExpense(data, id, now) {
  const expense = lastExpense(data, now);
  if (expense?.id !== id) return { error: 'changed' };
  const index = data.expenses.indexOf(expense);
  return { data: { ...data, expenses: data.expenses.filter((e) => e !== expense) }, undo: { expense, index } };
}

export function restoreExpense(data, { expense, index }) {
  if (data.expenses.some((e) => e.id === expense.id) || !knowsCategory(data, expense.category)) {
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
  return { data: { ...data, categories: data.categories.filter((c) => c.id !== id) } };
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
