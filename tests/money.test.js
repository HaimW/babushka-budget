import test from 'node:test';
import assert from 'node:assert/strict';
import { MAX_AGOROT, amountForField, formatAmount, parseAmount, tidyAmount } from '../site/money.js';

test('AC6: accepted amounts become whole agorot', () => {
  const cases = {
    '12': 1200, '12.5': 1250, '12,50': 1250, ' 12.50 ': 1250, '0.01': 1, '0,1': 10,
    '19.99': 1999, '1.15': 115, '007': 700, '1000000': MAX_AGOROT, '1000000.00': MAX_AGOROT,
    '1,000': 100000, '8,000': 800000, '1,234.5': 123450, '1,234.50': 123450, '12,345': 1234500, '1,000,000': MAX_AGOROT,
  };
  for (const [text, agorot] of Object.entries(cases)) assert.deepEqual(parseAmount(text), { agorot }, text);
});

test('AC7: everything else is rejected', () => {
  const bad = ['', ' ', '0', '0.00', '-5', '+5', 'abc', '12a', '1.234', '1.000', '1,234,50', '1,00,0', '0,500', '1234,567', ',500', '1,000,', '1 000', '12.', '.5', '1e3', '٣', '12\n13'];
  for (const text of bad) assert.deepEqual(parseAmount(text), { error: 'badAmount' }, JSON.stringify(text));
  for (const text of ['1,000,001', '1000000.01', '1000001', '9'.repeat(400)]) assert.deepEqual(parseAmount(text), { error: 'tooBig' });
});

test('amounts show two decimals, and commas between thousands', () => {
  assert.equal(formatAmount(125050), '1,250.50 ₪');
  assert.equal(formatAmount(99999), '999.99 ₪');
  assert.equal(formatAmount(100000), '1,000.00 ₪');
  assert.equal(formatAmount(123456789), '1,234,567.89 ₪');
  assert.equal(formatAmount(5), '0.05 ₪');
  assert.equal(formatAmount(0), '0.00 ₪');
  assert.throws(() => formatAmount(-1));
  assert.throws(() => formatAmount(0.5));
});

test('a prefilled amount can be saved again unchanged', () => {
  assert.equal(amountForField(350000), '3,500');
  for (const agorot of [1, 10, 1250, 350000, 123456, MAX_AGOROT]) {
    assert.deepEqual(parseAmount(amountForField(agorot)), { agorot });
  }
});

/** Types like a person: `|` is the caret, `<` is Backspace. Returns the field with its caret. */
function type(keys, start = '|') {
  let caret = start.indexOf('|');
  let value = start.replace('|', '');
  let commaMark = false;
  for (const key of keys) {
    if (key === '<') {
      if (caret === 0) continue;
      value = value.slice(0, caret - 1) + value.slice(caret);
      caret -= 1;
    } else {
      value = value.slice(0, caret) + key + value.slice(caret);
      caret += 1;
    }
    ({ value, caret, commaMark } = tidyAmount({ value, caret, typed: key === '<' ? '' : key, isPaste: false, commaMark }));
  }
  return `${value.slice(0, caret)}|${value.slice(caret)}`;
}

test('AC47: commas appear while typing', () => {
  const cases = {
    8: '8|', 800: '800|', 8000: '8,000|', 1234567: '1,234,567|', '1234.5': '1,234.5|',
    '12,50': '12.50|', '1234,50': '1,234.50|', '0,5': '0.5|', '0500': '500|',
    '8,000': '8,000|', '1,234,567': '1,234,567|', '8,000,50': '8,000.50|',
    '8000<': '800|', '8000<<<<': '|', '1234,5<<': '1,234|', '1234,<5': '12,345|',
  };
  for (const [keys, field] of Object.entries(cases)) assert.equal(type(keys), field, keys);
});

test('AC47: typing in the middle keeps the caret with its digit', () => {
  assert.equal(type('9', '1|,234'), '19|,234');
  assert.equal(type('9', '1,2|34'), '12,9|34');
  assert.equal(type('<', '1,|234'), '1|,234', 'a comma cannot be deleted, only stepped over');
  assert.equal(type('<<', '1,|234'), '|234');
  assert.equal(type('<', '12,3|45'), '1,2|45');
});

test('AC47: what is not an amount is left alone, and never turns into another amount', () => {
  assert.equal(type('abc'), 'abc|');
  assert.equal(type('-5'), '-5|');
  for (const keys of ['0,500', '1.234', '12,5,', '1..']) assert.deepEqual(parseAmount(type(keys).replace('|', '')), { error: 'badAmount' }, keys);
  const paste = (value) => tidyAmount({ value, caret: value.length, typed: '', isPaste: true, commaMark: false }).value;
  assert.equal(paste('8000'), '8,000');
  assert.equal(paste('12,50'), '12.50');
  assert.equal(paste('1,234.50'), '1,234.50');
  assert.equal(paste('1,00,0'), '1,00,0');
});

test('AC64: a sum is added up', () => {
  const sums = { '25+40+12': 7700, '1,000+0.50': 100050, '25 + 40': 6500, '25+': 2500, '25 + ': 2500, '12,50+1': 1350 };
  for (const [text, agorot] of Object.entries(sums)) assert.deepEqual(parseAmount(text), { agorot }, text);
  for (const text of ['+', '+5', '5++5', '5+a', '5+0', '5-2', '5++']) assert.deepEqual(parseAmount(text), { error: 'badAmount' }, text);
  assert.deepEqual(parseAmount('1,000,000+0.01'), { error: 'tooBig' });
});

test('AC64: commas appear in each number of a sum while typing', () => {
  assert.equal(type('8000+1200'), '8,000+1,200|');
  assert.equal(type('12,50+3,5'), '12.50+3.5|');
  assert.equal(type('8000+<'), '8,000|');
  assert.equal(type('+', '8,0|00'), '80+|0');
  assert.equal(type('<', '8,000+|500'), '8,000|,500');
  assert.equal(type('9', '1|,234+5'), '19|,234+5');
  const { value } = tidyAmount({ value: '8000+12,50', caret: 10, typed: '', isPaste: true, commaMark: false });
  assert.equal(value, '8,000+12.50');
});
