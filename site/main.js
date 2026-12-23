// The only file that touches the page.
import {
  BUILT_IN_CATEGORIES, addCategory, addExpense, addPayment, changePayment, deleteLastExpense,
  lastExpense, moneyLeft, paymentsTotal, removeCategory, removePayment, renameCategory,
  restoreExpense, setBudget,
} from './budget.js';
import { MAX_BACKUP_BYTES, buildBackup, readBackup } from './backup.js';
import { amountForField, formatAmount, parseAmount } from './money.js';
import { DATA_KEY, createStore } from './store.js';
import { chooseLang, text } from './text.js';

const $ = (id) => document.getElementById(id);
const store = createStore(() => window.localStorage);

let lang = chooseLang(store.loadLang(), navigator.language);
let current = store.load();
let view = 'home'; // What she opened. screen() may show something else, e.g. on first run.
let message = null; // { key, args, bad, id }
let messageId = 0;
let undo = null; // { expense, index, category } after a delete
let renamingId = null;
let paymentId = null; // The payment being changed, or null when adding one.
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
  return current.status === 'empty' ? 'budget' : view;
}

function render() {
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === 'he' ? 'rtl' : 'ltr';
  for (const element of document.querySelectorAll('[data-t]')) say(element, element.dataset.t);
  for (const element of document.querySelectorAll('[data-t-label]')) {
    element.setAttribute('aria-label', t(element.dataset.tLabel));
  }
  for (const button of document.querySelectorAll('[data-lang]')) {
    button.setAttribute('aria-pressed', String(button.dataset.lang === lang));
  }

  for (const section of document.querySelectorAll('main > section')) {
    section.hidden = section.id !== `view-${screen()}`;
  }
  const firstRun = current.status === 'empty';
  $('budget-back').hidden = firstRun;
  $('open-payments').hidden = firstRun;
  $('first-run-import').hidden = !firstRun;

  if (current.data) {
    renderHome(current.data);
    renderPayments(current.data);
    renderOwnCategories(current.data);
  }
  renderErrors();
  renderMessage();
}

function renderHome(data) {
  const now = new Date();
  const left = moneyLeft(data, now);
  const month = typed(t(`month.${now.getMonth() + 1}`));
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
  if (data.monthlyPayments.length) say($('payments-taken'), 'paymentsTaken', { x: money(paymentsTotal(data)) });
  else say($('payments-taken'), null);

  renderCategories(data);

  $('undo').hidden = !undo;
  if (undo) say($('undo'), 'undo', { x: money(undo.expense.amountAgorot), cat: undo.category() });
  const last = lastExpense(data, now);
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

function row(title, amount, ...buttons) {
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
  item.append(what, ...buttons);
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
  if (data.monthlyPayments.length) say($('payments-total'), 'paymentsTotal', { x: money(paymentsTotal(data)) });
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
  const host = openDialog() ?? $(`view-${screen()}`);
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
  if (current.status !== 'ok') {
    for (const id of ['category-dialog', 'payment-dialog']) if ($(id).open) $(id).close();
  }
  render();
}

function goTo(name) {
  view = name;
  message = null;
  errors.clear();
  refresh();
  window.scrollTo(0, 0);
  const section = $(`view-${screen()}`);
  (section.querySelector('h1[tabindex]') ?? section.querySelector('input[type="text"]')).focus({ preventScroll: true });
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
  if (!button || button.dataset.lang) return;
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

// An error goes away as soon as she starts correcting that field.
document.addEventListener('input', (event) => {
  if (errors.delete(event.target.closest('[aria-describedby]')?.id)) renderErrors();
});

/** Applies a change to what is stored now. Only the budget can be saved when nothing is stored yet. */
function save(change, fields) {
  return finish(store.update((data) => (data ? change(data) : { error: 'empty' })), fields);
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
  if (result.error === 'unreadable' || result.error === 'empty') {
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

// --- Budget ---

$('budget-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const { agorot, error } = parseAmount($('budget').value);
  if (error) return showErrors([['budget', error]]);
  if (!finish(store.update((data) => setBudget(data, agorot)), {})) return;
  $('budget').value = '';
  goTo('home');
  showMessage('budgetSaved', () => ({ x: money(agorot) }));
});

$('open-budget').addEventListener('click', () => {
  $('budget').value = amountForField(current.data.budgetAgorot);
  goTo('budget');
});
$('budget-back').addEventListener('click', () => goTo('home'));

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
  const result = save((data) => deleteLastExpense(data, id, new Date()));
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
$('payments-back').addEventListener('click', () => goTo('budget'));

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

$('open-backup').addEventListener('click', () => goTo('backup'));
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
    $('budget').value = '';
    goTo('home');
    showMessage('startedOver');
  });
});

// --- Language, other tabs, month change ---

for (const button of document.querySelectorAll('[data-lang]')) {
  button.addEventListener('click', () => {
    lang = button.dataset.lang;
    store.saveLang(lang);
    render();
  });
}

window.addEventListener('storage', (event) => {
  if (event.key === DATA_KEY || event.key === null) refresh();
});
window.addEventListener('focus', refresh);
document.addEventListener('visibilitychange', refresh);
setInterval(refresh, 30_000);

render();
