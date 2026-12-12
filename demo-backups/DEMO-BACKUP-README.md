# PocketPal Synthetic Presentation Backup

`presentation-demo-backup.json` contains fictional student financial data for demonstration and testing only. It must not be treated as real financial information.

## Persona and budget

The fictional persona is **Ishaan**, a college student in India using INR. The backup uses **Monthly Cycle**, a ₹12,000 monthly allowance, a cycle start day of 1, and adaptive pacing. Its stored rollover for the December cycle is calculated from the October and November transaction ledgers with PocketPal's `advanceMonthlyRollover()` helper.

## Required transaction coverage

- Date range: **October 20, 2026 through December 6, 2026**
- Consecutive calendar days: **48**
- Qualifying income and expense transactions: **115** (104 expenses and 11 income records)
- Minimum and maximum qualifying transactions per date: **2 and 4**
- Every calendar date has at least two actual income or expense transactions.
- The distribution is 31 dates with 2, 15 dates with 3, and 2 dates with 4 transactions.
- Income sources represented: Allowance, Scholarship, Part-time work, Freelance, Other, and the custom source Design award.
- Zero-spend records: **0**; every date has financial activity, so no zero-spend day is claimed.

## Financial totals

Totals use PocketPal's integer minor units and financial helpers. They cover all expenses and income across the dataset dates; the current-cycle values describe December's Monthly Cycle.

| Item | INR |
|---|---:|
| Expenses across the dataset | ₹16,284 |
| Income records across the dataset | ₹15,850 |
| Savings allocations | ₹5,400 |
| Savings withdrawals | ₹1,100 |
| Net savings reserved | ₹4,300 |
| December opening funds (₹12,000 allowance + ₹17,300 rollover + ₹3,850 eligible income) | ₹33,150 |
| December available balance through the last dataset date | ₹31,266 |

Category expenses:

| Category | INR |
|---|---:|
| Food | ₹3,294 |
| Transport | ₹1,216 |
| Study | ₹2,093 |
| Social | ₹3,469 |
| Shopping | ₹3,931 |
| Other | ₹2,281 |

The backup also contains four savings goals, ten savings ledger entries (including a withdrawal and deleted-goal refund), six category budgets, and notification/reminder preferences. Savings allocations and withdrawals do not count toward the 114 income/expense requirement. No zero-spend records are fabricated.

## Import instructions

1. Open PocketPal.
2. Open **Profile & Settings**.
3. Open **Data & Offline Backup**.
4. Choose **Restore From JSON Backup**.
5. Paste the complete contents of `presentation-demo-backup.json`.
6. Select **Validate Backup**, review the preview, and confirm **Replace Data**.

Restore replaces the local application collections after confirmation; back up any data you want to keep first. The backup is synthetic.

## Validation

The builder validates the generated payload with PocketPal's `validateBackupPayload()` implementation and enforces the minimum date coverage and per-day transaction count. The backup test also verifies unique IDs and transaction contents, all five income sources, a separate in-memory SQLite restore, full record and preference preservation, production finance-helper reconciliation, and export of the restored database.

Run the targeted checks from the repository root:

```sh
node demo-backups/build_presentation_backup.mjs
node --test src/backup.test.mjs
```

These checks use an isolated in-memory SQLite database and do not touch production user data. CSV is expense reporting only; there is no CSV import.
