# PocketPal

PocketPal is an offline-first student budgeting application that brings everyday income, expenses, category budgets, allowance cycles, savings goals, and financial insights into one local experience.
[![Architecture diagram](https://gitdiagram.com/diagram-badge.svg)](https://gitdiagram.com/priveer007/pocketpal?utm_source=readme&utm_medium=badge)

**A Behavioural Approach to Student Budget Management**

**Application version:** 1.7.2
**Android package ID:** `com.pocketpal.studentbudget`

## Problem Statement

Students often manage irregular income, limited monthly allowances, transport, food, study, social spending, and savings targets with little visibility. Scattered records or manual calculations can make it difficult to know what remains available.

## Project Objective

PocketPal helps students:

- Record income and everyday expenses.
- Understand available money in Monthly Cycle or No Fixed Cycle mode.
- Set category budgets and daily spending targets.
- Allocate and track savings goals.
- Review spending trends and category patterns.
- Keep financial records available offline.

## Design Thinking and Innovation Context

PocketPal was developed as a Design Thinking and Innovation project based on an everyday student budgeting problem: many students struggle to track spending, plan monthly allowances, and save consistently. The app turns that problem into a practical offline-first tool centred on clear balances, useful records, and accessible feedback.

## Key Features

- Expense and income entry, editing, deletion, category selection, dates, reflections, and notes.
- Monthly Cycle and No Fixed Cycle budgeting with preserved transaction history.
- Monthly allowance, category budgets, cycle reset day, and adaptive or fixed daily pacing.
- Savings goals with allocations, withdrawals, closed-goal history, and ledger reconciliation.
- Activity history across expenses, income, and savings.
- Spending trends, category breakdowns, calendars, savings summaries, and Spending Style insights.
- Profile, system/light/dark appearance, Original/Glass themes, sound, haptics, and animation preferences.
- Budget notifications, in-app budget alerts, daily check-in reminders, and notification permission controls.
- A six-stop interactive Quick Tour with isolated demo data.
- Offline JSON backup and restore plus expense CSV export.

## Technology Stack

Declared in `package.json`:


### Navigation

## Architecture Overview

- `src/app/` contains Expo Router screens and route layouts.
- `src/components/` contains shared UI, charts, motion, glass surfaces, and tutorial overlays.
- `src/store.tsx` owns SQLite access, application state, migrations, preference persistence, and record mutations.
- `src/finance.mjs` contains shared financial calculations, reporting helpers, CSV generation, and backup validation.
- `src/notifications.ts` manages Android notification channels and reminder scheduling.
- `src/tutorial-*.mjs` contains the tutorial engine, demo state, and spotlight targets.
- `src/fx/` contains sound and haptic integrations.
- `android/` contains the native Android Gradle project.
- `assets/` contains icons and bundled sound assets.

## Offline-First Data Storage

PocketPal stores preferences and financial records in a local SQLite database named `pocketpal.db`. It does not require a PocketPal account, bank credentials, or cloud synchronization.

JSON exports and CSV exports leave the app only through the device share flow selected by the user. Exported files can contain sensitive financial information and are not encrypted by PocketPal.

## Financial and Savings Model

Transaction values use integer minor currency units for consistent calculations. Monthly Cycle availability combines allowance, rollover, eligible income, expenses, and net savings activity. No Fixed Cycle uses an opening balance and applies later income, expenses, and savings-ledger activity.

Savings allocations reserve money rather than becoming expenses. Savings withdrawals restore available funds. The goal ledger preserves savings activity and closed-goal history.

## Themes and Appearance

PocketPal supports:

- System, Light, and Dark theme modes.
- Original solid surfaces.
- Glass Light and Glass Dark translucent surfaces.
- Full, Reduced, and Off animation preferences.
- Adjustable sound effects, haptic feedback, and celebrations.

## Notifications and Reminders

Android notification channels and budget thresholds are managed locally. Users can configure:

- Budget notifications.
- In-app budget alerts.
- A daily check-in reminder.
- Reminder time.
- Exact alarm permission where supported.

Notification permission is requested only when enabled actions require it.

## Backup and Restore

JSON backup is the supported full-data export. It includes preferences, expenses, incomes, savings goals and ledger entries, budgets, and zero-spend records. JSON restore validates and previews data before replacing local collections.

CSV export contains expense records only and is not a full backup or import format.

Preserve a working JSON backup before restoring data. JSON exports are user-managed files and are not password-protected.

## Installation and Development

Requirements:

- Node.js and npm.
- Android SDK and build tools for native Android development.
- A configured Android emulator or USB-connected device.

Install dependencies:

```sh
npm install
```

Start the Expo development server:

```sh
npm start
```

Start the web preview:

```sh
npm run web
```

Run the Android project locally:

```sh
npm run android
```

## Validation

```sh
npm run typecheck
npm run lint
npm test
git diff --check
```

The test suite covers financial calculations, monthly and no-cycle behavior, backup and restore compatibility, CSV formatting, notifications, tutorial state, and Spending Style classification.

## Android Build

The native Android project is located in `android/`. The application package is `com.pocketpal.studentbudget`.

Use EAS for cloud Android builds:

```sh
npx eas-cli@latest build --platform android --profile production
```

Use the local Android run command only when Android SDK tooling is configured:

```sh
npm run android
```

## Team Credits

Credits **Team PocketPal**, with **Raj Tivari** for frontend and **Prithvi Veeresh** for backend.

## Project Website

Implemented portability consists of JSON backup/restore and expense-only CSV export. CSV import, automatic backups, accounts, cloud synchronization, bank connections, and shared budgets are not implemented. They are possible future improvements, not current features. JSON exports are not encrypted by the app.
Cloud synchronisation, bank connections, cross-device accounts, and shared household/student budgets are not currently implemented. These are possible future directions, not current features. They may not be implemented due to our offline-first principle, but can be discussed in the future.

## Feedback

https://docs.google.com/forms/d/e/1FAIpQLScaCpfu5523qb_Ck7kdXsqP-pq45AMBB8uyY7_C578hS3HqrQ/viewform
