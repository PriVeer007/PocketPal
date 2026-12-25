# PocketPal Synthetic Presentation Backup

`presentation-demo-backup.json` contains fictional student financial data for demonstration and testing only. It must not be treated as real financial information.

## Dataset

The fictional persona is **Ishaan**, a college student in India using INR. This backup covers **November 12 through December 16, 2026 inclusive** (35 calendar days), using PocketPal's current backup envelope (`version: 2`, `schemaVersion: 2`) and supported preference and ledger fields.

- Monthly Cycle with an ₹18,000 configured allowance and adaptive pacing.
- 78 expenses and 9 income records across 31 spending days, with at least two financial transactions on each spending day.
- Four weekday zero-spend records: November 19, November 23, December 8, and December 10. Those days contain no expenses or income.
- All five standard income sources: Allowance, Scholarship, Part-time work, Freelance, and Other.
- All six supported expense categories, including routine purchases and occasional larger study, social, and shopping expenses.
- Three savings goals, seven allocations and two withdrawals, with each goal's saved balance reconciled to its ledger.
- Six category budgets and supported preferences for appearance, tutorial, reminders, and pacing.

The Allowance income record is an additional family top-up, separate from the configured monthly allowance. Savings deposits reduce available funds; withdrawals restore funds. Neither is counted as an expense or income.

## Reconciled totals

Transaction totals cover the complete November 12–December 16 date range. The available balance reflects the December cycle through December 16, including the rollover calculated from the November ledger.

| Item | INR |
|---|---:|
| Configured monthly allowance | ₹18,000 |
| Income records in date range | ₹17,230 |
| Expenses in date range | ₹15,225 |
| Savings allocations | ₹3,800 |
| Savings withdrawals | ₹350 |
| Net savings reserved | ₹3,450 |
| December rollover | ₹18,190 |
| Available balance on December 16 | ₹34,555 |

## Import

1. Open PocketPal and go to **Profile & Settings**.
2. Open **Data & Offline Backup** and choose **Restore From JSON Backup**.
3. Paste the complete contents of `presentation-demo-backup.json`.
4. Choose **Validate Backup**, review the preview, and confirm **Replace Data**.

Restore replaces local application data after confirmation. Back up any data you want to keep first.

## Rebuild and validate

From the repository root:

```sh
node demo-backups/build_presentation_backup.mjs
node --test src/backup.test.mjs
```

The builder validates through PocketPal's backup schema and restore parser. The targeted backup test checks exact date coverage, transaction counts and chronology, zero-spend constraints, financial reconciliation, unique IDs, foreign-key relationships, and an isolated in-memory SQLite restore/export round trip. It does not touch production financial data.
