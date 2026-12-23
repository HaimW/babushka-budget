# First version of Babushka Budget
Status: blocked, waiting for owner approval (no app code written)      Path: complex (new app, money, data format that is hard to change later)
Iteration: 0 of 3

## Request
Plan the first version from README.md. Plan only, no app code. First slice: set a monthly budget, add an expense, show the money left this month, switch language, export and import a backup.

## Outcome
An elderly woman sees how much of her monthly money is left, without doing sums. In Hebrew or Russian she sets a budget once, records each expense, sees what is left, and can save and restore a backup.

## Decisions & constraints
- Device: one Windows PC, in Chrome (owner confirmed; matches README). Mouse and physical keyboard. Not a phone.
- Stack, hosting, storage prefix and whole-agorot rule as in README.md.
- Browser-free logic modules, tested with `node --test`.

## Scope
In: set and change the monthly budget; add an expense (amount, category, optional note); money left this month; language switch; backup export and import; large text, high contrast.
Out of this slice: edit, delete and undo; expense list or history; reports; managing categories; choosing a date; offline use; reminders. README's permanent non-goals also apply.

## Acceptance criteria
Budget
- AC1. First run with no data asks for a budget and shows no "money left" figure (not 0).
- AC2. Saving a valid budget stores whole agorot, shows the money left, and survives a reload.
- AC3. Changing the budget keeps this month's expenses; money left = new budget minus their sum.
- AC4. The budget carries over to later months until changed. Unspent money is not added to the next month.

Add expense
- AC5. Amount and category are required; the note is optional.
- AC6. "12", "12.5", "12,50" and " 12.50 " are accepted and stored as 1200, 1250, 1250, 1250.
- AC7. Empty, 0, negative, letters, more than 2 decimals, two separators ("1,234.50") or above the maximum (assumed: 1,000,000 shekels) are rejected with a plain message in the current language. Nothing is saved and typed values stay. "1,000" is rejected, not read as 1. The budget field follows the same rules.
- AC8. After a save she sees a confirmation and the updated money left, and the form is cleared.
- AC9. A double click on Save, or holding Enter, records one expense, and the success message stays. Two deliberate identical expenses still work.

Money left
- AC10. Money left = budget minus this month's expenses, in integer agorot. 100.00 minus 0.10 and 0.20 shows 99.70.
- AC11. "This month" is the calendar month in the PC's local time. An expense at 23:59 on the last day does not count after 00:00. Older expenses stay stored.
- AC12. A tab left open or returned to across a month boundary shows the new month without a manual reload.
- AC13. Overspending is allowed and shown in words ("over budget by X"), not only by colour or a minus sign. Exactly 0 is not overspent.

Language
- AC14. One visible control switches Hebrew/Russian from any screen, each language named in itself. All visible text changes, including errors and categories.
- AC15. Hebrew is RTL and Russian is LTR; the choice survives a reload. Amounts and signs read correctly in both.
- AC16. A test fails if the two languages' text keys differ.
- AC17. At 1366x768 and at 200% Chrome zoom, both languages have no horizontal scroll or clipped text (vertical scroll is fine), and everything works by keyboard with visible focus.

Backup
- AC18. Export downloads a dated file with the budget, all expenses and a format version. Export, clear storage, import restores identical figures.
- AC19. A file that is not JSON, is from another app, has an unknown version or contains any invalid record is rejected whole with a plain message. Existing data is unchanged.
- AC20. A valid import over existing data first warns that it replaces everything. Cancel changes nothing.
- AC21. The same file can be chosen again after a cancel or an error.

Storage failure
- AC22. If saving fails, no success is shown, typed values stay, and a plain message appears. A failed import leaves the old data intact.
- AC23. If stored data is unreadable, the app says so and does not overwrite it unless she deliberately imports a backup.

Added after design review
- AC24. Import is reachable on first run, before a budget is set (new PC or cleared Chrome data).
- AC25. With two tabs open, a save in one never overwrites what the other saved earlier.

## Questions for the owner
Approving the plan without comments accepts the recommendations.
1. Add "delete last expense, with undo" to this slice? Without it, 500 typed instead of 50 stays wrong all month. All three specialists recommend yes. It needs no data format change. Not in the criteria above until approved.
2. Add a confirmed "start over" for unreadable data? Without it, damaged data and no backup leaves her stuck. Recommended: yes. This would relax AC23.
3. Language on first start? Recommended: Russian if Chrome is in Russian, otherwise Hebrew.
4. Categories: groceries, health and pharmacy, household bills, transport, gifts and family, other. Right for her? Hard to remove one later.
5. Who checks the Hebrew and Russian text? The draft below needs a native reader, especially the Hebrew feminine forms.
6. Who makes backups, and where is a copy kept outside this PC? The app will not remind her in this slice.

## Screens (ux-ui-designer)
Three views. Adding an expense is on Home, so the daily task needs no navigation.
- Budget: question, amount, Save. Opens on first run, or from "change monthly amount" on Home (then prefilled, with Back). First run also offers restore from a file.
- Home: money left (largest text), message area, amount, category, optional note, Save expense. Below, two secondary buttons: change monthly amount, backup.
- Backup: Back, save a copy (main action), restore from a file (secondary).

```
[ עברית | Русский ]
Left this month (December)
       1250.50 ₪
(message area)
How much?  [________] ₪
What for?  ( ) Groceries ( ) Health ( ) Bills
           ( ) Transport ( ) Gifts  ( ) Other
Note (optional) [______________]
[        SAVE EXPENSE          ]
[Change monthly amount] [Backup]
```

States
- Errors appear under the field; typed values stay; focus goes to the first wrong field.
- Success: "Saved: amount, category", form cleared, focus back on amount. Messages never disappear on a timer.
- Overspent: words plus icon and border.
- Import confirmation: in-page dialog with the backup's date; Cancel is focused, Esc cancels. Not Chrome's own confirm box.
- Unreadable data: replaces the normal screen with a message and restore from a file.

Accessibility
- Text 20px or more, buttons 24px, money left 64px, sized in rem. Contrast 7:1 for text, 3:1 for borders and focus.
- Targets at least 56px high, Save 72px and full width. One centred column, 640px maximum.
- 4px focus outline, real labels, categories as one radio group with no default, Enter submits.

Right-to-left
- `lang` and `dir` on `<html>`. Layout mirrors; digits, the shekel sign within an amount and filenames do not.
- Every amount sits in `<bdi dir="ltr">`. Amount fields are `type="text"`, `dir="ltr"`. Notes use `dir="auto"`.
- Switching language keeps what she has typed.

Draft text (Hebrew / Russian), all to be checked by a native reader
- Left: נשאר החודש / Осталось в этом месяце
- Overspent: הוצאת {x} יותר מהתקציב / Потрачено на {x} больше бюджета
- Budget question: כמה כסף יש לך לחודש? / Сколько денег у вас на месяц?
- Amount: כמה עלה? / Сколько стоило?
- Category: על מה? / На что?
- Note: הערה (לא חובה) / Заметка (не обязательно)
- Save budget: שמירה / Сохранить
- Save expense: שמירת ההוצאה / Записать расход
- Saved: נשמר: {x}, {cat} / Записано: {x}, {cat}
- Categories: אוכל וקניות, בריאות ותרופות, חשבונות הבית, נסיעות, מתנות ומשפחה, אחר / Продукты, Здоровье и аптека, Коммунальные услуги, Транспорт, Подарки и семья, Другое
- Change amount: שינוי הסכום לחודש / Изменить сумму на месяц
- Backup: עותק לשמירה / Копия данных
- Export: שמירת עותק בקובץ / Сохранить копию в файл
- Import: החזרה מקובץ / Восстановить из файла
- Back, cancel, replace: חזרה, ביטול, החלפה / Назад, Отмена, Заменить
- Bad amount: כתבי סכום, למשל 12 או 12.50. אלף כותבים 1000. / Напишите сумму, например 12 или 12,50. Тысячу пишите так: 1000.
- Too big: הסכום גדול מדי / Слишком большая сумма
- No category: בחרי על מה / Выберите, на что
- Save failed: לא נשמר. מה שכתבת נשאר כאן. נסי שוב. / Не сохранено. Всё написанное осталось здесь. Попробуйте ещё раз.
- Unreadable: אי אפשר לקרוא את הנתונים. שום דבר לא נמחק. / Не удаётся прочитать данные. Ничего не удалено.
- Bad file: הקובץ לא מתאים. שום דבר לא השתנה. / Этот файл не подходит. Ничего не изменилось.
- Confirm import: כל מה שרשום עכשיו יוחלף בנתונים מהקובץ מיום {date}. / Всё записанное заменится данными из файла от {date}.
- Restored: הנתונים הוחזרו / Данные восстановлены
- After export: הקובץ {name} נשלח לתיקיית ההורדות (Downloads). כדי לראות אותו לוחצים יחד Ctrl ו־J. / Файл {name} отправлен в папку «Загрузки» (Downloads). Чтобы увидеть его, нажмите вместе Ctrl и J.
- Beside import: בחלון שייפתח בחרי ״הורדות״ (Downloads), ואז את הקובץ עם התאריך החדש ביותר. / В открывшемся окне выберите «Загрузки» (Downloads), затем файл с самой поздней датой.

## Files (frontend-engineer)
`site/`
- `index.html`: the three views and the import dialog
- `style.css`: logical properties only
- `main.js`: the only file that touches the page: events, display, focus, download and file reading
- `text.js`: all Hebrew and Russian text
- `money.js`: parse and format amounts
- `budget.js`: data shape, validator, add expense, set budget, money left
- `store.js`: load and save
- `backup.js`: build and check backup files

`tests/`: `money`, `budget`, `store`, `backup` and `text`, each `.test.js`. Everything except `main.js` runs without a browser; storage, clock and id generator are passed in.

## Data format
Key `babushka-budget:data`:
```json
{"version":1,"budgetAgorot":350000,"expenses":[
  {"id":"<uuid>","amountAgorot":1250,"category":"food","date":"2026-12-31","note":""}]}
```
Key `babushka-budget:lang`: `"he"` or `"ru"`.
- One data key, so a save fully succeeds or leaves the old data. Every save re-reads storage first; a `storage` event refreshes other tabs without clearing their forms.
- `date` is the local calendar date as text, never `toISOString()`, so clock or timezone changes cannot move an expense to another month.
- `category` is a fixed key, not translated text. Array order is entry order. Notes: up to 200 characters.
- Loading returns empty, ok or unreadable. Normal saves are refused when unreadable.

Backup file
- Name: `babushka-budget-backup-YYYY-MM-DD-HHMM.json`. Already ignored by git.
- Content: the stored object plus `"app":"babushka-budget"` and `"exportedOn":"YYYY-MM-DD"`.
- Storage and import share one validator. The first failure rejects the whole file: over 20 MB, wrong app or version, amounts not whole agorot from 1 to 100,000,000, repeated id, unknown category, impossible date, note too long, missing or unknown fields.
- A new field or category raises the version; older versions stay importable.

Money
- Accept `^\d+(?:[.,]\d{1,2})?$` after trimming; compute in integers. "12." and ".5" are rejected.
- Show `1250.50 ₪` in both languages with no thousands separator (coordinator's choice; the engineer proposed a space). Anything she sees can then be typed back in.

Behaviour
- Month change: recheck on focus, on tab return and every 30 seconds.
- Double submit: ignore repeated Enter and further clicks for about 600 ms after a save.
- User text is shown with `textContent`, never `innerHTML`. Never call `localStorage.clear()`: other sites on the same github.io address share the storage.

## Build steps
On a branch, because every green push to `main` publishes the site.
1. `money.js` with tests (AC6, 7, 10)
2. `budget.js` with tests (AC1-5, 10, 11, 13), including several timezones
3. `store.js` with tests (AC2, 22, 23, 25)
4. `backup.js` with tests (AC18, 19)
5. `text.js` with the matching-keys test (AC16)
6. Page shell, language switch, budget view, money left
7. Add expense
8. Export and import
9. Failure messages, month change, keyboard and zoom pass
10. `code-reviewer` on the diff, native reader on the text, then merge and deploy

Steps 1-5 are checked with `npm test`. Steps 6-9 also need a manual check in Chrome: AC8, 9, 12, 14, 15, 17, 20, 21, 24, and the visible side of the others. Final check on her PC: set a budget, add two expenses, mistype an amount, save and restore a copy without help.

## Findings by role
- product-manager: scope and AC1-AC23. Was briefed with "phone"; the coordinator corrected its criteria to a Windows PC.
- ux-ui-designer: three views, sizes, text. Raised AC24 and AC25.
- frontend-engineer: files, data format, build order. No changes needed to `package.json` or `ci.yml`.

## Open risks
- Clearing Chrome's data erases everything except backups. Changing the site address leaves the data behind.
- The app cannot tell whether a download finished, so it says "sent to Downloads", not "saved".
- Only the current budget is stored, so later reports could not show past months' budgets.
- A wrong PC clock puts expenses in the wrong month.
- Deploy fails until `site/` exists and Pages is set to "GitHub Actions" in the repository settings.
- HANDOFF.md is out of date: it lists the device as open and says there is no GitHub remote, but `origin` is set.

## Verification log
- Planning only. The frontend-engineer ran the test script with a sample test in a scratch copy: passed on Node 24. CI uses Node 22, not tried.
- Confirmed by the coordinator: `origin` remote is set, deploy runs only on `main`, the backup filename is ignored by git.
