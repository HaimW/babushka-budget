// The only file that touches the page.
import {
  BUILT_IN_CATEGORIES, INCOME_KINDS, MAX_INCOMES, addCategory, addExpense, addPayment, allMonths,
  changePayment, cleanTitle, dateKey, deleteLastExpense, isNewMonth, lastExpense, missingRegular,
  monthFigures, nextIncomes, removeCategory, removePayment, renameCategory, restoreExpense, setIncomes,
  skipsMonths, startMonth, titleError,
} from './budget.js';
import { MAX_BACKUP_BYTES, buildBackup, readBackup } from './backup.js';
import { amountForField, formatAmount, parseAmount, tidyAmount } from './money.js';
import { playClicks } from './sound.js';
import { BACKGROUND_KEY, DATA_KEY, LANG_KEY, createStore } from './store.js';
import { chooseLang, text } from './text.js';

const $ = (id) => document.getElementById(id);
const store = createStore(() => window.localStorage);

let lang = chooseLang(store.loadChoice(LANG_KEY), navigator.language);
let current = store.load();
let view = 'home'; // What she opened. screen() may show something else, e.g. on first run.
let message = null; // { key, args, bad, id }
let messageId = 0;
let undo = null; // { expense, index, category } after a delete
let renamingId = null;
let paymentId = null; // The payment being changed, or null when adding one.
let monthShown = null; // The month open on the 'month' screen, as YYYY-MM.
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
  if (isNewMonth(current.data, new Date()) && !['months', 'month', 'backup'].includes(view)) return 'newmonth';
  if (view === 'month' && !monthFigures(current.data, monthShown)) return 'months';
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
  }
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
  const { month, incomes, income, payments, expenses, spent, left } = figures;
  say($('month-title'), 'monthOnly', { month: monthAndYear(month) });
  say($('month-left'), left < 0 ? 'overspent' : 'monthLeft', { x: money(Math.abs(left)) });
  redraw($('month-sums'), figures, () => {
    $('month-sums').replaceChildren(
      ...incomes.filter((i) => i.amountAgorot).map((i) => row(incomeName(i), formatAmount(i.amountAgorot), t('incomeLine'))),
      row(t('monthIncome'), formatAmount(income)),
      ...payments.map(({ title, amountAgorot }) => row(title, formatAmount(amountAgorot), t('monthlyPayment'))),
      row(t('monthSpent'), formatAmount(spent)),
    );
  });
  renderExpenses($('month-expenses'), $('month-empty'), expenses, data);
}

function renderExpenses(list, empty, expenses, data) {
  empty.hidden = expenses.length > 0;
  redraw(list, [expenses, data.categories], () => {
    // Newest first: by date, and within a day the last one entered.
    const sorted = [...expenses].reverse().sort((a, b) => b.date.localeCompare(a.date));
    list.replaceChildren(...sorted.map(({ amountAgorot, category, date, note }) => {
      const sum = document.createElement('bdi');
      sum.className = 'sum';
      sum.dir = 'ltr';
      sum.textContent = formatAmount(amountAgorot);
      return row(categoryName(category)().value, null, `${date.slice(8)}.${date.slice(5, 7)}`, note, sum);
    }));
  });
}

function renderHome(data) {
  const { left, income, spent, expenses } = monthFigures(data, data.month);
  renderExpenses($('home-expenses'), $('home-empty'), expenses, data);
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

  renderCategories(data);

  $('undo').hidden = !undo;
  if (undo) say($('undo'), 'undo', { x: money(undo.expense.amountAgorot), cat: undo.category() });
  const last = lastExpense(data);
  $('delete-last').hidden = !last;
  $('delete-last').dataset.id = last?.id ?? '';
  if (last) say($('delete-last'), 'deleteLast', { x: money(last.amountAgorot), cat: categoryName(last.category)() });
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
      label.append(radio, name);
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

/** Rereads storage: after a save here or in another tab, and when the month may have changed. */
function refresh() {
  current = store.load();
  const turned = screen() === 'newmonth' && drawnScreen !== 'newmonth' && drawnScreen !== null;
  if (turned) {
    message = null;
    closeHelp();
  }
  if (current.status !== 'ok' || turned) {
    for (const id of ['category-dialog', 'payment-dialog']) if ($(id).open) $(id).close();
    // The question about removing a payment. One about restoring a copy may stay.
    if (turned && view === 'payments' && $('confirm-dialog').open) $('confirm-dialog').close();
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
  if (!button || button.dataset.lang || button.closest('#backgrounds')) return;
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
  (field.matches('input') ? field : field.querySelector('input')).focus();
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
  saveIncomes(store.update(change), (data) => (
    showMessage('monthStarted', () => ({ month: monthOnly(data.month), old: monthOnly(from) }))
  ));
}

function saveIncomes(result, done) {
  // Changed in another tab: show what is stored now, so she can check it and save again.
  if (result.error === 'changed') form = null;
  if (!finish(result, {})) return;
  form = null;
  goTo('home');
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
  goTo('income');
});
$('income-back').addEventListener('click', () => {
  form = null;
  goTo('home');
});

for (const id of ['open-months', 'newmonth-months']) $(id).addEventListener('click', () => goTo('months'));
$('months-back').addEventListener('click', () => goTo('home'));
$('month-back').addEventListener('click', () => goTo('months'));
$('months').addEventListener('click', (event) => {
  const month = event.target.closest('button')?.dataset.month;
  if (!month) return;
  monthShown = month;
  goTo('month');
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
  if (!save((data) => addExpense(data, expense), { noCategory: 'category', noteTooLong: 'note' })) return;
  event.target.reset();
  render();
  $('amount').focus({ preventScroll: true });
  const name = categoryName(category);
  showMessage('saved', () => ({ x: money(agorot), cat: name() }));
});

$('delete-last').addEventListener('click', () => {
  const { id } = $('delete-last').dataset;
  const result = save((data) => deleteLastExpense(data, id));
  if (!result) return;
  const { expense } = result.undo;
  const name = categoryName(expense.category);
  undo = { ...result.undo, category: name };
  render();
  $('undo').focus({ preventScroll: true });
  showMessage('deleted', () => ({ x: money(expense.amountAgorot), cat: name() }));
});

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
for (const id of ['category-dialog', 'payment-dialog']) {
  $(id).addEventListener('close', () => {
    for (const input of $(id).querySelectorAll('input')) errors.delete(input.id);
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

$('open-payments').addEventListener('click', () => goTo('payments'));
$('payments-back').addEventListener('click', () => goTo('home'));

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

// --- Backup ---

for (const id of ['open-backup', 'newmonth-backup']) $(id).addEventListener('click', () => goTo('backup'));
$('backup-back').addEventListener('click', () => goTo('home'));

$('export').addEventListener('click', () => {
  message = null;
  refresh();
  if (current.status !== 'ok') return;
  const { name, content } = buildBackup(current.data, new Date());
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([content], { type: 'application/json' }));
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
  showMessage('exported', () => ({ name: ltr(name) }));
});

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
  goTo('home');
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
    goTo('home');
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

// --- Background ---

const BACKGROUNDS = ['white', 'cream', 'sky', 'mint', 'lilac', 'rose'];

function setBackground(name) {
  const chosen = BACKGROUNDS.includes(name) ? name : 'white';
  document.body.dataset.background = chosen;
  for (const button of $('backgrounds').children) {
    button.setAttribute('aria-pressed', String(button.dataset.background === chosen));
  }
}

for (const name of BACKGROUNDS) {
  const button = document.createElement('button');
  button.type = 'button';
  button.dataset.background = name;
  button.dataset.tLabel = `background.${name}`;
  button.addEventListener('click', () => {
    setBackground(name);
    store.saveChoice(BACKGROUND_KEY, name);
  });
  $('backgrounds').append(button);
}
setBackground(store.loadChoice(BACKGROUND_KEY));

$('credit').addEventListener('mousemove', (event) => {
  const { left, width } = $('credit').getBoundingClientRect();
  $('credit').style.setProperty('--hue', Math.round(((event.clientX - left) / width) * 360 + 70) % 360);
});

playClicks();

window.addEventListener('storage', (event) => {
  if (event.key === DATA_KEY || event.key === null) refresh();
});
window.addEventListener('focus', refresh);
document.addEventListener('visibilitychange', refresh);
setInterval(refresh, 30_000);

render();
