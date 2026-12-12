# PocketPal

**A Behavioural Approach to Student Budget Management**

PocketPal is an offline-first personal budgeting app for students. It helps people understand where limited or irregular funds go, keep income and spending records, plan around an allowance cycle, and set money aside toward savings goals.

## The Problem

Students often balance food, transport, study costs, social activities, and savings with limited or irregular income. Without a reliable record of everyday activity, it can be difficult to understand spending patterns or know how much remains available.

PocketPal aims to make that information understandable and useful without requiring a bank connection or account. It provides transaction history, cycle-aware balances, savings tracking, and reports so users can make their own decisions. It is a record-keeping and budgeting tool, not financial advice.

## Features

- Record, edit, and review expenses with category, date, reflection, and optional note.
- Record income from allowance, scholarship, part-time work, freelance work, and other sources.
- Choose **Monthly Cycle** or **No Fixed Cycle** budgeting.
- Carry a Monthly Cycle closing balance forward as rollover; eligible income received during a cycle is included in that cycle's available funds.
- Create savings goals, record contributions and withdrawals, and retain a transaction history when a goal is closed. Money in a savings goal is reserved, not an expense; withdrawing it returns funds to availability.
- Search and filter activity across expenses, income, savings contributions, withdrawals, and goal closures.
- Review spending trends, category breakdowns, calendar activity, and behavioural summaries in Insights.
- Configure budget threshold alerts and a recurring daily check-in reminder on supported Android devices.
- Follow a 43-step interactive tutorial that uses temporary demo data rather than creating financial database records.
- Choose system, light, or dark appearance.
- Keep application records in local SQLite storage and export data for user-managed portability.

## Screens

| Screen | Purpose |
| --- | --- |
| **Today** | Available balance, cycle progress, pacing, activity preview, and spending trend. |
| **Activity** | Search and filter expense, income, and savings history; edit or remove supported records. |
| **Insights** | Trends, category spending, calendar activity, savings activity, and behavioural summaries. |
| **Savings Goals** | Track goal balances, targets, contributions, withdrawals, and closures. |
| **Profile & Settings** | Manage profile, budget mode, allowance, category limits, reminders, theme, and data exports. |
| **Tutorial** | Practise common flows in an isolated demonstration. |

## Technology stack

Versions below are the versions declared in `package.json`.

- **React Native 0.88** and **React 19** for the application UI.
- **Expo SDK 58** and **Expo Router** for Expo tooling and file-based navigation.
- **TypeScript 6** for typed application code and **JavaScript ES modules** for shared finance, tutorial, and test utilities.
- **Expo SQLite** for on-device persistence.
- **React Native Reanimated** for UI motion and **React Native SVG** for charts and tutorial overlays.
- Expo modules for notifications, symbols, image, splash screen, system UI, and web browser integration.
- React Native gesture handling, safe-area context, and community date/time picker.
- Node.js built-in test runner and `node:sqlite` for utility and isolated database tests.

## Application architecture

[![Architecture diagram of priveer007/pocketpal](https://gitdiagram.com/priveer007/pocketpal/diagram.png)](https://gitdiagram.com/priveer007/pocketpal?utm_source=readme&utm_medium=picture)

### Navigation

Expo Router routes live in [`src/app/`](./src/app/); `src/app/_layout.tsx` provides the database context, navigation theme, notification handling, and tutorial overlay. The main routes include Today (`index.tsx`), Activity, Insights, Goals, Profile, transaction and goal forms, onboarding, tutorial, and JSON restore.

### State and persistence

[`src/store.tsx`](./src/store.tsx) owns the SQLite provider, application state, persistence operations, and financial record mutations. It initializes and migrates the database from schema migration 1 through 14 using SQLite's `user_version` and a `schema_migrations` history table. The current schema includes:

- Preferences, including profile, currency, allowance, cycle mode, rollover state, theme, pacing, and notification settings.
- Separate expense and income tables.
- Savings goals and a goal transaction ledger, with goal closures retained as records.
- Category budgets and zero-spend-day records.
- Budget-alert monitoring and event/queue tables.

[`src/finance.mjs`](./src/finance.mjs) contains shared currency formatting, cycle and No Fixed Cycle calculations, rollover, goal-ledger reconciliation, activity construction, reporting helpers, CSV generation, and JSON backup validation/generation. The same finance helpers are used by application code and tests.

Shared mobile UI, theme-aware components, charts, and tutorial spotlight registration live in [`src/components/`](./src/components/). Theme tokens are in `src/constants/theme.ts`. Tutorial steps, state, demo records, and spotlight geometry are implemented in dedicated `src/tutorial-*.mjs` modules; tutorial financial activity is kept in memory and restored/cleared when the tutorial ends.

## Financial behaviour

All transaction values are stored as integer minor currency units. Income and expenses are separate records and remain separate in the ledger.

### Monthly Cycle

The current cycle's opening funds are calculated from the allowance, stored rollover, and eligible income received during the cycle:

```text
opening funds = monthly allowance + previous rollover + eligible cycle income
available balance = opening funds - cycle expenses - net savings activity
net savings activity = savings contributions - savings withdrawals
```

The rollover calculation advances the closing balance into the next cycle. It accounts for the previous rollover, allowance, cycle income, expenses, and net savings activity so the same income or rollover is not added twice. The user's cycle start day and scheduled mode transitions are preserved.

Adaptive and fixed pacing affect daily guidance; they do not change the underlying transaction records. Zero-spend days support pacing and activity features and are not converted into expenses.

### No Fixed Cycle

No Fixed Cycle starts from a stored opening balance and applies only income, expenses, and goal-ledger transactions newer than their respective saved record-ID cutoffs:

```text
available balance = opening balance + new income - new expenses
                    - new savings contributions + new savings withdrawals
```

Savings contributions reserve funds; they are not expenses. Withdrawals reduce the net reservation and restore availability; they are not income. Closing a goal records a withdrawal for any remaining balance and retains its activity history.

## Backup and data portability

Exports use the device's share sheet. JSON restore is available in Profile & Settings and replaces local application collections after validation and user confirmation. **Back up the current data before restoring**; restore is not a merge.

### JSON backup and restore

The version 1 JSON format contains app/format metadata, preferences, expenses, incomes, goals, category budgets, zero-spend days, and goal-ledger transactions. Preferences include currency, budget mode, allowance and cycle settings, no-cycle balance/cutoffs, monthly rollover state, theme/pacing, and budget-alert/daily-reminder settings. IDs and supported record details are retained.

The JSON `version`/`schemaVersion` value (currently `1`) is the backup format version; it is separate from the SQLite migration number (currently `14`). Tutorial completion/progress is deliberately device-local and is not included. OS-scheduled notifications and internal budget-alert delivery/event state are not exported.

The restore screen validates the JSON, previews record counts, and asks before replacing data. Core version 1 fields include preferences, expenses, goals, and budgets. Some older version 1 backups may omit newer collections: absent incomes and zero-spend days restore as empty collections; an absent savings ledger is treated as a legacy goal-balance format and positive saved balances are represented as labelled opening-balance ledger entries because their original transaction history is unavailable. Existing bundled version 1 backup files are covered by compatibility tests.

Database replacement operations run in a SQLite transaction. The app also keeps an in-memory pre-restore snapshot for its application-level recovery path. As with any local database, process termination or device/storage failure cannot be treated as a guaranteed rollback.

### Synthetic presentation backup

[`demo-backups/presentation-demo-backup.json`](./demo-backups/presentation-demo-backup.json) is a fictional INR student ledger for demonstrations and testing. Its date range is **October 20, 2026 through December 6, 2026** (**48 consecutive calendar days**, crossing month boundaries). It contains **115 qualifying income and expense transactions**: 104 expenses and 11 income records. Daily transaction counts range from **2 to 4**; **every date has at least two** actual income or expense records. The dataset includes Allowance, Scholarship, Part-time work, Freelance, Other, and a custom Design award income source. These figures are validated by the backup test suite and the dataset can be regenerated with `node demo-backups/build_presentation_backup.mjs`. No zero-spend records are claimed for this dataset.

### CSV export

CSV is **expense reporting/export only**. There is no CSV import and CSV is not a full application backup. The columns, in order, are:

```text
ID, Date, Title, Category, Amount, Currency, Reflection, Note
```

Rows use the stored occurrence date and formatted currency amount. CSV does not include income, savings ledger entries, goals, preferences, budgets, zero-spend days, or notification settings; use JSON for supported full application portability. Text cells are quoted and escaped, records use CRLF separators, and potentially dangerous spreadsheet formula prefixes in text are neutralized.

### Handling exported files

Exports can contain sensitive personal and financial information. Store them somewhere private, preserve the original before restoring, and verify representative records after an import. The JSON format is not encrypted or password-protected by PocketPal; file security depends on where the user saves or shares it.

## Installation and development

### Prerequisites

- Node.js and npm (the test suite requires built-in `node:sqlite`; validation was run on Node v24.19.0).
- For local Android runs: Android SDK/build tools and a configured emulator or connected device, plus the required Java/Gradle environment.

Install the locked project dependencies:

```sh
npm install
```

Start the Expo development server:

```sh
npm start
```

Start the web target:

```sh
npm run web
```

Run the Android app locally with the configured Android SDK:

```sh
npm run android
```

This invokes `expo run:android`; it is a local native run/build command and requires Android tooling. Native device testing and release builds are not performed by the JavaScript test commands.

## Testing and validation

Project scripts and relevant checks:

```sh
npm test -- --runInBand
npx tsc --noEmit
npx expo lint
npx expo-doctor
git diff --check
```

The Node test suite covers finance calculations, budget-mode transitions, monthly rollover, savings-ledger reconciliation, JSON validation and isolated backup round trips, CSV formatting, notification scheduling, and tutorial state/demo isolation. The backup tests use in-memory SQLite databases; no production user database is used. Expo Doctor checks the installed Expo package compatibility and may report declared dependency-version mismatches.

## Project structure

```text
src/
  app/                  Expo Router screens and route layouts
  components/           Shared UI, charts, motion, and tutorial overlay
  constants/            Theme and design tokens
  finance.mjs           Financial calculations, CSV/JSON helpers
  store.tsx             SQLite schema, migrations, and application state
  notifications.ts      Android notification integration
  tutorial-*.mjs        Tutorial steps, state, demo data, and spotlights
  *.test.mjs             Finance, backup, mode, reminder, and tutorial tests
android/                 Android Gradle project and wrapper
assets/images/           App icons and image assets
demo-backups/            Example JSON backup files
demo-data/                Demonstration dataset
package.json              Dependencies and development scripts
app.json                  Expo app and plugin configuration
eas.json                  EAS build profiles
```

## Contributors and credits

Credits **Team PocketPal**, with **Raj Tivari** for frontend and **Prithvi Veeresh** for backend.

## Limitations and future scope

Implemented portability consists of JSON backup/restore and expense-only CSV export. CSV import, automatic backups, accounts, cloud synchronization, bank connections, and shared budgets are not implemented. They are possible future improvements, not current features. JSON exports are not encrypted by the app.
Cloud synchronisation, bank connections, cross-device accounts, and shared household/student budgets are not currently implemented. These are possible future directions, not current features. They may not be implemented due to our offline-first principle, but can be discussed in the future.

## Privacy and data storage

Financial records are stored in the app's local SQLite database. PocketPal does not require an account or bank credentials, and no PocketPal cloud synchronization service is implemented. Android notifications are scheduled locally through the platform notification APIs. Exported data leaves the app only when the user chooses a destination in the system share flow or uses the restore screen. The app does not provide database encryption or password protection for exported JSON.
