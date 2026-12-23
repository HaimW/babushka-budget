# Babushka Budget

A simple family budget app for my grandmother, in Hebrew and Russian.

**Open it:** https://haimw.github.io/babushka-budget/

## Features

Money in and out
- Each month, enter income: pension, National Insurance (Bituach Leumi), and any other income with its own title
- Monthly payments such as rent, subtracted automatically every month
- How much money is left this month: income minus payments, expenses and money set aside, and about how much that is per day

Expenses
- Add an expense: amount, category, day (today or earlier this month) and an optional note
- 14 categories, each with a picture: groceries, health, electricity, water, property tax (arnona), internet, TV, mobile, gardening, veterinarian, dog food, transport, gifts and family, other. She can add up to 12 of her own
- Commas appear by themselves while typing (8,000), and a receipt can be added up in the amount field (25+40+12)
- This month's expenses are listed beside the form; each can be changed or deleted, with undo
- "Same again" fills the form with an earlier expense

Planning
- A monthly limit for any category, with a gentle warning from 80%. It never blocks an expense
- Money set aside for up to 6 goals, kept apart from the money left to spend

Looking back
- When a month ends, one button opens the new one; finished months are kept and never change
- Month summary: spending by category, compared with the month before
- Year overview with totals
- Search the expenses of all months, in either language
- Print a month or a year, or save it as an Excel file

Keeping the data safe
- A backup file holds everything and can be loaded on another device
- One is saved to Downloads automatically with each new month
- Works without internet after the first visit

## Who uses it
One person, on one Windows computer, in Chrome. The currency is Israeli shekels (ILS).

## Languages
- Hebrew (right to left) and Russian (left to right)
- The language choice is remembered
- All UI text lives in one file, `site/text.js`
- Layout uses CSS logical properties, so it works in both directions

## Usability
- Large text and buttons in three sizes, high contrast
- Plain words, no financial jargon
- Short explanations behind a "?" button where something may be unclear
- The browser's Back and Forward buttons, also on the mouse, move between screens
- A soft click sound, which can be turned off
- A choice of six soft background colours
- Text size, sound and background are remembered on that computer

## Stack
- Plain HTML, CSS and JavaScript ES modules
- No framework, build step, dependencies or CDN
- The app lives in `site/`, and only that folder is published
- Hosted on GitHub Pages under `/babushka-budget/`, so all URLs are relative

| File in `site/` | What it does |
|---|---|
| `index.html`, `style.css` | The screens and how they look |
| `main.js` | The only file that touches the page |
| `text.js` | All Hebrew and Russian text |
| `budget.js` | The shape of the data and every rule about it |
| `money.js` | Reads and formats amounts |
| `store.js`, `backup.js` | Browser storage and backup files |
| `report.js`, `xlsx.js` | What goes into an Excel file, and writing it |
| `sound.js` | The click sound |
| `offline.js`, `sw.js` | Opening without internet |

## Data
- Stored in `localStorage`, with keys prefixed `babushka-budget:`
- Amounts are whole agorot, never floats
- Data stays in the browser it was entered in: every new visitor starts empty, and devices do not sync
- Clearing Chrome's site data deletes everything except the backup files
- Each finished month keeps its own incomes and monthly payments
- Older data and backup files are upgraded when read. A version of the app older than the data cannot read it

## Development
Needs Node.js 22 or newer, only for the tests and tools.

```sh
npm test                               # run the tests
npm run stamp                          # after any change in site/
python3 -m http.server -d site 8000    # then open http://localhost:8000
```

- Tests are in `tests/*.test.js`. Logic modules must run without a browser
- `npm run stamp` gives the offline copy a new version, so browsers fetch the change. A test fails if it was forgotten
- The offline copy is turned off on `localhost`, so changes show after a reload
- Every push to `main` that passes the tests is published by `.github/workflows/ci.yml`

More detail: [progress checklist](docs/plans/first-version-plan.md) and [requirements](.agentsmith/tasks/first-version.md).

## Out of scope
Backend, accounts, bank connections, multiple currencies, sync, analytics
