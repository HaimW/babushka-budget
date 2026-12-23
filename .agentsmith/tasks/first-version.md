# Babushka Budget: requirements and record
Status: done, published from `main`      Path: complex (new app, money, data format that is hard to change later)
Iteration: 1 of 3

The acceptance criteria below are current; where a later one replaces an earlier one, it says so. The sections marked "first version" are kept as a record of the original plan.

## Request (first version)
Plan the first version from README.md. Plan only, no app code. First slice: set a monthly budget, add an expense, show the money left this month, switch language, export and import a backup.
Added by the owner after the first draft: her own categories with a title, and titled monthly payments such as rent.

## Outcome (first version)
An elderly woman sees how much of her monthly money is left, without doing sums. In Hebrew or Russian she sets a budget once, records each expense, sees what is left, and can save and restore a backup.

## Decisions & constraints
- Device: one Windows PC, in Chrome (owner confirmed; matches README). Mouse and physical keyboard. Not a phone.
- Stack, hosting, storage prefix and whole-agorot rule as in README.md.
- Browser-free logic modules, tested with `node --test`.

## Scope (first version)
In: set and change the monthly budget; titled monthly payments; her own categories; add an expense (amount, category, optional note); money left this month; language switch; backup export and import; large text, high contrast.
Also in (approved): delete last expense with undo; start over when data is unreadable.
Out of this slice: editing, or deleting any expense other than the last; expense list or history; reports; changing the six built-in categories; titled income; choosing a date; offline use; reminders. Most of these were added later, see AC40-AC67. README's permanent non-goals also apply.

## Acceptance criteria
Budget
- AC1. First run with no data asks for a budget and shows no "money left" figure (not 0).
- AC2. Saving a valid budget stores whole agorot, shows the money left, and survives a reload.
- AC3. Changing the budget keeps this month's expenses; money left = new budget minus monthly payments and this month's expenses.
- AC4. The budget carries over to later months until changed. Unspent money is not added to the next month.

Add expense
- AC5. Amount and category are required; the note is optional.
- AC6. "12", "12.5", "12,50" and " 12.50 " are accepted and stored as 1200, 1250, 1250, 1250.
- AC7. Empty, 0, negative, letters, more than 2 decimals, two separators ("1,234.50") or above the maximum (assumed: 1,000,000 shekels) are rejected with a plain message in the current language. Nothing is saved and typed values stay. "1,000" is rejected, not read as 1. The budget field follows the same rules.
- AC8. After a save she sees a confirmation and the updated money left, and the form is cleared.
- AC9. A double click on Save, or holding Enter, records one expense, and the success message stays. Two deliberate identical expenses still work.

Money left
- AC10. Money left = budget minus all monthly payments minus this month's expenses, in integer agorot. 100.00 minus 0.10 and 0.20 shows 99.70.
- AC11. "This month" is the calendar month in the PC's local time. An expense at 23:59 on the last day does not count after 00:00. Older expenses stay stored.
- AC12. A tab left open or returned to across a month boundary shows the new month without a manual reload.
- AC13. Overspending is allowed and shown in words ("over budget by X"), not only by colour or a minus sign. Exactly 0 is not overspent.

Language
- AC14. One visible control switches Hebrew/Russian from any screen, each language named in itself. All visible text changes, including errors and built-in categories. Titles and notes she typed stay as typed.
- AC15. Hebrew is RTL and Russian is LTR; the choice survives a reload. Amounts and signs read correctly in both.
- AC16. A test fails if the two languages' text keys differ.
- AC17. At 1366x768 and at 200% Chrome zoom, both languages have no horizontal scroll or clipped text (vertical scroll is fine), and everything works by keyboard with visible focus.

Backup
- AC18. Export downloads a dated file with the budget, monthly payments, her own categories, all expenses and a format version. Export, clear storage, import restores identical figures.
- AC19. A file that is not JSON, is from another app, has an unknown version or contains any invalid record is rejected whole with a plain message. Existing data is unchanged.
- AC20. A valid import over existing data first warns that it replaces everything. Cancel changes nothing.
- AC21. The same file can be chosen again after a cancel or an error.

Storage failure
- AC22. If saving fails, no success is shown, typed values stay, and a plain message appears. A failed import leaves the old data intact.
- AC23. If stored data is unreadable, the app says so and does not overwrite it unless she deliberately imports a backup.

Added after design review
- AC24. Import is reachable on first run, before a budget is set (new PC or cleared Chrome data).
- AC25. With two tabs open, a save in one never overwrites what the other saved earlier.

Her own categories
- AC26. From Home she can add a category by typing a title. It is selected at once, stays in the list, and survives a reload. What she already typed in the expense form stays.
- AC27. A title is 1-30 characters after trimming. Empty, too long, or the same as an existing category (ignoring upper/lower case, in either language) is rejected with a plain message. At most 12 of her own.
- AC28. She can rename her own category, and earlier expenses follow the new title. She can remove it only if no expense uses it; otherwise the app says why.

Monthly payments
- AC29. She can add, change and remove a monthly payment with a title and an amount. Titles follow the length rule and amounts follow AC6 and AC7. At most 20.
- AC30. Each payment is taken off in full from the first day of every month until changed or removed. A change applies to the current month at once. Removing asks for confirmation.
- AC31. When payments exist, Home shows their total under the money left, so the figure is explained. If payments alone exceed the budget, AC13's wording applies.

Approved with the plan
- AC32. While this month has an expense, Home offers "delete last expense", showing its amount and category. Deleting updates the money left at once and shows an Undo button, which restores the identical expense in the same place. Undo stays until the next save, delete, import or reload.
- AC33. On the unreadable-data screen she can choose "start over". It asks for confirmation, with Cancel focused, before replacing the data with nothing. Cancel changes nothing. This and a confirmed import are the only ways unreadable data is overwritten.

Second round, requested by the owner after the first release
- AC34. When the calendar month changes, a "new month" screen replaces Home. It shows last month's result and asks for the new amount, prefilled with the old one. One press opens the month. Nothing is written before that. This replaces the automatic change in AC4, AC11 and AC12.
- AC35. "All months" lists every month with its result. Each opens read-only with its own budget, monthly payments, expenses, dates and notes. Later changes to the budget or payments never alter a finished month.
- AC36. Until she opens the new month, no change to the old one is accepted, but she can look back and save or restore a copy. If the PC clock is set back, expenses stay in the open month.
- AC37. Data and backup files from the first version (format 1) open without loss.
- AC38. "?" buttons explain money left, budget, monthly payments, own categories, notes, backup, new month and all months. They open by click, one at a time, and close when she leaves the screen.
- AC39. A new visitor, or another browser, starts with no data.
- AC40. Incomes replace the single monthly amount (owner's request). Money left = all incomes minus monthly payments minus this month's expenses. The form has rows for pension and National Insurance, and she can add others, up to 12. Every title can be changed. An empty amount means nothing came in; at least one amount is needed. "Budget" in AC1-AC3 now means this form.
- AC41. Each new month asks about income again. Pension and National Insurance are always there, cannot be removed, and offer last month's amounts; other incomes keep their title with an empty amount, so a one-time gift is not counted twice.
- AC42. "Household bills" is replaced by electricity, water, property tax (arnona), internet, television, mobile phone and gardening. Expenses already recorded as household bills stay readable.
- AC43. She can choose one of six soft backgrounds at the bottom of every screen. The choice is remembered in that browser and is not part of the backup. Text contrast stays at least 7:1 on all of them.
- AC44. Home lists all of this month's expenses, newest first, with date, category, amount and note. The list is beside the form when the window is at least 960 px wide, otherwise directly below it. It updates with every save, delete and undo.
- AC45. Every click anywhere on the page makes one soft, short click sound. If sound is not available, everything else still works.
- AC46. A small credit, "Built By Haim Yafim", is at the bottom of every screen and links to the owner's GitHub page in a new tab, as on spearbook.
- AC47. Amounts show commas between thousands (8,000.00 ₪), and appear by themselves while she types in an amount field. There, a typed comma is a decimal mark (12,50 becomes 12.50) unless three digits follow it (8,000). This replaces the no-separator rule and part of AC7: "8,000" and "1,234.50" are accepted; "12,50" is still 12.50; "1,00,0", "0,500" and "1.000" are rejected.
- AC48. Browser Back and Forward (toolbar, mouse side buttons, Alt+arrows) move between the screens. With a dialog open, Back only closes it, like Cancel. Back never saves or deletes anything. A reload stays on the same screen. The on-page Back buttons keep the same history.
- AC49. Every expense of the open month has a Change button: amount, category, day and note can be changed, or the expense deleted with undo. Replaces "delete last expense" (AC32). Finished months stay as they were. A change made in another tab is never overwritten.
- AC50. An expense is for today unless she chooses an earlier day of the open month.
- AC51. The month screen shows spending by category with bars, and beside the month before. For the open month it says "so far". Monthly payments are not part of the comparison.
- AC52. Under the money left: about how much a day until the month ends, today included, rounded down to whole shekels. Hidden on the last day, and when nothing is left.
- AC53. A month can be printed, without buttons.
- AC54. Three text sizes, and the click sound on or off. Both are remembered in that browser.
- AC55. Starting a new month saves a backup file to Downloads by itself, without asking.
- AC56. Every backup file holds everything: all months, incomes, payments, categories and expenses. It can be loaded on another device.
- AC57. After the first visit the app opens without internet. A new version replaces the old one as a whole.
- AC58. Data format 3 adds `limits` and `goals`. Formats 1 and 2, stored or in a backup file, are upgraded when read, and rewritten only by her next change.
- AC59. A category can have a monthly limit. Home shows what is left of each. From 80% it says so after saving, above the limit it says by how much. Saving an expense is never refused. The limit stays for the next months.
- AC60. Up to 6 savings goals. Putting money in lowers this month's money left, taking it out raises it. Not more than is left this month, or than is in the goal. Removing a goal returns its money to this month. Finished months never change.
- AC61. Search finds expenses of all months by the note and the category name, in either language, with their number and total. It shows the newest 100.
- AC62. Year overview: income, what went out (payments and expenses), set aside and left for each month, with totals. One year at a time, printable.
- AC63. "Same again" fills the form from an earlier expense. Nothing is saved until she presses Save.
- AC64. Amount fields add up sums such as 25+40+12 and show the result while she types.
- AC65. A month or a year can be saved as an Excel file with sums, categories and expenses, in the language on screen.
- AC66. Every category has a picture beside its name. It is not read aloud.

- AC67. Veterinarian and dog food are built-in categories, 14 in all. Category names are never split inside a word at any text size; a very long title of her own may be.

## Questions for the owner (first version)
Approved with all recommendations accepted. 5 and 6 (who checks the text, who makes backups) are still unanswered; they do not block the build.
1. Add "delete last expense, with undo" to this slice? Without it, 500 typed instead of 50 stays wrong all month. All three specialists recommend yes. It needs no data format change. Approved: see AC32.
2. Add a confirmed "start over" for unreadable data? Without it, damaged data and no backup leaves her stuck. Recommended: yes. Approved: see AC33.
3. Language on first start? Recommended: Russian if Chrome is in Russian, otherwise Hebrew.
4. Categories: groceries, health and pharmacy, household bills, transport, gifts and family, other. Right for her? Hard to remove one later. She can now add her own.
5. Who checks the Hebrew and Russian text? The draft below needs a native reader, especially the Hebrew feminine forms.
6. Who makes backups, and where is a copy kept outside this PC? The app will not remind her in this slice.
7. Monthly payments are money going out only (rent, phone). Income such as a pension is not listed separately: the monthly budget is already the total she has. Recommended: keep it so. Adding income too would mean two ways to enter the same money.

## Screens (ux-ui-designer, first version)
The texts now in use are in `site/text.js`.

Four views. Adding an expense is on Home, so the daily task needs no navigation.
- Budget: question, amount, Save. Opens on first run, or from "change monthly amount" on Home (then prefilled, with Back, and a secondary button to Monthly payments). First run also offers restore from a file.
- Home: money left (largest text), message area, amount, category, optional note, Save expense. Below, two secondary buttons: change monthly amount, backup.
- Monthly payments: list of titles and amounts with Change and Remove, the total, and "Add a payment" (main action). Reached from Budget, so Home gets no extra button. A hint says not to enter these again as expenses.
- Own category: "Add your own" is the last item in the category group on Home. It opens an in-page dialog with one title field and Save; below it, her own categories with Rename and Remove.
- Backup: Back, save a copy (main action), restore from a file (secondary).

```
[ עברית | Русский ]
Left this month (December)
       1250.50 ₪
Monthly payments taken off: 2000.00 ₪
(message area)
How much?  [________] ₪
What for?  ( ) Groceries ( ) Health ( ) Bills
           ( ) Transport ( ) Gifts  ( ) Other
           [+ Add your own]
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
- Add your own: הוספת נושא משלך / Добавить своё
- Title: שם / Название
- Title taken: השם הזה כבר קיים / Такое название уже есть
- Category in use: אי אפשר להסיר, יש הוצאות בנושא הזה / Нельзя убрать: есть расходы с этим названием
- Monthly payments: תשלומים קבועים בכל חודש / Постоянные платежи каждый месяц
- Taken off: תשלומים קבועים שכבר ירדו: {x} / Постоянные платежи уже вычтены: {x}
- Add payment: הוספת תשלום / Добавить платёж
- Payment hint: את התשלומים האלה לא צריך לרשום שוב כהוצאה. / Эти платежи не нужно записывать ещё раз как расход.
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
- `index.html`: the views and the dialogs
- `style.css`: logical properties only
- `main.js`: the only file that touches the page: events, display, focus, download and file reading
- `text.js`: all Hebrew and Russian text
- `money.js`: parse and format amounts
- `budget.js`: data shape, validator, upgrade of older data, and every rule and figure
- `store.js`: load and save
- `backup.js`: build and check backup files
- `report.js`, `xlsx.js`: contents of the Excel files, and writing them
- `sound.js`: the click sound
- `offline.js`, `sw.js`: opening without internet. `npm run stamp` (`tools/stamp.mjs`) writes the version into `sw.js`

`tests/`: `money`, `budget`, `store`, `backup`, `report`, `text`, `style` and `sw`, each `.test.js`. The logic modules run without a browser; storage, clock and id generator are passed in.

## Data format
Now in use: format 3, described after formats 1 and 2.

Format 1, key `babushka-budget:data`:
```json
{"version":1,"budgetAgorot":350000,
 "categories":[{"id":"<uuid>","title":"Cat"}],
 "monthlyPayments":[{"id":"<uuid>","title":"Rent","amountAgorot":200000}],
 "expenses":[
  {"id":"<uuid>","amountAgorot":1250,"category":"food","date":"2026-12-31","note":""}]}
```
Key `babushka-budget:lang`: `"he"` or `"ru"`. Later also `background`, `size` and `sound`, none of them in backups.
- One data key, so a save fully succeeds or leaves the old data. Every save re-reads storage first; a `storage` event refreshes other tabs without clearing their forms.
- `date` is the local calendar date as text, never `toISOString()`, so clock or timezone changes cannot move an expense to another month.
- `category` is a built-in key or the id of one of her own categories, never a title, so renaming is safe. `categories` holds only her own. Both lists may be empty but are always present.
- Monthly payments are not copied into `expenses`; they are subtracted when the money left is calculated. Array order is entry order. Notes: up to 200 characters.
- Loading returns empty, ok or unreadable. Normal saves are refused when unreadable.

Backup file
- Name: `babushka-budget-backup-YYYY-MM-DD-HHMM.json`. Already ignored by git.
- Content: the stored object plus `"app":"babushka-budget"` and `"exportedOn":"YYYY-MM-DD"`.
- Storage and import share one validator. The first failure rejects the whole file: over 20 MB, wrong app or version, amounts not whole agorot from 1 to 100,000,000, repeated id, bad or repeated title, a category that is neither built in nor in the file, impossible date, note too long, missing or unknown fields.
- A new field raises the version; older versions stay importable. A new built-in category does not: an older app then rejects a file that uses it.

Format 2 (second round) replaces `budgetAgorot` with `"incomes":[{"id","kind","title","amountAgorot"}]` (kind is `pension`, `insurance` or `other`; an empty title shows the kind's name) and adds `"month":"2026-12"` (the open month) and `"closedMonths":[{"month","incomes":[{"kind","title","amountAgorot"}],"payments":[{"title","amountAgorot"}]}]`, oldest first. Every expense must belong to the open month or a closed one. Format 1 is converted when read and rewritten at her next change; its amount becomes one income called "other income", and its past months get the amount and payments it had, because that is what format 1 showed.

Format 3 adds `"limits":[{"category","amountAgorot"}]`, at most one for each category, and `"goals":[{"id","title","targetAgorot","done","months":[{"month","amountAgorot"}]}]`. A goal's `months` hold what went in, or came out as a negative amount, oldest first; their sum never falls below 0. A removed goal that was used stays with `"done":true` and a sum of 0, so finished months keep their figures. Format 2 becomes format 3 with both lists empty.

Money
- Accepted amounts: AC6, AC47 and AC64. Compute in integers. "12." and ".5" are rejected.
- Show `1,250.50 ₪` in both languages. Anything she sees can be typed back in.

Behaviour
- Month change: recheck on focus, on tab return and every 30 seconds.
- Double submit: ignore repeated Enter and further clicks for about 600 ms after a save.
- User text is shown with `textContent`, never `innerHTML`. Never call `localStorage.clear()`: other sites on the same github.io address share the storage.

## Build steps (first version)
On a branch, because every green push to `main` publishes the site.
1. `money.js` with tests (AC6, 7, 10)
2. `budget.js` with tests (AC1-5, 10, 11, 13, 26-31), including several timezones
3. `store.js` with tests (AC2, 22, 23, 25)
4. `backup.js` with tests (AC18, 19)
5. `text.js` with the matching-keys test (AC16)
6. Page shell, language switch, budget view, money left
7. Add expense, then own categories, then monthly payments
8. Export and import
9. Failure messages, month change, keyboard and zoom pass
10. `code-reviewer` on the diff, native reader on the text, then merge and deploy

Steps 1-5 are checked with `npm test`. Steps 6-9 also need a manual check in Chrome: AC8, 9, 12, 14, 15, 17, 20, 21, 24, 26, 28-31, and the visible side of the others. Final check on her PC: set a budget, add a monthly payment and her own category, add two expenses, mistype an amount, save and restore a copy without help.

## Findings by role
- product-manager: scope and AC1-AC23. Was briefed with "phone"; the coordinator corrected its criteria to a Windows PC.
- ux-ui-designer: three views, sizes, text. Raised AC24 and AC25.
- frontend-engineer: files, data format, build order. No changes needed to `package.json` or `ci.yml`.
- coordinator: added own categories and monthly payments (AC26-AC31) after the owner's request. The specialists have not reviewed this part.

- code-reviewer: approve with fixes; nothing that breaks ordinary use. Fixed by the coordinator: a slow double click could confirm "start over" (the confirm button now waits 1.5 seconds); delete and undo failed on Chrome older than 110; a slow first import could replace a newer choice; a store test that could not fail; text keys in code now tested; focus after changing a payment.
- Accepted, not fixed: if another tab removes the category or payment being edited, Save keeps saying "changed" until she closes the dialog. Language buttons are blocked while a dialog is open. Two test gaps: NFC title cleanup and a redundant length check in `money.js`.

- code-reviewer, second round (months and explanations): request changes. Fixed: an old Undo could change a finished month; the new-month amount could be out of date; a clock far ahead now asks before opening a month; the payment question closes when the month turns; "?" buttons have distinct names. Accepted, not fixed: format 1 data holding an expense dated in the future opens in that month (format 1 was live for less than a day).

- code-reviewer, third round (incomes): approve with fixes, all fixed by the coordinator. Pension and National Insurance rows are always offered; the clock question no longer saves over newer data; a slow second click on Remove is ignored; "write at least one income" clears when any amount is typed. Accepted: an own category may share a name with a new built-in one.

## Open risks
- A tab still running an older release says it cannot read data in a newer format, and offers "start over", which deletes it. Reload old tabs after publishing.
- On a 1366x768 screen, Save expense is below the fold.
- Clearing Chrome's data erases everything except backups. Changing the site address leaves the data behind.
- The app cannot tell whether a download finished, so it says "sent to Downloads", not "saved".
- She may enter rent both as a monthly payment and as an expense, counting it twice. The hint and the Home line reduce this but cannot prevent it.
- A wrong PC clock puts expenses in the wrong month.
- Everything after the incomes round (AC43-AC67) has not been reviewed by code-reviewer.

## Verification log
- Planning only. The frontend-engineer ran the test script with a sample test in a scratch copy: passed on Node 24. CI uses Node 22, not tried.
- Confirmed by the coordinator: `origin` remote is set, deploy runs only on `main`, the backup filename is ignored by git.
- Build: `npm test` 40 of 40 pass on Node 24 (rerun by the coordinator); the frontend-engineer also ran them on Node 22. Browser script, 17 scenarios in headless Chromium, no failures (rerun by the coordinator). 200% zoom was simulated by a half-size window. Not checked: Windows Chrome, a screen reader, her PC.
- After the review fixes: `npm test` 41 of 41 pass, the 17 browser scenarios pass, and the reviewer's own reproduction script shows the four problems fixed. The fixes themselves were not sent back to code-reviewer.
- Months, explanations and incomes: `npm test` 53 of 53 pass; browser scenarios rerun after the last fixes. The browser script is not in the repository, so CI does not cover `main.js`.
- Up to AC67, published: `npm test` 78 of 78 pass; 60 browser scenarios pass in both languages (one needed an outdated category count corrected in the script). No split words on 1,650 measured screens: three text sizes, 11 window widths, Windows fonts. Updating an installed copy from the previous release was tested, and kept the data. Excel files were read with openpyxl. Not checked: Excel itself, a printer, the mouse's side buttons, a screen reader.
