// Amounts are whole agorot everywhere. Only this file converts to and from text.

export const MAX_AGOROT = 100_000_000;

const AMOUNT = /^(\d+)(?:[.,](\d{1,2}))?$/;

export function isAmount(value) {
  return Number.isInteger(value) && value >= 1 && value <= MAX_AGOROT;
}

/** An income may be 0: nothing came in from it this month. */
export const isIncomeAmount = (value) => value === 0 || isAmount(value);

/** Returns { agorot } or { error: 'badAmount' | 'tooBig' }. */
export function parseAmount(text) {
  const match = AMOUNT.exec(text.trim());
  if (!match) return { error: 'badAmount' };
  const shekels = match[1].replace(/^0+/, '');
  if (shekels.length > 9) return { error: 'tooBig' };
  const agorot = Number(shekels) * 100 + Number((match[2] ?? '').padEnd(2, '0'));
  if (agorot === 0) return { error: 'badAmount' };
  if (agorot > MAX_AGOROT) return { error: 'tooBig' };
  return { agorot };
}

function digits(agorot) {
  const fraction = String(agorot % 100).padStart(2, '0');
  return `${Math.floor(agorot / 100)}.${fraction}`;
}

/** 125050 -> "1250.50 ₪". Overspending is said in words, so negatives never get here. */
export function formatAmount(agorot) {
  if (!Number.isInteger(agorot) || agorot < 0) throw new RangeError('Expected whole agorot, 0 or more');
  return `${digits(agorot)} ₪`;
}

/** Text to prefill an amount field: 350000 -> "3500", 1250 -> "12.50". */
export function amountForField(agorot) {
  return digits(agorot).replace(/\.00$/, '');
}
