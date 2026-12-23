# Babushka Budget

A simple family budget app for my grandmother.

## Features
- Set a monthly budget
- Add, edit or delete an expense: amount, category, optional note
- See how much money is left this month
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

## Stack
- Plain HTML, CSS and JavaScript ES modules
- No framework, build step, dependencies or CDN
- The app lives in `site/`, and only that folder is published
- Hosted on GitHub Pages under `/babushka-budget/`, so all URLs are relative

## Data
- Stored in `localStorage`, with keys prefixed `babushka-budget:`
- Amounts are whole agorot, never floats

## Tests
- Tests are in `tests/*.test.js`; run them with `npm test`
- Logic modules must run without a browser
- A test checks that both languages have the same text keys

## Out of scope
Backend, accounts, bank connections, multiple currencies, sync, analytics
