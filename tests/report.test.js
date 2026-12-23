import test from 'node:test';
import assert from 'node:assert/strict';
import { monthSheets, yearSheets } from '../site/report.js';
import { buildXlsx } from '../site/xlsx.js';
import { sample } from './helpers.js';

const words = { t: (key) => key, nameOf: (category) => `name of ${category}` };
const cell = (agorot) => ({ agorot });

test('AC65: a month has its sums, categories and expenses', () => {
  const [summary, categories, expenses] = monthSheets(sample(), '2026-11', words);
  assert.deepEqual(summary.rows, [
    ['month.11 2026', 'col.amount'], ['income.pension', cell(320000)], ['monthIncome', cell(320000)], ['Rent', cell(190000)],
    ['monthPayments', cell(190000)], ['monthSpent', cell(7000)], ['col.saved', cell(15000)], ['col.left', cell(108000)]]);
  assert.deepEqual(categories.rows.slice(1), [['name of gifts', cell(7000)]]);
  assert.deepEqual(expenses.rows.slice(1), [[{ date: '2026-11-30' }, 'name of gifts', 'old', cell(7000)]]);
});

test('AC65: a year has all its months and expenses', () => {
  const [summary, , expenses] = yearSheets(sample(), '2026', words);
  assert.equal(summary.rows.length, 1 + 3 + 1);
  assert.deepEqual(expenses.rows.slice(1).map(([{ date }]) => date), ['2026-11-30', '2026-12-01', '2026-12-31']);
});

test('AC65: text is escaped, and what XML cannot hold is left out', () => {
  const bytes = buildXlsx([{ name: 'a/b[1]:' + 'x'.repeat(40), widths: [9], rows: [['h'], ['<&"\u0001=1+1 לחם'], [{ date: '2026-12-01' }], [cell(-1250)], [null]] }], true);
  const content = new TextDecoder().decode(bytes);
  assert.ok(content.startsWith('PK'));
  assert.ok(content.includes('&lt;&amp;&quot;=1+1 לחם'));
  assert.ok(content.includes('<v>46357</v>') && content.includes('<v>-12.5</v>'));
  assert.ok(content.includes('rightToLeft="1"'));
  assert.ok(content.includes(`name="a b 1  ${'x'.repeat(24)}"`));
});
