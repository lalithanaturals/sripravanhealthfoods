# Sri Pranav Health Foods billing

Billing app for the shop: bills, payments, outstanding by store, customer ledger, and items with weights and rates.

Version 2.2.0

## Files

| File | What it holds |
|---|---|
| `index.html` | Page layout and styles |
| `app.js` | All the app's logic |

There is no build step and there are no packages to install. Fonts load from Google Fonts.

## Where it runs

The app runs as a Claude artifact. It uses three features that Claude gives the page:

- `claude.use("db")` stores items, bills, payments and settings
- `claude.use("downloads")` saves PDF, image and Excel files
- `claude.use("mcp")` writes the backup to Google Sheets through the owner's connector

Opened anywhere else, such as GitHub Pages or straight from disk, the screens load with a message to open the app in Claude, and nothing can be saved or downloaded. Running it elsewhere needs another database and sign-in in place of these features.

Shop data is not in this repository. Bills, payments, rates and customer details stay in the app's own database.

## Data

| Path | Contents |
|---|---|
| `items/{id}` | Number, name, rate, rate unit, pack weight in grams |
| `bills/{id}` | Invoice number, financial year, date, customer, area, lines, total |
| `pays/{id}` | Bill, date, amount, payment type, note |
| `settings/shop` | Shop name, address, phone, rounding |
| `settings/prefs` | Invoice prefix, first number, switches |
| `settings/custom` | Field names, own fields, areas, customers, payment types, colour |
| `settings/backup` | Google Sheet ID and time of the last backup |
| `settings/app` | Latest version number, read by "Check for update" |

## Rules worth knowing

- Invoice numbers are `PREFIX/YY-YY/N`. The year comes from the bill date, and N restarts at 1 on 1 April.
- A saved bill keeps its own copy of each item's name and rate, so later rate changes do not affect it.
- Every search box uses the `combo()` function in `app.js`. Pass it an `add` function to show the "Add" row.

## Releasing a new version

1. Raise `VERSION` and update `NEWS` at the top of `app.js`.
2. Update the artifact with both files.
3. Set `latest` in `settings/app` to the same version number.
