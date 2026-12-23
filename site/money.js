// Amounts are whole agorot everywhere. Only this file converts to and from text.

export const MAX_AGOROT = 100_000_000;

const AMOUNT = /^(\d+)(?:[.,](\d{1,2}))?$/;
// A comma before exactly three digits separates thousands: 8,000 or 1,234.50. Before one or two it is a decimal: 12,50.
const GROUPED = /^([1-9]\d{0,2}(?:,\d{3})+)(?:\.(\d{1,2}))?$/;

export function isAmount(value) {
  return Number.isInteger(value) && value >= 1 && value <= MAX_AGOROT;
}

/** An income may be 0: nothing came in from it this month. */
export const isIncomeAmount = (value) => value === 0 || isAmount(value);

/** Returns { agorot } or { error: 'badAmount' | 'tooBig' }. Adds up 25+40+12; a last + with nothing after it is ignored. */
export function parseAmount(text) {
  const terms = text.trim().replace(/(?<=\d\s*)\+$/, '').split('+').map(parseOne);
  const wrong = terms.find((term) => term.error);
  if (wrong) return wrong;
  const agorot = terms.reduce((all, term) => all + term.agorot, 0);
  return agorot > MAX_AGOROT ? { error: 'tooBig' } : { agorot };
}

function parseOne(text) {
  const match = AMOUNT.exec(text.trim()) ?? GROUPED.exec(text.trim());
  if (!match) return { error: 'badAmount' };
  const shekels = match[1].replaceAll(',', '').replace(/^0+/, '');
  if (shekels.length > 9) return { error: 'tooBig' };
  const agorot = Number(shekels) * 100 + Number((match[2] ?? '').padEnd(2, '0'));
  if (agorot === 0) return { error: 'badAmount' };
  if (agorot > MAX_AGOROT) return { error: 'tooBig' };
  return { agorot };
}

const withCommas = (shekels) => shekels.replace(/\B(?=(\d{3})+$)/g, ',');

/**
 * Tidies an amount while it is being typed: 8000 becomes 8,000. The commas in the field are always
 * ours, so a comma she types is a decimal mark (12,50 becomes 12.50) until three digits follow it:
 * then she meant thousands (8,000). `commaMark` remembers that between keys. Text that is not an
 * amount is left alone, for the usual message when she saves.
 */
export function tidyAmount(input) {
  const { value, caret, typed, commaMark } = input;
  if (!value.includes('+')) return tidyOne(input);
  // A sum such as 25+40: tidy the number she is in.
  const terms = value.split('+');
  if (input.isPaste || typed.length > 1) {
    const all = terms.map((term) => tidyOne({ value: term, caret: 0, typed: '', isPaste: true, commaMark: false }).value).join('+');
    return { value: all, caret: all.length, commaMark: false };
  }
  let at = 0;
  let inside = caret;
  while (inside > terms[at].length) {
    inside -= terms[at].length + 1;
    at += 1;
  }
  const plus = typed === '+';
  const tidy = tidyOne({ value: terms[at], caret: inside, typed: plus ? '' : typed, isPaste: false, commaMark: !plus && commaMark });
  terms[at] = tidy.value;
  // A + typed inside 8,000 leaves two numbers to tidy.
  if (plus && at > 0) terms[at - 1] = tidyOne({ value: terms[at - 1], caret: 0, typed: '', isPaste: false, commaMark: false }).value;
  const before = terms.slice(0, at).reduce((length, term) => length + term.length + 1, 0);
  return { value: terms.join('+'), caret: before + tidy.caret, commaMark: tidy.commaMark };
}

function tidyOne({ value, caret, typed, isPaste, commaMark }) {
  const asIs = { value, caret, commaMark: false };
  let text = value;
  let mark = commaMark;
  if (isPaste || typed.length > 1) {
    if (AMOUNT.test(value.trim())) text = value.replace(',', '.');
    else if (!GROUPED.test(value.trim())) return asIs;
    mark = false;
  } else if (typed === ',') {
    text = `${value.slice(0, caret - 1)}.${value.slice(caret)}`;
    mark = true;
  } else if (typed === '.') mark = false;

  const bare = text.replaceAll(',', '').trim();
  if (!/^\d+(?:\.\d*)?$/.test(bare)) return asIs;
  let [shekels, fraction] = bare.split('.');
  // What stands before the caret, without commas, tells where to put it back.
  let before = text.slice(0, caret).replaceAll(',', '').trimStart().length;
  if (mark && fraction?.length === 3 && /^[1-9]/.test(shekels)) {
    if (before > shekels.length) before -= 1;
    shekels += fraction;
    fraction = undefined;
  }
  const zeros = /^0*(?=\d)/.exec(shekels)[0].length;
  shekels = shekels.slice(zeros);
  before = Math.max(0, before - zeros);

  const tidy = withCommas(shekels) + (fraction === undefined ? '' : `.${fraction}`);
  let position = 0;
  for (let seen = 0; seen < before && position < tidy.length; position += 1) if (tidy[position] !== ',') seen += 1;
  return { value: tidy, caret: position, commaMark: mark && fraction !== undefined };
}

function digits(agorot) {
  const fraction = String(agorot % 100).padStart(2, '0');
  return `${withCommas(String(Math.floor(agorot / 100)))}.${fraction}`;
}

/** 125050 -> "1,250.50 ₪". Overspending is said in words, so negatives never get here. */
export function formatAmount(agorot) {
  if (!Number.isInteger(agorot) || agorot < 0) throw new RangeError('Expected whole agorot, 0 or more');
  return `${digits(agorot)} ₪`;
}

/** Text to prefill an amount field: 350000 -> "3,500", 1250 -> "12.50". */
export function amountForField(agorot) {
  return digits(agorot).replace(/\.00$/, '');
}
