export const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

export const income = (amountAgorot) => [{ id: id(70), kind: 'pension', title: '', amountAgorot }];

export const sample = () => ({
  version: 3,
  month: '2026-12',
  incomes: [...income(250000), { id: id(71), kind: 'other', title: 'Gift', amountAgorot: 100000 }],
  categories: [{ id: id(1), title: 'Cat' }],
  monthlyPayments: [{ id: id(2), title: 'Rent', amountAgorot: 200000 }],
  closedMonths: [
    { month: '2026-10', incomes: [{ kind: 'other', title: '', amountAgorot: 300000 }], payments: [] },
    { month: '2026-11', incomes: [{ kind: 'pension', title: '', amountAgorot: 320000 }], payments: [{ title: 'Rent', amountAgorot: 190000 }] },
  ],
  expenses: [
    { id: id(6), amountAgorot: 7000, category: 'gifts', date: '2026-11-30', note: 'old' },
    { id: id(3), amountAgorot: 1250, category: 'food', date: '2026-12-01', note: '' },
    { id: id(4), amountAgorot: 500, category: id(1), date: '2026-12-31', note: 'לחם и хлеб' },
  ],
  limits: [{ category: 'food', amountAgorot: 150000 }, { category: id(1), amountAgorot: 600 }],
  goals: [
    { id: id(60), title: 'Gift', targetAgorot: 100000, done: false, months: [{ month: '2026-11', amountAgorot: 20000 }] },
    { id: id(61), title: 'Trip', targetAgorot: 5000, done: true, months: [{ month: '2026-10', amountAgorot: 5000 }, { month: '2026-11', amountAgorot: -5000 }] },
  ],
});

/** What was stored before limits and goals. */
export const version2 = () => {
  const { limits, goals, ...rest } = sample();
  return { ...rest, version: 2 };
};

/** What the first released version stored. */
export const version1 = () => ({
  version: 1,
  budgetAgorot: 350000,
  categories: [{ id: id(1), title: 'Cat' }],
  monthlyPayments: [{ id: id(2), title: 'Rent', amountAgorot: 200000 }],
  expenses: [
    { id: id(5), amountAgorot: 900, category: 'food', date: '2026-10-05', note: '' },
    { id: id(3), amountAgorot: 1250, category: id(1), date: '2026-12-01', note: 'x' },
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
  add('unknown version', (d) => { d.version = 4; });
  add('version as text', (d) => { d.version = '3'; });
  for (const amount of [0, -1, 12.5, '1250', null, 100_000_001]) {
    add(`payment ${JSON.stringify(amount)}`, (d) => { d.monthlyPayments[0].amountAgorot = amount; });
    add(`expense ${JSON.stringify(amount)}`, (d) => { d.expenses[0].amountAgorot = amount; });
  }
  for (const amount of [-1, 12.5, '1250', null, 100_000_001]) {
    add(`income ${JSON.stringify(amount)}`, (d) => { d.incomes[0].amountAgorot = amount; });
    add(`closed income ${JSON.stringify(amount)}`, (d) => { d.closedMonths[0].incomes[0].amountAgorot = amount; });
  }
  for (const kind of ['salary', '', null, '__proto__']) {
    add(`income kind ${JSON.stringify(kind)}`, (d) => { d.incomes[0].kind = kind; });
  }
  add('13 incomes', (d) => { for (let n = 0; n < 11; n += 1) d.incomes.push({ ...d.incomes[0], id: id(20 + n) }); });
  add('budget amount in format 2', (d) => { d.budgetAgorot = 1; });
  for (const list of ['incomes', 'categories', 'monthlyPayments', 'expenses']) {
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
    if (title !== '') add(`income title ${JSON.stringify(title)}`, (d) => { d.incomes[0].title = title; });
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
  for (const month of ['2026-13', '2026-1', '2026-12-01', '', null, 202612, '2026-11', '2026-10']) {
    add(`open month ${JSON.stringify(month)}`, (d) => { d.month = month; });
  }
  add('no closedMonths', (d) => { delete d.closedMonths; });
  add('closedMonths not a list', (d) => { d.closedMonths = {}; });
  add('closed month null', (d) => { d.closedMonths[0] = null; });
  add('closed month repeated', (d) => { d.closedMonths[0].month = '2026-11'; });
  add('closed months out of order', (d) => { d.closedMonths.reverse(); });
  add('closed month is the open one', (d) => { d.closedMonths[1].month = '2026-12'; });
  add('closed month no incomes', (d) => { delete d.closedMonths[0].incomes; });
  add('closed month 13 incomes', (d) => { d.closedMonths[0].incomes = Array(13).fill(d.closedMonths[0].incomes[0]); });
  add('closed income unknown field', (d) => { d.closedMonths[0].incomes[0].id = id(8); });
  add('closed month unknown field', (d) => { d.closedMonths[0].extra = 1; });
  add('closed month no payments', (d) => { delete d.closedMonths[0].payments; });
  add('closed payment bad amount', (d) => { d.closedMonths[1].payments[0].amountAgorot = 1.5; });
  add('closed payment bad title', (d) => { d.closedMonths[1].payments[0].title = ''; });
  add('closed month 21 payments', (d) => { d.closedMonths[1].payments = Array(21).fill({ title: 'p', amountAgorot: 1 }); });
  add('closed payment unknown field', (d) => { d.closedMonths[1].payments[0].id = id(8); });
  add('expense in a month she does not have', (d) => { d.expenses[0].date = '2026-09-30'; });
  add('expense after the open month', (d) => { d.expenses[0].date = '2027-01-01'; });
  add('version 1 with new fields', (d) => { d.version = 1; });
  for (const [name, change] of Object.entries({
    'expense null': (d) => { d.expenses[0] = null; },
    'payment null': (d) => { d.monthlyPayments[0] = null; },
    'payments not a list': (d) => { d.monthlyPayments = {}; },
    'bad date': (d) => { d.expenses[0].date = '2026-02-30'; },
    'bad amount': (d) => { d.expenses[0].amountAgorot = 0; },
    'bad budget': (d) => { d.budgetAgorot = -1; },
    'unknown field': (d) => { d.extra = 1; },
  })) {
    add(`version 1: ${name}`, () => {
      const old = version1();
      change(old);
      return old;
    });
  }
  add('version 2 with new fields', (d) => { d.version = 2; });
  add('version 2 with an unknown field', () => ({ ...version2(), extra: 1 }));
  for (const amount of [0, -1, 1.5, null, '5', 100_000_001]) {
    add(`limit ${JSON.stringify(amount)}`, (d) => { d.limits[0].amountAgorot = amount; });
    add(`goal target ${JSON.stringify(amount)}`, (d) => { d.goals[0].targetAgorot = amount; });
  }
  for (const category of ['bills', 'toys', id(1), null, '__proto__']) {
    add(`limit for ${JSON.stringify(category)}`, (d) => { d.limits[0].category = category; });
  }
  for (const list of ['limits', 'goals']) {
    add(`no ${list}`, (d) => { delete d[list]; });
    add(`${list} not a list`, (d) => { d[list] = {}; });
    add(`${list} holds null`, (d) => { d[list].push(null); });
    add(`${list} unknown field`, (d) => { d[list][0].extra = 1; });
  }
  for (const amount of [0, 1.5, null, '5', -1, 100_000_001]) {
    add(`set aside ${JSON.stringify(amount)}`, (d) => { d.goals[0].months[0].amountAgorot = amount; });
  }
  for (const month of ['2026-09', '2027-01', '', null]) add(`set aside in ${JSON.stringify(month)}`, (d) => { d.goals[0].months[0].month = month; });
  add('goal month twice', (d) => { d.goals[0].months.push({ ...d.goals[0].months[0] }); });
  add('goal months out of order', (d) => { d.goals[1].months.reverse(); });
  add('goal done with money in it', (d) => { d.goals[0].done = true; });
  add('goal done not yes or no', (d) => { d.goals[0].done = 0; });
  add('goal repeated id', (d) => { d.goals[1].id = d.goals[0].id; });
  add('goal without a title', (d) => { d.goals[0].title = ''; });
  add('7 goals', (d) => { for (let n = 0; n < 6; n += 1) d.goals.push({ ...d.goals[0], id: id(80 + n), months: [] }); });
  add('long note', (d) => { d.expenses[0].note = 'a'.repeat(201); });
  add('note not text', (d) => { d.expenses[0].note = null; });
  return Object.entries(broken);
};
