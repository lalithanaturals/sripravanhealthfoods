# Sri Pranav Health Foods billing

Billing app for the shop: bills, payments, outstanding by store, customer ledger, and items with weights and rates.

The same `app.js` runs in two places: this website, which uses Google sign-in and Cloud Firestore, and a Claude artifact.

## Files

| File | What it holds |
|---|---|
| `index.html` | Page layout and styles |
| `app.js` | The app's logic |
| `web.js` | Website only: sign-in, database, staff list, restore and Google Sheets backup |
| `config.js` | Website only: the Firebase project this site uses |
| `firestore.rules` | Who may read and change data. Paste into Firestore, Rules, with the owner's email in place of `OWNER_EMAIL` |
| `version.json` | Latest version, read by "Check for update" |
| `build.sh` | Builds the website from the artifact's `index.html` and `app.js` |

Shop data is not in this repository. The values in `config.js` are public by design. The rules protect the data, so keep them in place.

## Data

| Path | Contents |
|---|---|
| `items/{id}` | Number, name, rate, rate unit, pack weight in grams |
| `bills/{id}` | Invoice number, financial year, date, customer, area, lines, total |
| `pays/{id}` | Bill, date, amount, payment type, note |
| `settings/{name}` | `shop`, `prefs`, `custom`, `sign` (signature picture) and `backup` |
| `staff/{email}` | People the owner has approved |
| `locks/invoice` | Short lock while an invoice number is given out |

## Rules worth knowing

- Invoice numbers are `PREFIX/YY-YY/N`. The year comes from the bill date, and N restarts at 1 on 1 April.
- A saved bill keeps its own copy of each item's name and rate, so later rate changes do not affect it.

## Releasing a new version

1. Raise `VERSION` and update `NEWS` at the top of `app.js`.
2. Run `./build.sh SOURCE_FOLDER .` and push to `main`. GitHub Pages updates in a few minutes.
