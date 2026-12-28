# PocketPal Synthetic Presentation Backup

`presentation-demo-backup.json` (also mirrored by `DEMO.json`) contains fictional student financial data for demonstration and testing only. It must not be treated as real financial information.

## Dataset

The fictional persona is **Ishaan**, a college student in India using INR. This backup covers **November 12, 2026 through January 2, 2027 inclusive** (52 calendar days), using PocketPal's current backup envelope (`version: 2`, `schemaVersion: 2`) and supported preference and ledger fields.

- Monthly Cycle with an ₹18,000 configured allowance and adaptive pacing.
- 112 expenses and 12 income records across 48 spending days, with at least two financial transactions on each spending day.
- Four weekday zero-spend records: November 19, November 23, December 8, and December 10. Those days contain no expenses or income.
- All five standard income sources plus the custom source Campus print shop.
- All six supported expense categories, including routine purchases and occasional larger study, social, and shopping expenses.
- Three savings goals, nine allocations and three withdrawals, with each goal's saved balance reconciled to its ledger.
- Six category budgets, supported preferences for appearance, tutorial, reminders, and pacing, and the portable built-in Fern avatar selection.
- Custom profile photos are local files and are intentionally not embedded in JSON backups. A portable backup resets a custom photo selection to the default avatar; built-in avatar selections are preserved.

The Allowance income record is an additional family top-up, separate from the configured monthly allowance. Savings deposits reduce available funds; withdrawals restore funds. Neither is counted as an expense or income.

## Reconciled totals

Transaction totals cover the complete November 12–January 2 date range. The available balance reflects the January cycle through January 2, including the rollover calculated from November and December ledgers.

| Item | INR |
|---|---:|
| Configured monthly allowance | ₹18,000 |
| Income records in date range | ₹19,500 |
| Expenses in date range | ₹19,120 |
| Savings allocations | ₹4,250 |
| Savings withdrawals | ₹500 |
| Net savings reserved | ₹3,750 |
| January rollover | ₹32,345 |
| Available balance on January 2 | ₹50,630 |

## Import

1. Open PocketPal and go to **Profile & Settings**.
2. Open **Data & Offline Backup** and choose **Restore From JSON Backup**.
3. Select `presentation-demo-backup.json` or paste its complete contents, then validate the backup.
4. Choose **Validate Backup**, review the preview, and confirm **Replace Data**.

Restore replaces local application data after confirmation. Back up any data you want to keep first.

## Rebuild and validate

From the repository root:

```sh
node demo-backups/build_presentation_backup.mjs
node --test src/backup.test.mjs
```

The builder validates through PocketPal's backup schema and restore parser. The targeted backup test checks exact date coverage, transaction counts and chronology, zero-spend constraints, financial and savings-ledger reconciliation, unique IDs, foreign-key relationships, streak preservation, portable avatar state, and an isolated in-memory SQLite restore/export round trip. It does not touch production financial data.
