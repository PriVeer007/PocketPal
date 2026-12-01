# PocketPal Synthetic Presentation Backup

This file is a synthetic presentation dataset. It contains fictional data for demonstration only and must not be treated as real financial information.

## Persona

The fictional persona is **Ishaan**, a college student in India using INR.

## Coverage

- Date range: **October 20, 2026 through December 6, 2026**
- Calendar span: **47 days**, crossing a month boundary
- Budgeting mode: **Monthly Cycle**
- Monthly allowance: **₹12,000**
- Cycle reset day: **1st**
- Daily pacing: **Adaptive**
- Zero-spend days: **15**

## Financial totals

All totals below are calculated from the backup records and use PocketPal minor units internally.

| Item | INR |
|---|---:|
| Expenses | ₹7,850 |
| Income | ₹37,500 |
| Savings allocations | ₹5,400 |
| Savings withdrawals | ₹1,100 |
| Net savings reserved | ₹4,300 |
| Available balance | ₹37,350 |

Category expenses:

| Category | INR |
|---|---:|
| Food | ₹2,150 |
| Transport | ₹705 |
| Study | ₹2,170 |
| Social | ₹1,530 |
| Shopping | ₹870 |
| Other | ₹425 |

Active savings goals:

| Goal | Target | Remaining balance |
|---|---:|---:|
| Emergency cushion | ₹5,000 | ₹2,100 |
| College trip | ₹3,000 | ₹1,400 |
| Laptop charger | ₹1,500 | ₹800 |
| Course bundle | ₹1,000 | ₹0, closed |

## Record counts

- Expenses: **26**
- Income records: **6**
- Savings goals: **4**
- Savings ledger entries: **10**
- Category budgets: **6**
- Zero-spend days: **15**

The backup includes different expense categories, weekdays and weekends, low and high spending days, two allowance deposits, a family top-up, part-time income, freelance income, active goals, a completed/closed goal, savings allocations, and a valid withdrawal.

## Import instructions

1. Open PocketPal.
2. Open **Profile & Settings**.
3. Open **Data & Offline Backup**.
4. Choose **Restore From JSON Backup**.
5. Paste the complete contents of `presentation-demo-backup.json`.
6. Select **Validate Backup**, review the preview, and confirm **Replace Data**.

PocketPal replaces the local database only after validation and confirmation.

## Validation

The backup was validated with PocketPal's `validateBackupPayload()` implementation and loaded into an isolated in-memory SQLite database for a round-trip integrity check.

The isolated database retained:

- 26 expenses and the exact ₹7,850 expense total
- 6 income records and the exact ₹37,500 income total
- 4 goals and reconciled ledger balances
- 10 savings ledger entries
- 15 valid zero-spend dates
- 6 category budgets

Export and restore behavior is covered by the targeted tests in [backup.test.mjs](../src/backup.test.mjs). The complete test suite passed with 80 tests.
