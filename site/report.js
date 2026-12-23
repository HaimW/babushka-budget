// What goes into the Excel file of a month or a year. `t` gives a text, `nameOf` the name of a category.
import { allMonths, monthFigures, yearFigures } from './budget.js';

const sum = (items) => items.reduce((total, { amountAgorot }) => total + amountAgorot, 0);
const agorot = (value) => ({ agorot: value });

function categorySheet(expenses, { t, nameOf }) {
  const totals = new Map();
  for (const e of expenses) totals.set(e.category, (totals.get(e.category) ?? 0) + e.amountAgorot);
  const rows = [...totals].sort((a, b) => b[1] - a[1]).map(([category, total]) => [nameOf(category), agorot(total)]);
  return { name: t('whereMoney'), widths: [32, 16], rows: [[t('col.category'), t('col.amount')], ...rows] };
}

function expenseSheet(expenses, { t, nameOf }) {
  const rows = [...expenses].sort((a, b) => a.date.localeCompare(b.date))
    .map((e) => [{ date: e.date }, nameOf(e.category), e.note, agorot(e.amountAgorot)]);
  return {
    name: t('expenses'), widths: [14, 28, 40, 16],
    rows: [[t('col.date'), t('col.category'), t('col.note'), t('col.amount')], ...rows],
  };
}

const monthName = (month, t) => `${t(`month.${Number(month.slice(5))}`)} ${month.slice(0, 4)}`;

export function monthSheets(data, month, words) {
  const { t } = words;
  const { incomes, income, payments, expenses, spent, saved, left } = monthFigures(data, month);
  const rows = [
    ...incomes.filter((i) => i.amountAgorot).map((i) => [i.title || t(`income.${i.kind}`), agorot(i.amountAgorot)]),
    [t('monthIncome'), agorot(income)],
    ...payments.map((p) => [p.title, agorot(p.amountAgorot)]),
    [t('monthPayments'), agorot(sum(payments))],
    [t('monthSpent'), agorot(spent)],
    [t('col.saved'), agorot(saved)],
    [t('col.left'), agorot(left)],
  ];
  const summary = { name: monthName(month, t), widths: [36, 16], rows: [[monthName(month, t), t('col.amount')], ...rows] };
  return [summary, categorySheet(expenses, words), expenseSheet(expenses, words)];
}

export function yearSheets(data, year, words) {
  const { t } = words;
  const { months, totals } = yearFigures(data, year);
  const line = (name, m) => [name, ...['income', 'out', 'saved', 'left'].map((key) => agorot(m[key]))];
  const known = new Set(allMonths(data).filter((m) => m.startsWith(`${year}-`)));
  const expenses = data.expenses.filter((e) => known.has(e.date.slice(0, 7)));
  const summary = {
    name: year, widths: [20, 16, 16, 16, 16],
    rows: [
      [t('col.month'), t('col.income'), t('col.out'), t('col.saved'), t('col.left')],
      ...months.map((m) => line(monthName(m.month, t), m)),
      line(t('yearTotal'), totals),
    ],
  };
  return [summary, categorySheet(expenses, words), expenseSheet(expenses, words)];
}
