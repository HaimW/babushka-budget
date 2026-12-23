export const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

export const sample = () => ({
  version: 1,
  budgetAgorot: 350000,
  categories: [{ id: id(1), title: 'Cat' }],
  monthlyPayments: [{ id: id(2), title: 'Rent', amountAgorot: 200000 }],
  expenses: [
    { id: id(3), amountAgorot: 1250, category: 'food', date: '2026-12-01', note: '' },
    { id: id(4), amountAgorot: 500, category: id(1), date: '2026-12-31', note: 'לחם и хлеб' },
  ],
});

/** Every way one stored object can be wrong. Storage and import must both reject all of them. */
export const invalidData = () => {
  const broken = {};
  const add = (name, change) => {
    const data = sample();
    broken[name] = change(data) ?? data;
  };
  add('null', () => []);
  add('unknown version', (d) => { d.version = 2; });
  add('version as text', (d) => { d.version = '1'; });
  for (const amount of [0, -1, 12.5, '1250', null, 100_000_001]) {
    add(`budget ${JSON.stringify(amount)}`, (d) => { d.budgetAgorot = amount; });
    add(`payment ${JSON.stringify(amount)}`, (d) => { d.monthlyPayments[0].amountAgorot = amount; });
    add(`expense ${JSON.stringify(amount)}`, (d) => { d.expenses[0].amountAgorot = amount; });
  }
  for (const list of ['categories', 'monthlyPayments', 'expenses']) {
    add(`no ${list}`, (d) => { delete d[list]; });
    add(`${list} not a list`, (d) => { d[list] = {}; });
    add(`${list} holds null`, (d) => { d[list].push(null); });
    add(`${list} repeated id`, (d) => { d[list].push({ ...d[list][0] }); });
    add(`${list} bad id`, (d) => { d[list][0].id = 'x'; });
    add(`${list} unknown field`, (d) => { d[list][0].extra = 1; });
    add(`${list} missing field`, (d) => { delete d[list][0].id; });
  }
  add('unknown top field', (d) => { d.extra = 1; });
  add('__proto__ field', (d) => JSON.parse(JSON.stringify(d).replace('{', '{"__proto__":{},')));
  add('__proto__ in place of a field', (d) => JSON.parse(JSON.stringify(d).replace('"version"', '"__proto__"')));
  for (const title of ['', ' ', ' Cat', 'a'.repeat(31), '\u200f', 'a\nb', 5, null]) {
    add(`category title ${JSON.stringify(title)}`, (d) => { d.categories[0].title = title; });
    add(`payment title ${JSON.stringify(title)}`, (d) => { d.monthlyPayments[0].title = title; });
  }
  add('repeated category title', (d) => { d.categories.push({ id: id(9), title: 'CAT' }); });
  add('13 categories', (d) => { for (let n = 0; n < 12; n += 1) d.categories.push({ id: id(20 + n), title: `c${n}` }); });
  add('21 payments', (d) => {
    for (let n = 0; n < 20; n += 1) d.monthlyPayments.push({ id: id(20 + n), title: 'p', amountAgorot: 1 });
  });
  for (const category of ['Cat', 'toys', '__proto__', 'constructor', 'toString', id(2), '', null, ['food']]) {
    add(`category ${JSON.stringify(category)}`, (d) => { d.expenses[0].category = category; });
  }
  for (const date of ['2026-02-30', '2026-13-01', '2026-12-1', '2026-12-31T00:00', '', null]) {
    add(`date ${JSON.stringify(date)}`, (d) => { d.expenses[0].date = date; });
  }
  add('long note', (d) => { d.expenses[0].note = 'a'.repeat(201); });
  add('note not text', (d) => { d.expenses[0].note = null; });
  return Object.entries(broken);
};
