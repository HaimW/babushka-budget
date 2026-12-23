import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BUILT_IN_CATEGORIES, INCOME_KINDS } from '../site/budget.js';
import { chooseLang, text } from '../site/text.js';

const site = (name) => readFileSync(new URL(`../site/${name}`, import.meta.url), 'utf8');

test('AC16: both languages have the same keys, all filled in', () => {
  assert.deepEqual(Object.keys(text), ['he', 'ru']);
  assert.deepEqual(Object.keys(text.he).sort(), Object.keys(text.ru).sort());
  for (const [lang, entries] of Object.entries(text)) {
    for (const [key, value] of Object.entries(entries)) assert.ok(value.trim(), `${lang} ${key}`);
  }
});

test('AC14: both languages use the same {values}', () => {
  const values = (sentence) => (sentence.match(/\{\w+\}/g) ?? []).sort();
  for (const key of Object.keys(text.he)) assert.deepEqual(values(text.he[key]), values(text.ru[key]), key);
});

test('AC14: every key the page asks for exists', () => {
  const keys = [...site('index.html').matchAll(/data-t(?:-label)?="([^"]+)"/g)].map((match) => match[1]);
  assert.ok(keys.length > 20);
  for (const key of keys) assert.ok(Object.hasOwn(text.he, key), key);
});

test('AC14: every key and error used in the code exists', () => {
  const calls = /\b(?:t|showMessage|ask)\('([^']+)'|\bsay\([^\n]*?\), (?:[^\n']*\? )?'([^']+)'(?: : '([^']+)')?/g;
  const keys = [...site('main.js').matchAll(calls)].flatMap((match) => match.slice(1).filter(Boolean));
  for (const [, key] of site('main.js').matchAll(/(?:showMessage\(|const key = )[^\n]*\? '([^']+)' : /g)) keys.push(key);
  assert.ok(keys.length > 20);
  for (const name of ['main.js', 'budget.js', 'store.js', 'backup.js', 'money.js']) {
    for (const [, key] of site(name).matchAll(/return \{ error: '([^']+)'/g)) keys.push(key);
  }
  // Never shown as text: these two only change which screen she sees.
  const internal = ['empty', 'newMonth'];
  for (const key of keys) assert.ok(internal.includes(key) || Object.hasOwn(text.he, key), key);
});

test('AC65: every text the Excel files use exists', () => {
  for (const [, key] of site('report.js').matchAll(/\bt\('([^']+)'\)/g)) assert.ok(Object.hasOwn(text.he, key), key);
});

test('AC40, AC42: every income kind and category has a name', () => {
  for (const kind of INCOME_KINDS) assert.ok(text.he[`income.${kind}`], kind);
  for (const category of [...BUILT_IN_CATEGORIES, 'bills']) assert.ok(text.he[`cat.${category}`], category);
});

test('AC14: no Hebrew or Russian text outside text.js', () => {
  for (const name of ['index.html', 'main.js', 'budget.js', 'store.js', 'backup.js', 'money.js', 'offline.js', 'report.js', 'sound.js', 'xlsx.js', 'style.css']) {
    assert.doesNotMatch(site(name), /[\u0590-\u05ff\u0400-\u04ff]/, name);
  }
});

test('first start: Russian if Chrome is in Russian, otherwise Hebrew', () => {
  assert.equal(chooseLang(null, 'ru-RU'), 'ru');
  assert.equal(chooseLang(null, 'ru'), 'ru');
  assert.equal(chooseLang(null, 'he'), 'he');
  assert.equal(chooseLang(null, 'en-US'), 'he');
  assert.equal(chooseLang(null, undefined), 'he');
  assert.equal(chooseLang('he', 'ru'), 'he');
  assert.equal(chooseLang('ru', 'en'), 'ru');
  assert.equal(chooseLang('__proto__', 'en'), 'he');
});
