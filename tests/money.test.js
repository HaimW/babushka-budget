import test from 'node:test';
import assert from 'node:assert/strict';
import { MAX_AGOROT, amountForField, formatAmount, parseAmount } from '../site/money.js';

test('AC6: accepted amounts become whole agorot', () => {
  const cases = {
    '12': 1200, '12.5': 1250, '12,50': 1250, ' 12.50 ': 1250, '0.01': 1, '0,1': 10,
    '19.99': 1999, '1.15': 115, '007': 700, '1000000': MAX_AGOROT, '1000000.00': MAX_AGOROT,
  };
  for (const [text, agorot] of Object.entries(cases)) assert.deepEqual(parseAmount(text), { agorot }, text);
});

test('AC7: everything else is rejected', () => {
  const bad = ['', ' ', '0', '0.00', '-5', '+5', 'abc', '12a', '1.234', '1,234.50', '1,000', '1 000', '12.', '.5', '1e3', '٣', '12\n13'];
  for (const text of bad) assert.deepEqual(parseAmount(text), { error: 'badAmount' }, JSON.stringify(text));
  for (const text of ['1000000.01', '1000001', '9'.repeat(400)]) assert.deepEqual(parseAmount(text), { error: 'tooBig' });
});

test('amounts show two decimals and no thousands separator', () => {
  assert.equal(formatAmount(125050), '1250.50 ₪');
  assert.equal(formatAmount(5), '0.05 ₪');
  assert.equal(formatAmount(0), '0.00 ₪');
  assert.throws(() => formatAmount(-1));
  assert.throws(() => formatAmount(0.5));
});

test('a prefilled amount can be saved again unchanged', () => {
  assert.equal(amountForField(350000), '3500');
  for (const agorot of [1, 10, 1250, 350000, MAX_AGOROT]) {
    assert.deepEqual(parseAmount(amountForField(agorot)), { agorot });
  }
});
