# Babushka Budget

A simple family budget app for my grandmother.

## Features
- Each month, enter income: pension, National Insurance (Bituach Leumi), and any other income with its own title
- Monthly payments such as rent, and her own expense categories
- Add, edit or delete an expense: amount, category, optional note
- See all of this month's expenses beside the form
- See how much money is left this month: income minus payments and expenses, and about how much that is per day
- Record an expense for today or an earlier day of this month
- Add up a receipt in the amount field (25+40+12), or fill in an earlier expense with "Same again"
- A monthly limit for any category, with a gentle warning from 80%
- Money set aside for goals, kept apart from the money left to spend
- Search the expenses of all months
- Year overview, and an Excel file of a month or a year
- Month summary: spending by category, compared with the month before, and a page to print
- When a month ends, open the new one with one button; finished months are kept and can always be viewed
- Short explanations behind a "?" button where something may be unclear
- Backup file with everything in it, which can be loaded on another device; one is saved automatically with each new month
- Works without internet after the first visit

## Who uses it
One person, on one Windows computer, in Chrome. The currency is Israeli shekels (ILS).

## Languages
- Hebrew (right to left) and Russian (left to right)
- The language choice is remembered
- All UI text lives in one file
- Layout uses CSS logical properties, so it works in both directions

## Usability
- Large text and buttons, high contrast
- One main action per screen
- Plain words, no financial jargon
- Undo after delete
- The browser's Back and Forward buttons, also on the mouse, move between screens
- A soft click sound on every click, which can be turned off
- Three text sizes
- A choice of soft background colours, remembered on that computer

## Stack
- Plain HTML, CSS and JavaScript ES modules
- No framework, build step, dependencies or CDN
- The app lives in `site/`, and only that folder is published
- Hosted on GitHub Pages under `/babushka-budget/`, so all URLs are relative

## Data
- Stored in `localStorage`, with keys prefixed `babushka-budget:`
- Amounts are whole agorot, never floats
- Data stays in the browser it was entered in: every new visitor starts empty
- Each finished month keeps its own incomes and monthly payments

## Tests
- Tests are in `tests/*.test.js`; run them with `npm test`
- After changing anything in `site/`, run `npm run stamp`: it gives the offline copy a new version, so browsers fetch the change
- Logic modules must run without a browser
- A test checks that both languages have the same text keys

## Out of scope
Backend, accounts, bank connections, multiple currencies, sync, analytics
