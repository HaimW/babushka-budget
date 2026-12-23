// The only file that touches the page.
import {
  BUILT_IN_CATEGORIES, INCOME_KINDS, MAX_INCOMES, addCategory, addExpense, addPayment, allMonths, allYears,
  changeExpense, changePayment, cleanTitle, dateKey, deleteExpense, goalBalance, isNewMonth, limitOf,
  limitsNow, missingRegular, monthFigures, moneyLeft, moveSavings, newestFirst, nextIncomes, openDays,
  openGoals, perDay, removeCategory, removeGoal, removePayment, renameCategory, restoreExpense, saveGoal,
  searchExpenses, setIncomes, setLimit, skipsMonths, spendingByCategory, startMonth, titleError, yearFigures,
} from './budget.js';
import { MAX_BACKUP_BYTES, buildBackup, readBackup } from './backup.js';
import { amountForField, formatAmount, parseAmount, tidyAmount } from './money.js';
import { workOffline } from './offline.js';
import { monthSheets, yearSheets } from './report.js';
import { playClicks } from './sound.js';
import { BACKGROUND_KEY, DATA_KEY, LANG_KEY, SIZE_KEY, SOUND_KEY, createStore } from './store.js';
import { chooseLang, text } from './text.js';
import { buildXlsx } from './xlsx.js';

const $ = (id) => document.getElementById(id);
const store = createStore(() => window.localStorage);

let lang = chooseLang(store.loadChoice(LANG_KEY), navigator.language);
let current = store.load();
let view = 'home'; // What she opened. screen() may show something else, e.g. on first run.
let message = null; // { key, args, bad, id }
let messageId = 0;
let undo = null; // { expense, index, category } after a delete
let renamingId = null;
let editing = null; // The expense being changed, as she was shown it.
let paymentId = null; // The payment being changed, or null when adding one.
let monthShown = null; // The month open on the 'month' screen, as YYYY-MM, or the year on the 'year' screen.
let limited = null; // { category, base }: the limit being set, as she was shown it.
let goalId = null; // The goal being changed, or null when adding one.
let moving = null; // { id, sign }: 1 puts money into this goal, -1 takes it out.
let drawnScreen = null;
let form = null; // The income form on screen: { mode, month, base, key, touched }
let onConfirm = null;
const errors = new Map(); // field id -> text key

// --- Text ---

const t = (key) => text[lang][key];

// Values placed inside a sentence. Each gets its own <bdi>, so it reads correctly in both directions.
const money = (agorot) => ({ value: formatAmount(agorot), dir: 'ltr', nowrap: true });
const ltr = (value) => ({ value, dir: 'ltr' });
const typed = (value) => ({ value, dir: 'auto' });

/** A function, so a built-in category follows a later language switch. */
function categoryName(category) {
  const own = current.data.categories.find((c) => c.id === category);
  return () => (own ? typed(own.title) : typed(t(`cat.${category}`)));
}

// Pictures only help her find a category faster; the name always stands beside them.
const ICONS = {
  food: '🛒', health: '💊', electricity: '💡', water: '💧', propertyTax: '🏠', internet: '🌐', tv: '📺', mobile: '📱',
  gardening: '🌱', vet: '🐾', dogFood: '🐶', bills: '🧾', transport: '🚌', gifts: '🎁', other: '📦',
};
const iconOf = (category) => ICONS[category] ?? '⭐';

function icon(category) {
  const span = document.createElement('span');
  span.className = 'icon';
  span.setAttribute('aria-hidden', 'true');
  span.textContent = iconOf(category);
  return span;
}

const total = (items) => items.reduce((sum, { amountAgorot }) => sum + amountAgorot, 0);
const incomeName = ({ kind, title }) => title || t(`income.${kind}`);
const monthOnly = (month) => typed(t(`month.${Number(month.slice(5))}`));
const monthAndYear = (month) => typed(`${t(`month.${Number(month.slice(5))}`)} ${month.slice(0, 4)}`);

/** Redraws only when something changed: a needless redraw would lose focus or a click in progress. */
const drawn = new WeakMap();
function redraw(element, inputs, draw) {
  const signature = JSON.stringify([lang, inputs]);
  if (drawn.get(element) === signature) return;
  drawn.set(element, signature);
  draw();
}

function say(element, key, args = {}, id = 0) {
  redraw(element, [key, args, id], () => {
    const parts = key ? t(key).split(/(\{\w+\})/).filter(Boolean) : [];
    element.replaceChildren(...parts.map((part) => {
      const arg = args[part.slice(1, -1)];
      if (!part.startsWith('{') || !arg) return part;
      const bdi = document.createElement('bdi');
      bdi.dir = arg.dir;
      bdi.classList.toggle('nowrap', Boolean(arg.nowrap));
      bdi.textContent = arg.value;
      return bdi;
    }));
  });
}

// --- Drawing ---

function screen() {
  if (current.status === 'unreadable') return 'unreadable';
  if (current.status === 'empty') return 'income';
  // She may look back or save a copy first, but everything else waits until she opens the month.
  if (isNewMonth(current.data, new Date()) && !['months', 'month', 'year', 'backup'].includes(view)) return 'newmonth';
  if (view === 'month' && !monthFigures(current.data, monthShown)) return 'months';
  if (view === 'year' && !allYears(current.data).includes(monthShown)) return 'months';
  return view;
}

/** The new month screen is the income form with another heading. */
const section = () => $(`view-${screen() === 'newmonth' ? 'income' : screen()}`);

function render() {
  if (section().id === 'view-income') renderIncome();
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === 'he' ? 'rtl' : 'ltr';
  for (const element of document.querySelectorAll('[data-t]')) say(element, element.dataset.t);
  for (const element of document.querySelectorAll('[data-t-label]')) {
    element.setAttribute('aria-label', t(element.dataset.tLabel));
  }
  for (const button of document.querySelectorAll('[data-lang]')) {
    button.setAttribute('aria-pressed', String(button.dataset.lang === lang));
  }

  const shown = section();
  for (const element of document.querySelectorAll('main > section')) element.hidden = element !== shown;

  if (current.data) {
    renderHome(current.data);
    renderMonths(current.data);
    renderPayments(current.data);
    renderOwnCategories(current.data);
    renderLimits(current.data);
    renderGoals(current.data);
    renderSearch(current.data);
    renderYear(current.data);
  }
  renderAdds();
  drawnScreen = screen();
  renderErrors();
  renderMessage();
}

// --- Income form ---

const INCOME_NAMES = Object.fromEntries(INCOME_KINDS.map((kind) => (
  [kind, Object.values(text).map((words) => words[`income.${kind}`])]
)));

function field(id, labelKey, className, ...inside) {
  const box = document.createElement('div');
  box.className = `field ${className}`;
  const label = document.createElement('label');
  label.htmlFor = id;
  label.dataset.t = labelKey;
  const error = document.createElement('p');
  error.className = 'error';
  error.id = `${id}-error`;
  box.append(label, ...inside, error);
  return box;
}

function textInput(id, value) {
  const input = document.createElement('input');
  input.type = 'text';
  input.id = id;
  input.value = value;
  input.autocomplete = 'off';
  input.setAttribute('aria-describedby', `${id}-error`);
  return input;
}

function incomeRow({ id, kind, title, amountAgorot }, isNew = false) {
  const item = document.createElement('li');
  item.dataset.id = id;
  item.dataset.kind = kind;
  const name = textInput(`income-title-${id}`, isNew ? '' : incomeName({ kind, title }));
  name.dir = 'auto';
  name.className = 'income-name';
  const amount = textInput(`income-amount-${id}`, amountAgorot ? amountForField(amountAgorot) : '');
  amount.dir = 'ltr';
  amount.inputMode = 'decimal';
  amount.className = 'income-amount';
  const currency = document.createElement('span');
  currency.dataset.t = 'currency';
  const box = document.createElement('div');
  box.className = 'amount';
  box.append(amount, currency);
  const remove = document.createElement('button');
  remove.type = 'button';
  remove.className = 'remove';
  remove.dataset.t = 'remove';
  remove.id = `income-remove-${id}`;
  remove.setAttribute('aria-describedby', name.id);
  item.append(field(name.id, 'incomeName', '', name), field(amount.id, 'howMuch', 'sum', box));
  // Regular incomes are asked about every month: with nothing received, the amount stays empty.
  if (kind === 'other') item.append(remove);
  return item;
}

/** An empty or zero amount means nothing came in from it this month. */
const incomeAmount = (value) => (/^\s*(?:0+(?:[.,]0{1,2})?)?\s*$/.test(value) ? { agorot: 0 } : parseAmount(value));

const incomeRows = () => [...$('incomes').children].map((item) => ({
  id: item.dataset.id,
  kind: item.dataset.kind,
  name: item.querySelector('.income-name'),
  amount: item.querySelector('.income-amount'),
}));

const newId = () => crypto.randomUUID();

function renderIncome() {
  const { data } = current;
  const newMonth = screen() === 'newmonth';
  const mode = newMonth ? 'new' : data ? 'change' : 'first';
  const month = mode === 'change' ? data.month : dateKey(new Date()).slice(0, 7);
  const base = data?.incomes ?? null;
  const key = JSON.stringify([mode, month, base]);
  // Keep what she is typing. If another tab changed the incomes meanwhile, saving will say so.
  const typing = form?.touched && form.mode === mode && (mode === 'first' || form.month === month);
  if (form?.key !== key && !typing) {
    form = { key, mode, month, base, touched: false };
    const incomes = data
      ? (newMonth ? nextIncomes(data.incomes, newId) : data.incomes)
      : missingRegular([], newId);
    $('incomes').replaceChildren(...incomes.map((income) => incomeRow(income)));
  }

  $('view-income').dataset.mode = mode;
  // A name she has not changed follows the language.
  for (const { kind, name } of incomeRows()) {
    if (INCOME_NAMES[kind].includes(name.value)) name.value = t(`income.${kind}`);
  }
  const heading = { first: 'incomeFirst', new: 'newMonthTitle', change: 'incomeTitle' }[mode];
  say($('income-title'), heading, { month: newMonth ? monthAndYear(month) : monthOnly(month) });
  say($('save-income'), newMonth ? 'startMonth' : 'save');
  $('income-back').hidden = mode !== 'change';
  $('income-question').hidden = !newMonth;
  $('helpIncome-button').hidden = newMonth;
  $('helpNewMonth-button').hidden = !newMonth;
  $('first-run-import').hidden = mode !== 'first';
  $('newmonth-more').hidden = !newMonth;
  if (newMonth) {
    const { left } = monthFigures(data, data.month);
    say($('last-month'), left < 0 ? 'lastMonthOver' : 'lastMonthLeft', { month: monthOnly(data.month), x: money(Math.abs(left)) });
  } else say($('last-month'), null);
  renderIncomeTotal();
}

function renderIncomeTotal() {
  const sum = incomeRows().reduce((all, { amount }) => all + (incomeAmount(amount.value).agorot ?? 0), 0);
  say($('income-total'), 'incomeTotal', { x: money(sum) });
}

// --- Drawing the other screens ---

function renderMonths(data) {
  const months = allMonths(data).map((month) => ({ month, left: monthFigures(data, month).left }));
  redraw($('months'), months, () => {
    $('months').replaceChildren(...months.map(({ month, left }) => {
      const item = document.createElement('li');
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.month = month;
      say(button, left < 0 ? 'monthRowOver' : 'monthRowLeft', { month: monthAndYear(month), x: money(Math.abs(left)) });
      item.append(button);
      return item;
    }));
  });

  const figures = monthShown && monthFigures(data, monthShown);
  if (!figures) return;
  const { month, incomes, income, payments, expenses, spent, saved, left } = figures;
  say($('month-title'), 'monthOnly', { month: monthAndYear(month) });
  say($('month-left'), left < 0 ? 'overspent' : 'monthLeft', { x: money(Math.abs(left)) });
  redraw($('month-sums'), figures, () => {
    $('month-sums').replaceChildren(
      ...incomes.filter((i) => i.amountAgorot).map((i) => row(incomeName(i), formatAmount(i.amountAgorot), t('incomeLine'))),
      row(t('monthIncome'), formatAmount(income)),
      ...payments.map(({ title, amountAgorot }) => row(title, formatAmount(amountAgorot), t('monthlyPayment'))),
      row(t('monthSpent'), formatAmount(spent)),
      ...(saved ? [row(t(saved > 0 ? 'monthSaved' : 'monthTaken'), formatAmount(Math.abs(saved)))] : []),
    );
  });
  renderSpending(data, month);
  renderExpenses($('month-expenses'), $('month-empty'), expenses, data);
}

/** Totals by category as bars, compared with the month before. */
function renderSpending(data, month) {
  const { previous, rows } = spendingByCategory(data, month);
  const spent = total(rows);
  const change = previous === null ? 0 : spent - monthFigures(data, previous).spent;
  // The open month is not over yet, so it says "so far".
  const open = month === data.month;
  const args = { x: money(Math.abs(change)), month: previous && monthOnly(previous) };
  if (previous === null) say($('month-compare'), null);
  else if (change < 0) say($('month-compare'), open ? 'soFarLess' : 'spentLess', args);
  else if (change > 0) say($('month-compare'), open ? 'soFarMore' : 'spentMore', args);
  else say($('month-compare'), 'spentSame', args);

  redraw($('month-categories'), [rows, previous, data.categories], () => {
    const largest = Math.max(1, ...rows.map((r) => r.amountAgorot));
    $('month-categories').replaceChildren(...rows.map(({ category, amountAgorot, before }) => {
      const item = barItem(categoryName(category)().value, formatAmount(amountAgorot), amountAgorot / largest, icon(category));
      if (previous) {
        const then = document.createElement('p');
        say(then, 'inMonth', { month: monthOnly(previous), x: money(before) });
        item.append(then);
      }
      return item;
    }));
  });
}

function amountText(value) {
  const sum = document.createElement('bdi');
  sum.className = 'sum';
  sum.dir = 'ltr';
  sum.textContent = value;
  return sum;
}

/** A name, an amount and a bar under them. `part` is how much of the full width it fills, from 0 to 1. */
function barItem(title, amount, part, picture = null) {
  const item = document.createElement('li');
  const names = document.createElement('div');
  names.className = 'names';
  const what = document.createElement('span');
  const name = document.createElement('bdi');
  name.textContent = title;
  what.append(...(picture ? [picture] : []), name);
  names.append(what, amountText(amount));
  const bar = document.createElement('div');
  bar.className = 'bar';
  bar.style.inlineSize = `${Math.min(1, part) * 100}%`;
  item.append(names, bar);
  return item;
}

/** The same, with an outline that shows how much is still missing. */
function trackItem(...args) {
  const item = barItem(...args);
  const bar = item.lastChild;
  const track = document.createElement('div');
  track.className = 'track';
  bar.replaceWith(track);
  track.append(bar);
  return item;
}

const shortDate = (date) => `${date.slice(8)}.${date.slice(5, 7)}`;

/** Fills a list of days: today, yesterday, then by weekday and date. */
function fillDays(select, days, chosen) {
  const dayOf = (back) => {
    const day = new Date();
    day.setDate(day.getDate() - back);
    return dateKey(day);
  };
  const special = { [dayOf(0)]: t('today'), [dayOf(1)]: t('yesterday') };
  select.replaceChildren(...days.map((date) => {
    const [year, month, day] = date.split('-').map(Number);
    const weekday = new Date(year, month - 1, day).toLocaleDateString(lang, { weekday: 'long' });
    return new Option(`${special[date] ?? weekday}, ${shortDate(date)}`, date);
  }));
  select.value = days.includes(chosen) ? chosen : days[0];
}

function renderExpenses(list, empty, expenses, data, canChange = false) {
  empty.hidden = expenses.length > 0;
  redraw(list, [expenses, data.categories], () => {
    list.replaceChildren(...newestFirst(expenses).map((expense) => {
      const { id, category } = expense;
      const name = categoryName(category)().value;
      return expenseRow(expense, shortDate(expense.date), ...(canChange ? [buttons(
        rowButton('again', id, 'again', 'againOf', name),
        rowButton('change-expense', id, 'change', 'changeOf', name),
      )] : []));
    }));
  });
}

const expenseRow = ({ amountAgorot, category, note }, date, ...atEnd) => {
  const item = row(categoryName(category)().value, null, date, note, amountText(formatAmount(amountAgorot)), ...atEnd);
  item.querySelector('.what').prepend(icon(category));
  return item;
};

function buttons(...inside) {
  const box = document.createElement('div');
  box.className = 'buttons';
  box.append(...inside);
  return box;
}

function renderHome(data) {
  const { left, income, spent, saved, expenses } = monthFigures(data, data.month);
  renderExpenses($('home-expenses'), $('home-empty'), expenses, data, true);
  const month = monthOnly(data.month);
  $('left-panel').classList.toggle('over', left < 0);
  say($('left-label'), left < 0 ? 'monthOnly' : 'left', { month });
  if (left < 0) say($('left'), 'overspent', { x: money(-left) });
  else redraw($('left'), left, () => {
    const bdi = document.createElement('bdi');
    bdi.dir = 'ltr';
    bdi.className = 'nowrap';
    bdi.textContent = formatAmount(left);
    $('left').replaceChildren(bdi);
  });
  say($('sum-income'), 'sumIncome', { x: money(income) });
  say($('sum-payments'), data.monthlyPayments.length ? 'sumPayments' : null, { x: money(total(data.monthlyPayments)) });
  say($('sum-spent'), 'sumSpent', { x: money(spent) });
  say($('sum-saved'), saved > 0 ? 'sumSaved' : saved < 0 ? 'sumTaken' : null, { x: money(Math.abs(saved)) });
  renderLimitsNow(data);

  const now = new Date();
  const daily = perDay(data, now);
  say($('per-day'), daily ? 'perDay' : null, { x: money(daily) });
  const days = openDays(data, now);
  redraw($('day'), days, () => {
    // "Today" stays today when the date changes; an earlier day she chose stays that day.
    fillDays($('day'), days, $('day').selectedIndex > 0 ? $('day').value : days[0]);
  });
  renderCategories(data);

  $('undo').hidden = !undo;
  if (undo) say($('undo'), 'undo', { x: money(undo.expense.amountAgorot), cat: undo.category() });
}

const checkedCategory = () => document.querySelector('[name="category"]:checked')?.value ?? null;

function renderCategories(data) {
  redraw($('categories'), data.categories, () => {
    const checked = checkedCategory();
    const focused = $('categories').contains(document.activeElement) ? document.activeElement.value : null;
    const choices = [
      ...BUILT_IN_CATEGORIES.map((id) => ({ id, title: t(`cat.${id}`) })),
      ...data.categories,
    ];
    $('categories').replaceChildren(...choices.map(({ id, title }) => {
      const label = document.createElement('label');
      label.className = 'choice';
      const radio = document.createElement('input');
      radio.type = 'radio';
      radio.name = 'category';
      radio.value = id;
      radio.checked = id === checked;
      const name = document.createElement('span');
      name.dir = 'auto';
      name.textContent = title;
      label.append(radio, icon(id), name);
      return label;
    }));
    if (focused) $('categories').querySelector(`[value="${focused}"]`)?.focus();
  });
}

function rowButton(action, id, key, labelKey, title) {
  const button = document.createElement('button');
  button.type = 'button';
  button.dataset.action = action;
  button.dataset.id = id;
  button.textContent = t(key);
  button.setAttribute('aria-label', t(labelKey).replace('{title}', () => title));
  return button;
}

/** `extra` items are elements placed at the end, or lines of text shown under the title. */
function row(title, amount, ...extra) {
  const atEnd = extra.filter((e) => typeof e !== 'string');
  const item = document.createElement('li');
  const what = document.createElement('div');
  what.className = 'what';
  const name = document.createElement('bdi');
  name.textContent = title;
  what.append(name);
  if (amount) {
    const sum = document.createElement('bdi');
    sum.dir = 'ltr';
    sum.className = 'nowrap';
    sum.textContent = amount;
    what.append(document.createElement('br'), sum);
  }
  for (const line of extra.filter((e) => typeof e === 'string' && e)) {
    const text = document.createElement('bdi');
    text.className = 'line';
    text.textContent = line;
    what.append(document.createElement('br'), text);
  }
  item.append(what, ...atEnd);
  return item;
}

function renderPayments(data) {
  redraw($('payments'), data.monthlyPayments, () => {
    $('payments').replaceChildren(...data.monthlyPayments.map(({ id, title, amountAgorot }) => row(
      title,
      formatAmount(amountAgorot),
      rowButton('change-payment', id, 'change', 'changeOf', title),
      rowButton('remove-payment', id, 'remove', 'removeOf', title),
    )));
  });
  if (data.monthlyPayments.length) say($('payments-total'), 'paymentsTotal', { x: money(total(data.monthlyPayments)) });
  else say($('payments-total'), 'noPayments');
  say($('payment-dialog-title'), paymentId ? 'changePayment' : 'addPayment');
}

function renderOwnCategories(data) {
  $('own-section').hidden = data.categories.length === 0;
  redraw($('own-categories'), data.categories, () => {
    $('own-categories').replaceChildren(...data.categories.map(({ id, title }) => row(
      title,
      null,
      rowButton('rename-category', id, 'rename', 'renameOf', title),
      rowButton('remove-category', id, 'remove', 'removeOf', title),
    )));
  });
  const renaming = data.categories.find((c) => c.id === renamingId);
  if (renaming) say($('category-title-label'), 'newTitle', { title: typed(renaming.title) });
  else say($('category-title-label'), 'title');
}

function renderErrors() {
  for (const element of document.querySelectorAll('.error')) {
    const field = element.id.replace(/-error$/, '');
    const key = errors.get(field) ?? null;
    say(element, key);
    if (key) $(field).setAttribute('aria-invalid', 'true');
    else $(field).removeAttribute('aria-invalid');
  }
}

// --- Limits, savings, search and year ---

const LIMIT_TEXT = { ok: 'limitLeft', near: 'limitNear', over: 'limitOver' };
const limitText = ({ state, limit, spent }) => [LIMIT_TEXT[state], { x: money(Math.abs(limit - spent)), y: money(limit) }];

function renderLimitsNow(data) {
  const limits = limitsNow(data);
  $('limits-now-box').hidden = limits.length === 0;
  redraw($('limits-now'), [limits, data.categories], () => {
    $('limits-now').replaceChildren(...limits.map((l) => {
      const item = trackItem(categoryName(l.category)().value, formatAmount(l.spent), l.spent / l.limit, icon(l.category));
      item.classList.add(l.state);
      const line = document.createElement('p');
      say(line, ...limitText(l));
      item.append(line);
      return item;
    }));
  });
}

function renderLimits(data) {
  redraw($('limits'), [data.limits, data.categories], () => {
    $('limits').replaceChildren(...[...BUILT_IN_CATEGORIES, ...data.categories.map((c) => c.id)].map((category) => {
      const limit = limitOf(data, category);
      const name = categoryName(category)().value;
      const button = rowButton('set-limit', category, limit === null ? 'setLimit' : 'change', limit === null ? 'setLimitOf' : 'changeOf', name);
      const item = row(name, limit === null ? null : formatAmount(limit), button);
      item.querySelector('.what').prepend(icon(category));
      return item;
    }));
  });
  if (limited) say($('limit-dialog-title'), 'limitFor', { cat: categoryName(limited.category)() });
}

function renderGoals(data) {
  const goals = openGoals(data);
  $('goals-empty').hidden = goals.length > 0;
  redraw($('goals'), goals, () => {
    $('goals').replaceChildren(...goals.map((goal) => {
      const { id, title, targetAgorot } = goal;
      const balance = goalBalance(goal);
      const item = trackItem(title, formatAmount(balance), balance / targetAgorot);
      const line = document.createElement('p');
      if (balance >= targetAgorot) say(line, 'goalReached', { y: money(targetAgorot) });
      else say(line, 'goalMissing', { x: money(targetAgorot - balance), y: money(targetAgorot) });
      item.append(line, buttons(
        rowButton('put-in', id, 'putIn', 'putInOf', title),
        ...(balance ? [rowButton('take-out', id, 'takeOut', 'takeOutOf', title)] : []),
        rowButton('change-goal', id, 'change', 'changeOf', title),
      ));
      return item;
    }));
  });
  say($('goal-dialog-title'), goalId ? 'changeGoal' : 'addGoal');
  const goal = moving && goals.find((g) => g.id === moving.id);
  if (!goal) return;
  say($('move-dialog-title'), moving.sign > 0 ? 'putInOf' : 'takeOutOf', { title: typed(goal.title) });
  say($('move-save'), moving.sign > 0 ? 'putIn' : 'takeOut');
  if (moving.sign > 0) say($('move-available'), 'availableLeft', { x: money(Math.max(0, moneyLeft(data))) });
  else say($('move-available'), 'availableSaved', { x: money(goalBalance(goal)) });
}

// More would only make her scroll; the total still counts all of them.
const MAX_FOUND = 100;

/** In both languages, whichever is on screen. */
function categoryNames(category) {
  const own = current.data.categories.find((c) => c.id === category);
  return own ? [own.title] : Object.values(text).map((words) => words[`cat.${category}`]);
}

function renderSearch(data) {
  const query = $('search').value;
  redraw($('found-expenses'), [query, data.expenses, data.categories], () => {
    const found = searchExpenses(data, query, categoryNames);
    if (!query.trim()) say($('found'), null);
    else if (!found.length) say($('found'), 'foundNone');
    else {
      const args = { n: ltr(String(found.length)), x: money(total(found)), max: ltr(String(MAX_FOUND)) };
      say($('found'), found.length > MAX_FOUND ? 'foundMany' : 'found', args);
    }
    $('found-expenses').replaceChildren(...found.slice(0, MAX_FOUND).map((expense) => expenseRow(
      expense,
      `${shortDate(expense.date)}.${expense.date.slice(0, 4)}`,
      rowButton('again', expense.id, 'again', 'againOf', categoryName(expense.category)().value),
    )));
  });
}

const YEAR_COLUMNS = ['income', 'out', 'saved', 'left'];

function renderYear(data) {
  if (view !== 'year') return;
  const years = allYears(data);
  if (!years.includes(monthShown)) return;
  const figures = yearFigures(data, monthShown);
  say($('year-title'), 'yearTitle', { year: ltr(monthShown) });
  $('years').hidden = years.length < 2;
  redraw($('years'), [years, monthShown], () => {
    $('years').replaceChildren(...years.map((year) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.year = year;
      button.textContent = year;
      button.setAttribute('aria-pressed', String(year === monthShown));
      return button;
    }));
  });
  redraw($('year-table'), figures, () => {
    const cell = (tag, content) => {
      const element = document.createElement(tag);
      element.textContent = content;
      return element;
    };
    const heading = (content, scope) => {
      const element = cell('th', content);
      element.scope = scope;
      return element;
    };
    const line = (name, values) => {
      const tableRow = document.createElement('tr');
      tableRow.append(heading(name, 'row'), ...YEAR_COLUMNS.map((key) => {
        const box = cell('td', '');
        box.dataset.label = t(`col.${key}`);
        box.classList.toggle('minus', values[key] < 0);
        const sum = amountText(`${values[key] < 0 ? '−' : ''}${formatAmount(Math.abs(values[key]))}`);
        sum.classList.add('nowrap');
        box.append(sum);
        return box;
      }));
      return tableRow;
    };
    $('year-head').replaceChildren(...['month', ...YEAR_COLUMNS].map((key) => heading(t(`col.${key}`), 'col')));
    $('year-months').replaceChildren(...figures.months.map((m) => line(monthOnly(m.month).value, m)));
    $('year-total').replaceChildren(line(t('yearTotal'), figures.totals));
  });
}

/** Under a field that holds a sum such as 25+40, what it adds up to. */
function renderAdds(inputs = document.querySelectorAll('input[inputmode="decimal"]')) {
  for (const input of inputs) {
    const box = input.closest('.amount');
    let line = box.nextElementSibling;
    if (!line?.matches('.adds')) {
      line = document.createElement('p');
      line.className = 'adds';
      line.setAttribute('role', 'status');
      line.hidden = true;
      box.after(line);
    }
    const { agorot } = input.value.includes('+') ? parseAmount(input.value) : {};
    line.hidden = !agorot;
    say(line, agorot ? 'addsUp' : null, { x: money(agorot ?? 0) });
  }
}

const openDialog = () => document.querySelector('dialog[open]');

function renderMessage() {
  const host = openDialog() ?? section();
  const target = host.querySelector('[data-message]');
  for (const element of document.querySelectorAll('[data-message]')) {
    if (element !== target || !message) {
      say(element, null);
    } else {
      element.classList.toggle('bad', message.bad);
      // The id makes a repeated message be read aloud again.
      say(element, message.key, message.args(), message.id);
    }
  }
  return target;
}

/** `args` is a function, so messages already on screen follow a language switch. */
function showMessage(key, args = () => ({}), bad = false) {
  messageId += 1;
  message = { key, args, bad, id: messageId };
  const target = renderMessage();
  // She pressed a button further down: bring back the money left first, then the message below it.
  if (screen() === 'home' && !openDialog()) $('left-panel').scrollIntoView({ block: 'nearest' });
  target?.scrollIntoView({ block: 'nearest' });
}

const FORM_DIALOGS = ['category-dialog', 'payment-dialog', 'expense-dialog', 'limit-dialog', 'goal-dialog', 'move-dialog'];

/** Rereads storage: after a save here or in another tab, and when the month may have changed. */
function refresh() {
  current = store.load();
  const turned = screen() === 'newmonth' && drawnScreen !== 'newmonth' && drawnScreen !== null;
  if (turned) {
    message = null;
    closeHelp();
  }
  if (current.status !== 'ok' || turned) {
    for (const id of FORM_DIALOGS) if ($(id).open) $(id).close();
    // The question about removing a payment or a goal. One about restoring a copy may stay.
    if (turned && ['payments', 'goals'].includes(view) && $('confirm-dialog').open) $('confirm-dialog').close();
  }
  render();
  if (turned && !openDialog()) $('income-title').focus();
}

function goTo(name) {
  view = name;
  message = null;
  errors.clear();
  closeHelp();
  refresh();
  window.scrollTo(0, 0);
  (section().querySelector('h1[tabindex]') ?? section().querySelector('input[type="text"]')).focus({ preventScroll: true });
}

// --- Browser back and forward, also from the mouse ---

// The screens from home to the one she is on. Each history entry holds its own copy.
const HOME = [{ view: 'home', month: null }];
const VIEWS = ['home', 'income', 'payments', 'limits', 'goals', 'search', 'backup', 'months', 'month', 'year'];
const trailOf = (state) => {
  const trail = state?.trail;
  return Array.isArray(trail) && trail.length && trail.every((step) => VIEWS.includes(step?.view)) ? trail : HOME;
};
let trail = HOME;
let settling = false; // True while the browser catches up with a move the page has already made.

function follow() {
  const step = trail.at(-1);
  monthShown = step.month;
  goTo(step.view);
}

/** Goes one screen deeper. */
function open(name, month = null) {
  trail = [...trail, { view: name, month }];
  history.pushState({ trail }, '');
  follow();
}

/** Returns to an earlier screen, so that Forward can still reopen the one she leaves. */
function leaveTo(name) {
  if (trail.at(-1).view === name) return follow();
  if (trail.at(-2)?.view === name) {
    trail = trail.slice(0, -1);
    settling = true;
    history.back();
  } else {
    trail = [...trail.slice(0, -1), { view: name, month: null }];
    history.replaceState({ trail }, '');
  }
  follow();
}

window.addEventListener('popstate', (event) => {
  if (settling) {
    settling = false;
    history.replaceState({ trail }, '');
    return;
  }
  const next = trailOf(event.state);
  const dialog = openDialog();
  if (dialog && next.length !== trail.length) {
    // Back only closes what is open on top, like Cancel. The screen below stays.
    message = null;
    dialog.close();
    settling = true;
    history.go(trail.length - next.length);
    return;
  }
  // Like the Back button on the page: incomes she has not saved are not kept.
  if (form?.mode === 'change') form = null;
  trail = next;
  follow();
});

// --- Saving ---

// One press must act once: a double click, a held Enter, or an extra click just after a save
// must not save twice or press whatever now sits under the mouse.
const PAUSE_MS = 600;
let pausedUntil = 0;
const pause = () => { pausedUntil = performance.now() + PAUSE_MS; };

document.addEventListener('keydown', (event) => {
  if (event.key === 'Enter' && event.repeat) event.preventDefault();
}, true);

// Enter in a text field also arrives here, as a click on the form's Save button.
document.addEventListener('click', (event) => {
  const button = event.target.closest('button');
  if (!button || button.dataset.lang || button.closest('footer')) return;
  if (event.detail > 1 || performance.now() < pausedUntil) {
    event.preventDefault();
    event.stopPropagation();
  }
}, true);

function showErrors(found) {
  errors.clear();
  for (const [field, key] of found) errors.set(field, key);
  render();
  const [first] = errors.keys();
  const field = $(first);
  (field.matches('input, select') ? field : field.querySelector('input')).focus();
}

// Commas appear by themselves while she types an amount. In the capture phase, so that everything
// else that listens already sees the tidy text.
const commaTyped = new WeakMap();
document.addEventListener('input', (event) => {
  const input = event.target;
  if (input.inputMode !== 'decimal') return;
  const tidy = tidyAmount({
    value: input.value, caret: input.selectionStart, typed: event.data ?? '', isPaste: event.inputType === 'insertFromPaste',
    commaMark: commaTyped.get(input) ?? false,
  });
  commaTyped.set(input, tidy.commaMark);
  if (tidy.value === input.value) return;
  input.value = tidy.value;
  input.setSelectionRange(tidy.caret, tidy.caret);
}, true);
document.addEventListener('input', (event) => {
  if (event.target.inputMode === 'decimal') renderAdds([event.target]);
});

// An error goes away as soon as she starts correcting that field.
document.addEventListener('input', (event) => {
  if (errors.delete(event.target.closest('[aria-describedby]')?.id)) renderErrors();
});

/**
 * Applies a change to what is stored now. Only incomes can be saved when nothing is stored yet.
 * Once the month has turned, nothing may change the old one: she opens the new month first.
 */
function save(change, fields) {
  return finish(store.update((data) => {
    if (!data) return { error: 'empty' };
    return isNewMonth(data, new Date()) ? { error: 'newMonth' } : change(data);
  }), fields);
}

/** Shows what went wrong, if anything. `fields` maps error keys to the field they belong to. */
function finish(result, fields = null) {
  if (!result.error) {
    undo = null;
    errors.clear();
    pause();
    current = { status: 'ok', data: result.data };
    return result;
  }
  if (['unreadable', 'empty', 'newMonth'].includes(result.error)) {
    message = null;
    refresh();
  } else if (fields?.[result.error]) {
    refresh();
    showErrors([[fields[result.error], result.error]]);
  } else {
    errors.clear();
    refresh();
    // Only a form can promise that what she typed is still there.
    const key = result.error === 'saveFailed' && !fields ? 'actionFailed' : result.error;
    showMessage(key, undefined, true);
  }
  return null;
}

// --- Incomes and months ---

/** What she typed as a list to store, or null after showing what is wrong. */
function readIncomes() {
  const found = [];
  const incomes = [];
  for (const { id, kind, name, amount } of incomeRows()) {
    const { agorot, error } = incomeAmount(amount.value);
    const typedName = cleanTitle(name.value);
    const blank = !typedName;
    // A name she has not changed is stored as '', so it follows the language.
    const title = INCOME_NAMES[kind].includes(typedName) || (blank && kind !== 'other') ? '' : typedName;
    if (blank && kind === 'other' && !amount.value.trim()) continue; // a row she added and left empty
    const wrongTitle = title || (blank && kind === 'other') ? titleError(title) : null;
    if (wrongTitle) found.push([name.id, wrongTitle]);
    if (error) found.push([amount.id, error]);
    incomes.push({ id, kind, title, amountAgorot: agorot });
  }
  if (!found.length && total(incomes) === 0) {
    const [first] = incomeRows();
    if (first) found.push([first.amount.id, 'noIncome']);
    else {
      showMessage('noIncome', undefined, true);
      return null;
    }
  }
  if (!found.length) return incomes;
  message = null;
  showErrors(found);
  return null;
}

$('income-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const incomes = readIncomes();
  if (!incomes) return;
  const now = new Date();
  if (form.mode !== 'new') {
    const { base } = form;
    return saveIncomes(store.update((data) => setIncomes(data, { incomes, base, now })), () => (
      showMessage('incomeSaved', () => ({ x: money(total(incomes)) }))
    ));
  }
  // Taken now: the data may change in another tab while the question is open.
  const shown = { incomes, base: form.base, from: current.data.month };
  if (!skipsMonths(current.data, now)) return openMonth(shown);
  ask('confirmFarMonth', { month: monthAndYear(dateKey(now).slice(0, 7)) }, 'startMonth', () => openMonth(shown));
});

function openMonth({ incomes, base, from }) {
  const change = (data) => (data ? startMonth(data, { from, base, incomes, now: new Date() }) : { error: 'empty' });
  saveIncomes(store.update(change), (data) => {
    // Every new month saves a copy by itself.
    const name = download(data);
    showMessage('monthStarted', () => ({ month: monthOnly(data.month), old: monthOnly(from), name: ltr(name) }));
  });
}

function saveIncomes(result, done) {
  // Changed in another tab: show what is stored now, so she can check it and save again.
  if (result.error === 'changed') form = null;
  if (!finish(result, {})) return;
  form = null;
  leaveTo('home');
  done(result.data);
}

$('income-form').addEventListener('input', () => {
  form.touched = true;
  renderIncomeTotal();
  // It asks for any one income, so typing in any row answers it.
  for (const [id, key] of errors) if (key === 'noIncome') errors.delete(id);
  renderErrors();
});

$('add-income').addEventListener('click', () => {
  if ($('incomes').children.length >= MAX_INCOMES) return showMessage('tooManyIncomes', undefined, true);
  form.touched = true;
  const item = incomeRow({ id: crypto.randomUUID(), kind: 'other', title: '', amountAgorot: 0 }, true);
  $('incomes').append(item);
  render();
  item.querySelector('.income-name').focus();
});

$('incomes').addEventListener('click', (event) => {
  const item = event.target.closest('button.remove')?.closest('li');
  if (!item) return;
  form.touched = true;
  for (const input of item.querySelectorAll('input')) errors.delete(input.id);
  item.remove();
  pause(); // the next row's button is now under the mouse
  renderIncomeTotal();
  $('add-income').focus();
});

$('open-income').addEventListener('click', () => {
  form = null;
  open('income');
});
$('income-back').addEventListener('click', () => {
  form = null;
  leaveTo('home');
});

for (const id of ['open-months', 'newmonth-months']) $(id).addEventListener('click', () => open('months'));
$('months-back').addEventListener('click', () => leaveTo('home'));
// Opened from the list of months, or straight from home.
$('month-back').addEventListener('click', () => leaveTo(trail.at(-2)?.view ?? 'months'));
$('open-summary').addEventListener('click', () => open('month', current.data.month));
for (const id of ['print', 'print-year']) $(id).addEventListener('click', () => window.print());
$('open-year').addEventListener('click', () => open('year', allYears(current.data)[0]));
$('year-back').addEventListener('click', () => leaveTo('months'));
$('years').addEventListener('click', (event) => {
  const { year } = event.target.closest('button')?.dataset ?? {};
  if (!year) return;
  // Another year is the same screen, so Back still leaves it with one press.
  trail = [...trail.slice(0, -1), { view: 'year', month: year }];
  history.replaceState({ trail }, '');
  follow();
});

function saveExcel(sheets) {
  message = null;
  refresh();
  if (!current.data) return;
  const words = { t, nameOf: (category) => categoryName(category)().value };
  const name = `babushka-budget-${monthShown}.xlsx`;
  const type = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  sendFile(name, new Blob([buildXlsx(sheets(current.data, monthShown, words), lang === 'he')], { type }));
  showMessage('excelSaved', () => ({ name: ltr(name) }));
}
$('excel-month').addEventListener('click', () => saveExcel(monthSheets));
$('excel-year').addEventListener('click', () => saveExcel(yearSheets));
$('months').addEventListener('click', (event) => {
  const month = event.target.closest('button')?.dataset.month;
  if (!month) return;
  open('month', month);
});

// --- Explanations ---

function closeHelp(except) {
  for (const button of document.querySelectorAll('.help')) {
    if (button === except) continue;
    button.setAttribute('aria-expanded', 'false');
    $(button.dataset.help).hidden = true;
  }
}

for (const button of document.querySelectorAll('.help')) {
  button.addEventListener('click', () => {
    const open = $(button.dataset.help).hidden;
    closeHelp(button);
    button.setAttribute('aria-expanded', String(open));
    $(button.dataset.help).hidden = !open;
  });
}

// --- Expenses ---

$('expense-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const category = checkedCategory();
  const note = $('note').value;
  const { agorot, error } = parseAmount($('amount').value);
  // A slow second click lands on the form just cleared: "Saved" must stay in view.
  const untouched = !$('amount').value && !category && !note;
  if (!untouched) message = null;

  const found = [];
  if (error) found.push(['amount', error]);
  if (!category) found.push(['category', 'noCategory']);
  if (found.length) return showErrors(found);

  const expense = { id: crypto.randomUUID(), amountAgorot: agorot, category, note, now: new Date() };
  // The first day in the list is always today.
  if ($('day').selectedIndex > 0) expense.date = $('day').value;
  if (!save((data) => addExpense(data, expense), { noCategory: 'category', noteTooLong: 'note' })) return;
  event.target.reset();
  render();
  $('amount').focus({ preventScroll: true });
  const name = categoryName(category);
  const args = () => ({ x: money(agorot), cat: name() });
  const limit = limitsNow(current.data).find((l) => l.category === category);
  if (!limit || limit.state === 'ok') return showMessage('saved', args);
  const rest = money(Math.abs(limit.limit - limit.spent));
  showMessage(limit.state === 'over' ? 'savedOver' : 'savedNear', () => ({ ...args(), rest }));
});

/** Fills the form with an earlier expense. She checks it and saves it herself. */
function fillAgain(id) {
  const expense = current.data.expenses.find((e) => e.id === id);
  if (!expense) return;
  if (screen() !== 'home') leaveTo('home');
  $('expense-form').reset();
  $('amount').value = amountForField(expense.amountAgorot);
  $('note').value = expense.note;
  const radio = $('categories').querySelector(`[value="${expense.category}"]`);
  if (radio) radio.checked = true;
  errors.clear();
  render();
  $('amount').focus({ preventScroll: true });
  showMessage('againFilled');
}

$('home-expenses').addEventListener('click', (event) => {
  const { action, id } = event.target.closest('button')?.dataset ?? {};
  if (action === 'again') return fillAgain(id);
  editing = current.data.expenses.find((e) => e.id === id) ?? null;
  if (!editing) return;
  const { amountAgorot, category, date, note } = editing;
  $('edit-amount').value = amountForField(amountAgorot);
  $('edit-note').value = note;
  const categories = [...BUILT_IN_CATEGORIES, ...current.data.categories.map((c) => c.id)];
  if (!categories.includes(category)) categories.unshift(category); // one that is no longer offered
  $('edit-category').replaceChildren(...categories.map((c) => new Option(`${iconOf(c)} ${categoryName(c)().value}`, c)));
  $('edit-category').value = category;
  const days = openDays(current.data, new Date());
  fillDays($('edit-day'), days.includes(date) ? days : [date, ...days], date);
  show($('expense-dialog'));
  $('edit-amount').focus();
});

$('expense-edit').addEventListener('submit', (event) => {
  event.preventDefault();
  message = null;
  const { agorot, error } = parseAmount($('edit-amount').value);
  if (error) return showErrors([['edit-amount', error]]);
  const change = {
    base: editing, amountAgorot: agorot, category: $('edit-category').value, note: $('edit-note').value,
    date: $('edit-day').value, now: new Date(),
  };
  if (!save((data) => changeExpense(data, change), { noCategory: 'edit-category', noteTooLong: 'edit-note' })) return closeIfStale();
  closeEdited(editing.id);
  const name = categoryName(change.category);
  showMessage('expenseChanged', () => ({ x: money(agorot), cat: name() }));
});

$('delete-expense').addEventListener('click', () => {
  const result = save((data) => deleteExpense(data, editing));
  if (!result) return closeIfStale();
  const { expense } = result.undo;
  const name = categoryName(expense.category);
  undo = { ...result.undo, category: name };
  closeEdited(null);
  $('undo').focus({ preventScroll: true });
  showMessage('deleted', () => ({ x: money(expense.amountAgorot), cat: name() }));
});

/** Changed in another tab: this window shows an old version, so trying again here could never work. */
function closeIfStale() {
  const now = current.data?.expenses.find((e) => e.id === editing.id);
  if (JSON.stringify(now) !== JSON.stringify(editing)) closeEdited(editing.id);
}

/** The list is redrawn after a change, so focus goes to the new button of the same expense. */
function closeEdited(id) {
  $('expense-dialog').close();
  render();
  if (id) $('home-expenses').querySelector(`[data-action="change-expense"][data-id="${id}"]`)?.focus({ preventScroll: true });
}

$('undo').addEventListener('click', () => {
  const { expense, index, category } = undo;
  if (!save((data) => {
    const result = restoreExpense(data, { expense, index });
    if (result.error) undo = null; // It can never succeed now, so stop offering it.
    return result;
  })) return;
  render();
  $('amount').focus({ preventScroll: true });
  showMessage('undone', () => ({ x: money(expense.amountAgorot), cat: category() }));
});

// --- Dialogs ---

function show(dialog) {
  message = null;
  errors.clear();
  dialog.showModal();
  render();
}

for (const dialog of document.querySelectorAll('dialog')) {
  dialog.addEventListener('click', (event) => {
    if (event.target.closest('[data-close]')) {
      message = null;
      dialog.close();
    }
  });
  dialog.addEventListener('cancel', () => { message = null; }); // Esc
}
for (const id of FORM_DIALOGS) {
  $(id).addEventListener('close', () => {
    for (const input of $(id).querySelectorAll('input, select')) errors.delete(input.id);
    render();
  });
}

// The question can open under the mouse, so "yes" waits: a slow double click must not answer it unread.
const CONFIRM_DELAY_MS = 1500;
let confirmTimer = 0;

function ask(key, args, yesKey, action) {
  if ($('confirm-dialog').open) $('confirm-dialog').close();
  onConfirm = action;
  say($('confirm-text'), key, args);
  say($('confirm-yes'), yesKey);
  $('confirm-yes').disabled = true;
  clearTimeout(confirmTimer);
  confirmTimer = setTimeout(() => { $('confirm-yes').disabled = false; }, CONFIRM_DELAY_MS);
  show($('confirm-dialog'));
}

$('confirm-yes').addEventListener('click', () => {
  $('confirm-dialog').close();
  onConfirm();
});

// --- Her own categories ---

const TITLE_ERRORS = (field) => ({ titleEmpty: field, titleTooLong: field, titleTaken: field });

function nameCategory(id) {
  renamingId = id;
  $('category-title').value = current.data.categories.find((c) => c.id === id)?.title ?? '';
  errors.clear();
  message = null;
  render();
  $('category-title').focus();
}

$('add-own').addEventListener('click', () => {
  show($('category-dialog'));
  nameCategory(null);
});

$('category-form').addEventListener('submit', (event) => {
  event.preventDefault();
  message = null;
  const title = $('category-title').value;
  const fields = TITLE_ERRORS('category-title');
  if (renamingId) {
    const id = renamingId;
    if (!save((data) => renameCategory(data, { id, title }), fields)) return;
    nameCategory(null);
    const name = categoryName(id);
    return showMessage('categoryRenamed', () => ({ title: name() }));
  }
  const id = crypto.randomUUID();
  if (!save((data) => addCategory(data, { id, title }), fields)) return;
  $('category-dialog').close();
  render();
  const radio = $('categories').querySelector(`[value="${id}"]`);
  radio.checked = true;
  const name = categoryName(id);
  showMessage('categoryAdded', () => ({ title: name() }));
  radio.focus();
});

$('own-categories').addEventListener('click', (event) => {
  const { action, id } = event.target.closest('button')?.dataset ?? {};
  if (action === 'rename-category') nameCategory(id);
  if (action !== 'remove-category') return;
  const name = categoryName(id);
  if (!save((data) => removeCategory(data, id))) return;
  nameCategory(null);
  showMessage('categoryRemoved', () => ({ title: name() }));
});

// --- Monthly payments ---

$('open-payments').addEventListener('click', () => open('payments'));
$('payments-back').addEventListener('click', () => leaveTo('home'));

function editPayment(payment) {
  paymentId = payment?.id ?? null;
  $('payment-title').value = payment?.title ?? '';
  $('payment-amount').value = payment ? amountForField(payment.amountAgorot) : '';
  show($('payment-dialog'));
  $('payment-title').focus();
}

$('add-payment').addEventListener('click', () => editPayment(null));

$('payment-form').addEventListener('submit', (event) => {
  event.preventDefault();
  message = null;
  const { agorot, error } = parseAmount($('payment-amount').value);
  const payment = { id: paymentId ?? crypto.randomUUID(), title: $('payment-title').value, amountAgorot: agorot };
  const change = paymentId ? changePayment : addPayment;
  if (error) {
    // Ask about the title too, so both mistakes show at once. Nothing is written here.
    const titleError = change(current.data, payment).error;
    const found = titleError in TITLE_ERRORS() ? [['payment-title', titleError]] : [];
    return showErrors([...found, ['payment-amount', error]]);
  }
  const result = save((data) => change(data, payment), TITLE_ERRORS('payment-title'));
  if (!result) return;
  $('payment-dialog').close();
  render();
  // The list was redrawn, so the button the dialog would return to is gone.
  if (paymentId) $('payments').querySelector(`[data-action="change-payment"][data-id="${paymentId}"]`).focus();
  const { title } = result.data.monthlyPayments.find((p) => p.id === payment.id);
  showMessage('paymentSaved', () => ({ title: typed(title), x: money(agorot) }));
});

$('payments').addEventListener('click', (event) => {
  const { action, id } = event.target.closest('button')?.dataset ?? {};
  const payment = current.data.monthlyPayments.find((p) => p.id === id);
  if (action === 'change-payment') editPayment(payment);
  if (action !== 'remove-payment') return;
  const title = typed(payment.title);
  ask('confirmRemovePayment', { title, x: money(payment.amountAgorot) }, 'remove', () => {
    if (!save((data) => removePayment(data, id))) return;
    render();
    $('add-payment').focus();
    showMessage('paymentRemoved', () => ({ title }));
  });
});

// --- Limits ---

for (const name of ['limits', 'goals', 'search']) {
  $(`open-${name}`).addEventListener('click', () => {
    $('search').value = '';
    open(name);
    if (name === 'search') $('search').focus();
  });
  $(`${name}-back`).addEventListener('click', () => leaveTo('home'));
}

$('limits').addEventListener('click', (event) => {
  const category = event.target.closest('button')?.dataset.id;
  if (!category) return;
  const base = limitOf(current.data, category);
  limited = { category, base };
  $('limit-amount').value = base === null ? '' : amountForField(base);
  $('remove-limit').hidden = base === null;
  show($('limit-dialog'));
  $('limit-amount').focus();
});

function saveLimit(amountAgorot) {
  const { category } = limited;
  const saved = save((data) => setLimit(data, { ...limited, amountAgorot }));
  // Changed in another tab: close, so she sees what it is now.
  if (!saved && (!current.data || limitOf(current.data, category) === limited.base)) return;
  $('limit-dialog').close();
  render();
  $('limits').querySelector(`[data-id="${category}"]`)?.focus();
  if (!saved) return;
  const name = categoryName(category);
  if (amountAgorot === null) showMessage('limitRemoved', () => ({ cat: name() }));
  else showMessage('limitSaved', () => ({ cat: name(), x: money(amountAgorot) }));
}

$('limit-form').addEventListener('submit', (event) => {
  event.preventDefault();
  message = null;
  const { agorot, error } = parseAmount($('limit-amount').value);
  if (error) return showErrors([['limit-amount', error]]);
  saveLimit(agorot);
});
$('remove-limit').addEventListener('click', () => saveLimit(null));

// --- Savings ---

function editGoal(goal) {
  goalId = goal?.id ?? null;
  $('goal-title').value = goal?.title ?? '';
  $('goal-target').value = goal ? amountForField(goal.targetAgorot) : '';
  $('remove-goal').hidden = !goal;
  show($('goal-dialog'));
  $('goal-title').focus();
}

$('add-goal').addEventListener('click', () => editGoal(null));

$('goals').addEventListener('click', (event) => {
  const { action, id } = event.target.closest('button')?.dataset ?? {};
  const goal = openGoals(current.data).find((g) => g.id === id);
  if (!goal) return;
  if (action === 'change-goal') return editGoal(goal);
  moving = { id, sign: action === 'put-in' ? 1 : -1 };
  $('move-amount').value = '';
  show($('move-dialog'));
  $('move-amount').focus();
});

/** The list was redrawn, so the button the dialog would return to is gone. */
function focusGoal(id, action) {
  ($('goals').querySelector(`[data-action="${action}"][data-id="${id}"]`) ?? $('add-goal')).focus();
}

$('goal-form').addEventListener('submit', (event) => {
  event.preventDefault();
  message = null;
  const { agorot, error } = parseAmount($('goal-target').value);
  const goal = { id: goalId ?? crypto.randomUUID(), title: $('goal-title').value, targetAgorot: agorot, isNew: !goalId };
  if (error) {
    const wrongTitle = titleError(cleanTitle(goal.title));
    return showErrors([...(wrongTitle ? [['goal-title', wrongTitle]] : []), ['goal-target', error]]);
  }
  if (!save((data) => saveGoal(data, goal), TITLE_ERRORS('goal-title'))) return;
  $('goal-dialog').close();
  render();
  focusGoal(goal.id, goal.isNew ? 'put-in' : 'change-goal');
  showMessage('goalSaved', () => ({ title: typed(cleanTitle(goal.title)), x: money(agorot) }));
});

$('move-form').addEventListener('submit', (event) => {
  event.preventDefault();
  message = null;
  const { id, sign } = moving;
  const { agorot, error } = parseAmount($('move-amount').value);
  if (error) return showErrors([['move-amount', error]]);
  const fields = { notEnoughLeft: 'move-amount', notEnoughSaved: 'move-amount', tooBig: 'move-amount' };
  const result = save((data) => moveSavings(data, { id, amountAgorot: sign * agorot }), fields);
  if (!result) return;
  $('move-dialog').close();
  render();
  focusGoal(id, sign > 0 ? 'put-in' : 'take-out');
  const title = typed(result.data.goals.find((g) => g.id === id).title);
  const args = () => ({ title, x: money(agorot), left: money(Math.max(0, moneyLeft(result.data))) });
  showMessage(sign > 0 ? 'movedIn' : 'movedOut', args);
});

$('remove-goal').addEventListener('click', () => {
  const goal = openGoals(current.data).find((g) => g.id === goalId);
  $('goal-dialog').close();
  if (!goal) return render();
  const { id } = goal;
  const balance = goalBalance(goal);
  const title = typed(goal.title);
  ask(balance ? 'confirmRemoveGoal' : 'confirmRemoveEmptyGoal', { title, x: money(balance) }, 'remove', () => {
    if (!save((data) => removeGoal(data, { id, balance }))) return;
    render();
    $('add-goal').focus();
    showMessage('goalRemoved', () => ({ title }));
  });
});

// --- Search ---

$('search').addEventListener('input', () => renderSearch(current.data));
$('found-expenses').addEventListener('click', (event) => {
  const { action, id } = event.target.closest('button')?.dataset ?? {};
  if (action === 'again') fillAgain(id);
});

// --- Backup ---

for (const id of ['open-backup', 'newmonth-backup']) $(id).addEventListener('click', () => open('backup'));
$('backup-back').addEventListener('click', () => leaveTo('home'));

$('export').addEventListener('click', () => {
  message = null;
  refresh();
  if (current.status !== 'ok') return;
  const name = download(current.data);
  showMessage('exported', () => ({ name: ltr(name) }));
});

/** Sends a backup of everything to her Downloads folder. */
function download(data) {
  const { name, content } = buildBackup(data, new Date());
  sendFile(name, new Blob([content], { type: 'application/json' }));
  return name;
}

function sendFile(name, blob) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}

for (const button of document.querySelectorAll('[data-import]')) {
  button.addEventListener('click', () => {
    // Without this, choosing the same file again would do nothing.
    $('file').value = '';
    $('file').click();
  });
}

let latestImport = 0;

$('file').addEventListener('change', async () => {
  const [file] = $('file').files;
  if (!file) return;
  latestImport += 1;
  const thisImport = latestImport;
  let backup = { error: 'badFile' };
  try {
    if (file.size <= MAX_BACKUP_BYTES) backup = readBackup(await file.text());
  } catch {
    // The file could not be read: it stays a bad file.
  }
  if (thisImport !== latestImport) return; // she chose another file while this one was being read
  refresh();
  if (backup.error) return showMessage(backup.error, undefined, true);
  if (current.status === 'empty') return restore(backup.data);
  const [year, month, day] = backup.exportedOn.split('-');
  ask('confirmImport', { date: ltr(`${day}.${month}.${year}`) }, 'replace', () => restore(backup.data));
});

function restore(data) {
  if (store.replace(data).error) {
    refresh();
    return showMessage('actionFailed', undefined, true);
  }
  undo = null;
  form = null;
  pause();
  leaveTo('home');
  showMessage('restored');
}

// --- Unreadable data ---

$('start-over').addEventListener('click', () => {
  ask('confirmStartOver', {}, 'confirmStartOverYes', () => {
    const { error } = store.startOver();
    if (error) {
      refresh();
      return showMessage(error === 'saveFailed' ? 'actionFailed' : error, undefined, true);
    }
    undo = null;
    pause();
    form = null;
    leaveTo('home');
    showMessage('startedOver');
  });
});

// --- Language, other tabs, month change ---

for (const button of document.querySelectorAll('[data-lang]')) {
  button.addEventListener('click', () => {
    lang = button.dataset.lang;
    store.saveChoice(LANG_KEY, lang);
    render();
  });
}

// --- Background, text size and sound ---

/** A row of buttons of which one is pressed. The first name is the default. */
function choice(boxId, key, attribute, names, apply) {
  const set = (wanted) => {
    const chosen = names.includes(wanted) ? wanted : names[0];
    apply(chosen);
    for (const button of $(boxId).children) {
      button.setAttribute('aria-pressed', String(button.dataset[attribute] === chosen));
    }
  };
  for (const name of names) {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset[attribute] = name;
    button.dataset.tLabel = `${attribute}.${name}`;
    button.addEventListener('click', () => {
      set(name);
      store.saveChoice(key, name);
    });
    $(boxId).append(button);
  }
  set(store.loadChoice(key));
}

choice('backgrounds', BACKGROUND_KEY, 'background', ['white', 'cream', 'sky', 'mint', 'lilac', 'rose'], (name) => {
  document.body.dataset.background = name;
});
choice('sizes', SIZE_KEY, 'size', ['normal', 'large', 'huge'], (name) => {
  document.documentElement.dataset.size = name;
});
for (const button of $('sizes').children) button.dataset.t = 'sizeLetter';

let soundOn = store.loadChoice(SOUND_KEY) !== 'off';
$('sound').dataset.t = soundOn ? 'soundOn' : 'soundOff';
$('sound').addEventListener('click', () => {
  soundOn = !soundOn;
  store.saveChoice(SOUND_KEY, soundOn ? 'on' : 'off');
  $('sound').dataset.t = soundOn ? 'soundOn' : 'soundOff';
  render();
});

$('credit').addEventListener('mousemove', (event) => {
  const { left, width } = $('credit').getBoundingClientRect();
  $('credit').style.setProperty('--hue', Math.round(((event.clientX - left) / width) * 360 + 70) % 360);
});

playClicks(() => soundOn);

window.addEventListener('storage', (event) => {
  if (event.key === DATA_KEY || event.key === null) refresh();
});
window.addEventListener('focus', refresh);
document.addEventListener('visibilitychange', refresh);
setInterval(refresh, 30_000);

// After a reload she is on the same screen as before.
history.scrollRestoration = 'manual';
trail = trailOf(history.state);
history.replaceState({ trail }, '');
({ view, month: monthShown } = trail.at(-1));
render();
workOffline();
