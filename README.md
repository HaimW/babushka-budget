# Babushka Budget

A simple family budget app for my grandmother.

## Features
- Each month, enter income: pension, National Insurance (Bituach Leumi), and any other income with its own title
- Monthly payments such as rent, and her own expense categories
- Add, edit or delete an expense: amount, category, optional note
- See all of this month's expenses beside the form
- See how much money is left this month: income minus payments and expenses
- When a month ends, open the new one with one button; finished months are kept and can always be viewed
- Short explanations behind a "?" button where something may be unclear
- Export and import a backup file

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
- A soft click sound on every click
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
- Logic modules must run without a browser
- A test checks that both languages have the same text keys

## Out of scope
Backend, accounts, bank connections, multiple currencies, sync, analytics
