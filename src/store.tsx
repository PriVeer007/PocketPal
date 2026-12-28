import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { SQLiteDatabase, SQLiteProvider, useSQLiteContext } from 'expo-sqlite';
import {
  applyGoalBalanceChange,
  advanceMonthlyRollover,
  calculateBudgetSummary,
  calculateCycleLedgerTotals,
  calculateRolloverForAvailableBalance,
  calculateNoCycleSummary,
  cycleStart,
  generateBackupJSON,
  getBudgetModeState,
  localDateKey,
  normalizeTransactionDescription,
  nextCycleStart,
  reconcileGoalBalances,
} from '@/finance.mjs';
import { parseRestoreBackupJSON, validateRestoreBackupData } from '@/restore-backup.mjs';
import { detectBudgetAlertTransition } from '@/budget-alerts.mjs';
import { getNotificationPermissionStatus, reconcileDailyCheckInNotification, scheduleBudgetThresholdNotification } from '@/notifications';
import {
  clearTutorialActions,
  setActiveTutorialStep,
  setTutorialSequence,
  TUTORIAL_STEPS,
  type TutorialSequence,
} from '@/tutorial-state-machine.mjs';
import {
  addDemoExpense,
  addDemoGoal,
  addDemoGoalTransaction,
  addDemoIncome,
  createTutorialDemoState,
  deleteDemoExpense,
  deleteDemoGoal,
  deleteDemoIncome,
  removeDemoZeroSpendDay,
  setDemoBudget,
  setDemoZeroSpendDay,
  updateDemoExpense,
  updateDemoGoal,
  updateDemoIncome,
} from '@/tutorial-demo.mjs';
import { clampTutorialStep } from '@/tutorial-state.mjs';
import {
  getProfilePicturePersistence,
  normalizeProfilePicture,
  resolveHydratedProfilePicture,
  type ProfilePictureSelection,
} from '@/profile-picture-state.mjs';
import {
  finalizeLegacyProfilePhotoMigration,
  getLegacyProfilePhotoUri,
} from '@/profile-avatar';

export type Category = 'Food' | 'Transport' | 'Study' | 'Social' | 'Shopping' | 'Other';
export type Reflection = 'Planned' | 'Spontaneous' | 'Needed' | 'Just wanted it';
export type BudgetingMode = 'monthly_cycle' | 'no_cycle';
export type TutorialStatus = 'not_started' | 'in_progress' | 'completed' | 'skipped';
export type Expense = {
  id: number;
  amountMinor: number;
  title: string;
  category: Category;
  occurredAt: string;
  reflection: Reflection | null;
  note: string | null;
};
export type Income = {
  id: number;
  amountMinor: number;
  title: string;
  source: string;
  occurredAt: string;
  note: string | null;
};
export type Goal = {
  id: number;
  name: string;
  targetMinor: number;
  savedMinor: number;
  createdAt: string;
  deletedAt: string | null;
};
export type GoalTransaction = {
  id: number;
  goalId: number;
  kind: 'deposit' | 'withdrawal';
  amountMinor: number;
  occurredAt: string;
  note: string | null;
  goalNameSnapshot?: string | null;
  operationType?: 'Added Savings' | 'Withdrawal' | 'Deleted Goal Withdrawal' | null;
};
export type ZeroSpendDay = {
  dateKey: string;
  createdAt: string;
};
export type PacingMode = 'adaptive' | 'fixed';
export type Preferences = {
  name: string;
  currency: string;
  allowanceMinor: number;
  cycleStartDay: number;
  budgetingMode: BudgetingMode;
  noCycleOpeningBalanceMinor: number;
  noCycleExpensesThroughId: number;
  noCycleIncomesThroughId: number;
  noCycleGoalTransactionsThroughId: number;
  monthlyEffectiveAt: string | null;
  themeMode: 'system' | 'light' | 'dark';
  pacingMode: PacingMode;
  onboarded: boolean;
  tutorialStatus: TutorialStatus;
  tutorialStep: number;
  budgetNotificationsEnabled: boolean;
  inAppBudgetAlertsEnabled: boolean;
  dailyCheckInEnabled: boolean;
  dailyCheckInHour: number;
  dailyCheckInMinute: number;
  monthlyRolloverMinor: number;
  monthlyRolloverCycleStart: string | null;
  tutorialVersion: number;
  soundEffectsEnabled: boolean;
  soundVolume: number;
  hapticsEnabled: boolean;
  animationMode: 'full' | 'reduced' | 'off';
  celebrationsEnabled: boolean;
  visualStyle: 'original' | 'glass';
  profilePicture: ProfilePictureSelection;
};

export const CATEGORIES: readonly Category[] = ['Food', 'Transport', 'Study', 'Social', 'Shopping', 'Other'] as const;

async function getGoalLedgerBalance(db: SQLiteDatabase, goalId: number) {
  const result = await db.getFirstAsync<{ balance_minor: number }>(
    `SELECT COALESCE(SUM(CASE WHEN kind = 'deposit' THEN amount_minor ELSE -amount_minor END), 0) AS balance_minor
     FROM goal_transactions WHERE goal_id = ?`,
    goalId
  );
  return Number(result?.balance_minor ?? 0);
}

const DEFAULT_PREFERENCES: Preferences = {
  name: '',
  currency: 'INR',
  allowanceMinor: 0,
  cycleStartDay: 1,
  budgetingMode: 'monthly_cycle',
  noCycleOpeningBalanceMinor: 0,
  noCycleExpensesThroughId: 0,
  noCycleIncomesThroughId: 0,
  noCycleGoalTransactionsThroughId: 0,
  monthlyEffectiveAt: null,
  themeMode: 'system',
  pacingMode: 'adaptive',
  onboarded: false,
  tutorialStatus: 'not_started',
  tutorialStep: 1,
  budgetNotificationsEnabled: true,
  inAppBudgetAlertsEnabled: true,
  dailyCheckInEnabled: false,
  dailyCheckInHour: 20,
  dailyCheckInMinute: 0,
  monthlyRolloverMinor: 0,
  monthlyRolloverCycleStart: null,
  tutorialVersion: 2,
  soundEffectsEnabled: true,
  soundVolume: 0.6,
  hapticsEnabled: true,
  animationMode: 'full',
  celebrationsEnabled: true,
  visualStyle: 'original',
  profilePicture: { mode: 'default' },
};

type StoredBudgetPreferences = {
  allowance_minor: number;
  cycle_start_day: number;
  budgeting_mode: string;
  no_cycle_opening_balance_minor: number;
  no_cycle_expenses_through_id: number;
  no_cycle_incomes_through_id: number;
  no_cycle_goal_transactions_through_id: number;
  monthly_effective_at: string | null;
  monthly_rollover_minor: number;
  monthly_rollover_cycle_start: string | null;
  tutorial_version?: number;
};

async function getTransactionIdCutoffs(db: SQLiteDatabase) {
  const [expense, income, goalTransaction] = await Promise.all([
    db.getFirstAsync<{ max_id: number }>('SELECT COALESCE(MAX(id), 0) AS max_id FROM expenses'),
    db.getFirstAsync<{ max_id: number }>('SELECT COALESCE(MAX(id), 0) AS max_id FROM incomes'),
    db.getFirstAsync<{ max_id: number }>('SELECT COALESCE(MAX(id), 0) AS max_id FROM goal_transactions'),
  ]);
  return {
    expensesThroughId: Number(expense?.max_id ?? 0),
    incomesThroughId: Number(income?.max_id ?? 0),
    goalTransactionsThroughId: Number(goalTransaction?.max_id ?? 0),
  };
}

async function calculateStoredAvailableBalance(
  db: SQLiteDatabase,
  preferences: StoredBudgetPreferences,
  now: Date,
  noCycleActive: boolean
) {
  const [expenseRows, incomeRows, goalTransactionRows] = await Promise.all([
    db.getAllAsync<{ id: number; amount_minor: number; occurred_at: string }>(
      'SELECT id, amount_minor, occurred_at FROM expenses'
    ),
    db.getAllAsync<{ id: number; amount_minor: number; source: string; occurred_at: string }>(
      'SELECT id, amount_minor, source, occurred_at FROM incomes'
    ),
    db.getAllAsync<{
      id: number;
      goal_id: number;
      kind: 'deposit' | 'withdrawal';
      amount_minor: number;
      occurred_at: string;
    }>('SELECT id, goal_id, kind, amount_minor, occurred_at FROM goal_transactions'),
  ]);
  const expenses = expenseRows.map((row) => ({
    id: row.id,
    amountMinor: row.amount_minor,
    occurredAt: row.occurred_at,
  }));
  const incomes = incomeRows.map((row) => ({
    id: row.id,
    amountMinor: row.amount_minor,
    source: row.source,
    occurredAt: row.occurred_at,
  }));
  const goalTransactions = goalTransactionRows.map((row) => ({
    id: row.id,
    goalId: row.goal_id,
    kind: row.kind,
    amountMinor: row.amount_minor,
    occurredAt: row.occurred_at,
  }));

  if (noCycleActive) {
    const summary = calculateNoCycleSummary({
      openingBalanceMinor: preferences.no_cycle_opening_balance_minor,
      expensesThroughId: preferences.no_cycle_expenses_through_id,
      incomesThroughId: preferences.no_cycle_incomes_through_id,
      goalTransactionsThroughId: preferences.no_cycle_goal_transactions_through_id,
      expenses,
      incomes,
      goalTransactions,
    });
    return {
      availableMinor: summary.availableMinor,
      denominatorMinor: Math.max(
        0,
        summary.openingBalanceMinor +
          summary.incomeMinor +
          summary.savingsWithdrawnMinor -
          summary.savingsAllocatedMinor
      ),
      mode: 'no_cycle' as const,
      episodeId: 'no-cycle',
      periodLabel: 'Current balance',
    };
  }

  const start = cycleStart(now, Math.min(28, Math.max(1, preferences.cycle_start_day)));
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const totals = calculateCycleLedgerTotals({
    cycleStartDate: start,
    cycleEndDate: end,
    expenses,
    incomes,
    goalTransactions,
  });
  const summary = calculateBudgetSummary({
    allowanceMinor: preferences.allowance_minor,
    rolloverMinor: preferences.monthly_rollover_minor,
    incomes,
    cycleStartDate: start,
    cycleThroughDate: now,
    expenseMinor: totals.expenseMinor,
    savingsActivityMinor: totals.savingsActivityMinor,
  });
  return {
    availableMinor: summary.availableMinor,
    denominatorMinor: Math.max(0, summary.adjustedCycleBudgetMinor),
    mode: 'monthly_cycle' as const,
    episodeId: `monthly-${localDateKey(start)}`,
    periodLabel: `${start.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} cycle`,
  };
}

async function reconcileMonthlyRollover(db: SQLiteDatabase, now: Date) {
  await db.withTransactionAsync(async () => {
    const stored = await db.getFirstAsync<StoredBudgetPreferences>(
      `SELECT allowance_minor, cycle_start_day, budgeting_mode,
        no_cycle_opening_balance_minor, no_cycle_expenses_through_id,
        no_cycle_incomes_through_id, no_cycle_goal_transactions_through_id,
        monthly_effective_at, monthly_rollover_minor, monthly_rollover_cycle_start
      FROM preferences WHERE id=1`
    );
    if (!stored) throw new Error('Budget preferences could not be loaded.');
    const modeState = getBudgetModeState(
      {
        budgetingMode: stored.budgeting_mode === 'no_cycle' ? 'no_cycle' : 'monthly_cycle',
        monthlyEffectiveAt: stored.monthly_effective_at,
      },
      now
    );
    if (modeState.activeMode === 'no_cycle') return;

    const day = Math.min(28, Math.max(1, stored.cycle_start_day));
    const currentStart = cycleStart(now, day);
    const currentStartKey = localDateKey(currentStart);
    const [expenseRows, incomeRows, goalRows] = await Promise.all([
      db.getAllAsync<{ id: number; amount_minor: number; occurred_at: string }>(
        'SELECT id, amount_minor, occurred_at FROM expenses'
      ),
      db.getAllAsync<{ id: number; amount_minor: number; occurred_at: string }>(
        'SELECT id, amount_minor, occurred_at FROM incomes'
      ),
      db.getAllAsync<{
        id: number;
        kind: 'deposit' | 'withdrawal';
        amount_minor: number;
        occurred_at: string;
      }>('SELECT id, kind, amount_minor, occurred_at FROM goal_transactions'),
    ]);
    const expenses = expenseRows.map((row) => ({
      id: row.id,
      amountMinor: row.amount_minor,
      occurredAt: row.occurred_at,
    }));
    const incomes = incomeRows.map((row) => ({
      id: row.id,
      amountMinor: row.amount_minor,
      occurredAt: row.occurred_at,
    }));
    const goalTransactions = goalRows.map((row) => ({
      id: row.id,
      kind: row.kind,
      amountMinor: row.amount_minor,
      occurredAt: row.occurred_at,
    }));

    const scheduledActivation =
      stored.monthly_effective_at !== null &&
      Number.isFinite(Date.parse(stored.monthly_effective_at)) &&
      Date.parse(stored.monthly_effective_at) <= now.getTime();
    if (scheduledActivation) {
      const noCycleBalance = await calculateStoredAvailableBalance(db, stored, now, true);
      const totals = calculateCycleLedgerTotals({
        cycleStartDate: currentStart,
        cycleEndDate: new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1),
        expenses,
        incomes,
        goalTransactions,
      });
      const rolloverMinor = calculateRolloverForAvailableBalance({
        availableMinor: noCycleBalance.availableMinor,
        cycleTotals: totals,
        allowanceAlreadyIncluded: false,
      });
      await db.runAsync(
        'UPDATE preferences SET monthly_rollover_minor=?, monthly_rollover_cycle_start=?, monthly_effective_at=NULL WHERE id=1',
        rolloverMinor,
        currentStartKey
      );
      return;
    }

    let cycleStartDate = stored.monthly_rollover_cycle_start;
    let rolloverMinor = stored.monthly_rollover_minor;
    if (!cycleStartDate) {
      const earliest = await db.getFirstAsync<{ occurred_at: string | null }>(
        `SELECT occurred_at FROM (
          SELECT occurred_at FROM expenses
          UNION ALL SELECT occurred_at FROM incomes
          UNION ALL SELECT occurred_at FROM goal_transactions
          UNION ALL SELECT created_at AS occurred_at FROM goals
          UNION ALL SELECT created_at AS occurred_at FROM zero_spend_days
        ) WHERE occurred_at IS NOT NULL ORDER BY occurred_at ASC LIMIT 1`
      );
      cycleStartDate = localDateKey(cycleStart(earliest?.occurred_at ?? now, day));
      rolloverMinor = 0;
    }

    const storedStartKey = localDateKey(cycleStart(cycleStartDate, day));
    if (storedStartKey > currentStartKey) {
      cycleStartDate = currentStartKey;
    } else if (storedStartKey < currentStartKey) {
      const advanced = advanceMonthlyRollover({
        rolloverMinor,
        cycleStartDate: storedStartKey,
        targetCycleStartDate: currentStart,
        cycleStartDay: day,
        allowanceMinor: stored.allowance_minor,
        expenses,
        incomes,
        goalTransactions,
      });
      rolloverMinor = advanced.rolloverMinor;
      cycleStartDate = advanced.cycleStartDate;
    } else {
      cycleStartDate = storedStartKey;
    }

    if (
      cycleStartDate !== stored.monthly_rollover_cycle_start ||
      rolloverMinor !== stored.monthly_rollover_minor
    ) {
      await db.runAsync(
        'UPDATE preferences SET monthly_rollover_minor=?, monthly_rollover_cycle_start=? WHERE id=1',
        rolloverMinor,
        cycleStartDate
      );
    }
  });
}

async function readStoredBudgetSnapshot(db: SQLiteDatabase, now = new Date()) {
  const preferences = await db.getFirstAsync<{
    allowance_minor: number;
    cycle_start_day: number;
    budgeting_mode: string;
    no_cycle_opening_balance_minor: number;
    no_cycle_expenses_through_id: number;
    no_cycle_incomes_through_id: number;
    no_cycle_goal_transactions_through_id: number;
    monthly_effective_at: string | null;
    monthly_rollover_minor: number;
    monthly_rollover_cycle_start: string | null;
    currency: string;
  }>(`
    SELECT allowance_minor, cycle_start_day, budgeting_mode,
      no_cycle_opening_balance_minor, no_cycle_expenses_through_id,
      no_cycle_incomes_through_id, no_cycle_goal_transactions_through_id,
      monthly_effective_at, monthly_rollover_minor, monthly_rollover_cycle_start, currency
    FROM preferences WHERE id=1
  `);
  if (!preferences) throw new Error('Budget preferences could not be loaded.');
  const noCycleActive = getBudgetModeState(
    {
      budgetingMode: preferences.budgeting_mode === 'no_cycle' ? 'no_cycle' : 'monthly_cycle',
      monthlyEffectiveAt: preferences.monthly_effective_at,
    },
    now
  ).activeMode === 'no_cycle';
  const calculated = await calculateStoredAvailableBalance(db, preferences, now, noCycleActive);
  return {
    ...calculated,
    mode: noCycleActive ? 'no_cycle' as const : 'monthly_cycle' as const,
    currency: preferences.currency,
  };
}

async function adjustNoCycleOpeningBalance(
  db: SQLiteDatabase,
  transactionId: number,
  kind: 'expense' | 'income',
  amountDeltaMinor: number
) {
  const preferences = await db.getFirstAsync<{
    budgeting_mode: string;
    monthly_effective_at: string | null;
    no_cycle_opening_balance_minor: number;
    no_cycle_expenses_through_id: number;
    no_cycle_incomes_through_id: number;
  }>(`
    SELECT budgeting_mode, monthly_effective_at, no_cycle_opening_balance_minor,
      no_cycle_expenses_through_id, no_cycle_incomes_through_id
    FROM preferences WHERE id=1
  `);
  if (!preferences) return null;
  const now = Date.now();
  const noCycleActive =
    getBudgetModeState(
      { budgetingMode: preferences.budgeting_mode === 'no_cycle' ? 'no_cycle' : 'monthly_cycle', monthlyEffectiveAt: preferences.monthly_effective_at },
      new Date(now)
    ).activeMode === 'no_cycle';
  const throughId = kind === 'expense'
    ? preferences.no_cycle_expenses_through_id
    : preferences.no_cycle_incomes_through_id;
  if (!noCycleActive || transactionId > throughId) return null;

  const openingBalanceMinor = preferences.no_cycle_opening_balance_minor + amountDeltaMinor;
  await db.runAsync(
    'UPDATE preferences SET no_cycle_opening_balance_minor=? WHERE id=1',
    openingBalanceMinor
  );
  return openingBalanceMinor;
}

export async function migrateDatabase(db: SQLiteDatabase) {
  await db.execAsync(
    'PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY NOT NULL, applied_at TEXT NOT NULL);'
  );
  const result = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  if ((result?.user_version ?? 0) < 1) {
    await db.withTransactionAsync(async () => {
      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS preferences (
          id INTEGER PRIMARY KEY CHECK (id = 1),
          name TEXT NOT NULL DEFAULT '',
          currency TEXT NOT NULL DEFAULT 'INR',
          allowance_minor INTEGER NOT NULL DEFAULT 0 CHECK (allowance_minor >= 0),
          cycle_start_day INTEGER NOT NULL DEFAULT 1 CHECK (cycle_start_day BETWEEN 1 AND 28),
          theme_mode TEXT NOT NULL DEFAULT 'system' CHECK (theme_mode IN ('system','light','dark')),
          pacing_mode TEXT NOT NULL DEFAULT 'adaptive' CHECK (pacing_mode IN ('adaptive','fixed')),
          onboarded INTEGER NOT NULL DEFAULT 0
        );
        INSERT OR IGNORE INTO preferences (id) VALUES (1);

        CREATE TABLE IF NOT EXISTS expenses (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          amount_minor INTEGER NOT NULL CHECK (amount_minor > 0),
          title TEXT NOT NULL,
          category TEXT NOT NULL,
          occurred_at TEXT NOT NULL,
          reflection TEXT,
          note TEXT,
          created_at TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS expenses_occurred_idx ON expenses(occurred_at);

        CREATE TABLE IF NOT EXISTS goals (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          name TEXT NOT NULL,
          target_minor INTEGER NOT NULL CHECK (target_minor > 0),
          saved_minor INTEGER NOT NULL DEFAULT 0 CHECK (saved_minor >= 0),
          created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS category_budgets (
          category TEXT PRIMARY KEY NOT NULL,
          amount_minor INTEGER NOT NULL CHECK (amount_minor >= 0)
        );

        INSERT OR IGNORE INTO schema_migrations (version, applied_at) VALUES (1, datetime('now'));
        PRAGMA user_version = 1;
      `);
    });
  }

  const v2Result = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  if ((v2Result?.user_version ?? 0) < 2) {
    await db.withTransactionAsync(async () => {
      try {
        await db.execAsync("ALTER TABLE preferences ADD COLUMN pacing_mode TEXT NOT NULL DEFAULT 'adaptive'");
      } catch {
        // column may already be created in new db
      }
      await db.execAsync("INSERT OR IGNORE INTO schema_migrations (version, applied_at) VALUES (2, datetime('now')); PRAGMA user_version = 2;");
    });
  }

  const v3Result = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  if ((v3Result?.user_version ?? 0) < 3) {
    await db.withTransactionAsync(async () => {
      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS incomes (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          amount_minor INTEGER NOT NULL CHECK (amount_minor > 0),
          title TEXT NOT NULL,
          source TEXT NOT NULL DEFAULT 'Other',
          occurred_at TEXT NOT NULL,
          note TEXT,
          created_at TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS incomes_occurred_idx ON incomes(occurred_at);
        INSERT OR IGNORE INTO schema_migrations (version, applied_at) VALUES (3, datetime('now'));
        PRAGMA user_version = 3;
      `);
    });
  }

  const v4Result = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  if ((v4Result?.user_version ?? 0) < 4) {
    await db.withTransactionAsync(async () => {
      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS zero_spend_days (
          date_key TEXT PRIMARY KEY NOT NULL,
          created_at TEXT NOT NULL
        );
        INSERT OR IGNORE INTO schema_migrations (version, applied_at) VALUES (4, datetime('now'));
        PRAGMA user_version = 4;
      `);
    });
  }

  const v5Result = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  if ((v5Result?.user_version ?? 0) < 5) {
    await db.withTransactionAsync(async () => {
      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS goal_transactions (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          goal_id INTEGER NOT NULL,
          kind TEXT NOT NULL CHECK (kind IN ('deposit', 'withdrawal')),
          amount_minor INTEGER NOT NULL CHECK (amount_minor > 0),
          occurred_at TEXT NOT NULL,
          note TEXT,
          created_at TEXT NOT NULL,
          FOREIGN KEY(goal_id) REFERENCES goals(id) ON DELETE CASCADE
        );
        CREATE INDEX IF NOT EXISTS goal_transactions_goal_idx ON goal_transactions(goal_id, occurred_at);
        INSERT OR IGNORE INTO schema_migrations (version, applied_at) VALUES (5, datetime('now'));
        PRAGMA user_version = 5;
      `);
    });
  }

  const v6Result = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  if ((v6Result?.user_version ?? 0) < 6) {
    await db.withTransactionAsync(async () => {
      try {
        await db.execAsync('ALTER TABLE goals ADD COLUMN deleted_at TEXT');
      } catch {
        // already present on newer databases
      }
      await db.execAsync(`
        UPDATE goals SET deleted_at = NULL WHERE deleted_at IS NULL;
        INSERT OR IGNORE INTO schema_migrations (version, applied_at) VALUES (6, datetime('now'));
        PRAGMA user_version = 6;
      `);
    });
  }

  const v7Result = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  if ((v7Result?.user_version ?? 0) < 7) {
    await db.withTransactionAsync(async () => {
      const goals = await db.getAllAsync<{
        id: number;
        saved_minor: number;
        target_minor: number;
        ledger_balance: number;
        transaction_count: number;
      }>(`
        SELECT
          g.id,
          g.saved_minor,
          g.target_minor,
          COALESCE(SUM(CASE WHEN t.kind = 'deposit' THEN t.amount_minor ELSE -t.amount_minor END), 0) AS ledger_balance,
          COUNT(t.id) AS transaction_count
        FROM goals g
        LEFT JOIN goal_transactions t ON t.goal_id = g.id
        GROUP BY g.id
      `);
      const reconciledAt = new Date().toISOString();
      for (const goal of goals) {
        const difference = goal.saved_minor - goal.ledger_balance;
        if (difference === 0) continue;
        if (!Number.isSafeInteger(goal.saved_minor) || goal.saved_minor < 0 || goal.saved_minor > goal.target_minor) {
          throw new Error('A saved goal balance is invalid; the database migration was not applied.');
        }
        await db.runAsync(
          'INSERT INTO goal_transactions (goal_id, kind, amount_minor, occurred_at, note, created_at) VALUES (?, ?, ?, ?, ?, ?)',
          goal.id,
          difference > 0 ? 'deposit' : 'withdrawal',
          Math.abs(difference),
          reconciledAt,
          goal.transaction_count === 0
            ? 'Opening balance carried forward during ledger migration'
            : 'Balance reconciliation adjustment during ledger migration',
          reconciledAt
        );
      }
      const invalidGoal = await db.getFirstAsync<{ id: number }>(`
        SELECT g.id
        FROM goals g
        LEFT JOIN goal_transactions t ON t.goal_id = g.id
        GROUP BY g.id
        HAVING g.saved_minor != COALESCE(SUM(CASE WHEN t.kind = 'deposit' THEN t.amount_minor ELSE -t.amount_minor END), 0)
          OR g.saved_minor > g.target_minor
        LIMIT 1
      `);
      if (invalidGoal) {
        throw new Error('A savings ledger could not be reconciled; the database migration was not applied.');
      }
      await db.execAsync(`
        INSERT OR IGNORE INTO schema_migrations (version, applied_at) VALUES (7, datetime('now'));
        PRAGMA user_version = 7;
      `);
    });
  }

  const v8Result = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  if ((v8Result?.user_version ?? 0) < 8) {
    await db.withTransactionAsync(async () => {
      try {
        await db.execAsync('ALTER TABLE goal_transactions ADD COLUMN goal_name_snapshot TEXT');
      } catch {
        // already present on newer databases
      }
      try {
        await db.execAsync("ALTER TABLE goal_transactions ADD COLUMN operation_type TEXT CHECK(operation_type IN ('Added Savings','Withdrawal','Deleted Goal Withdrawal'))");
      } catch {
        // already present on newer databases
      }
      await db.execAsync(`
        UPDATE goal_transactions
        SET operation_type =
          CASE
            WHEN kind = 'deposit' THEN 'Added Savings'
            WHEN note LIKE 'Withdrawn from deleted %' THEN 'Deleted Goal Withdrawal'
            ELSE 'Withdrawal'
          END
        WHERE operation_type IS NULL;
        UPDATE goal_transactions
        SET goal_name_snapshot = (
          SELECT name FROM goals WHERE goals.id = goal_transactions.goal_id
        )
        WHERE goal_name_snapshot IS NULL;
        INSERT OR IGNORE INTO schema_migrations (version, applied_at) VALUES (8, datetime('now'));
        PRAGMA user_version = 8;
      `);
    });
  }

  const v9Result = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  if ((v9Result?.user_version ?? 0) < 9) {
    await db.withTransactionAsync(async () => {
      const columns = await db.getAllAsync<{ name: string }>('PRAGMA table_info(preferences)');
      const names = new Set(columns.map((column) => column.name));
      if (!names.has('budgeting_mode')) {
        await db.execAsync("ALTER TABLE preferences ADD COLUMN budgeting_mode TEXT NOT NULL DEFAULT 'monthly_cycle' CHECK (budgeting_mode IN ('monthly_cycle','no_cycle'))");
      }
      if (!names.has('no_cycle_opening_balance_minor')) {
        await db.execAsync('ALTER TABLE preferences ADD COLUMN no_cycle_opening_balance_minor INTEGER NOT NULL DEFAULT 0');
      }
      if (!names.has('no_cycle_expenses_through_id')) {
        await db.execAsync('ALTER TABLE preferences ADD COLUMN no_cycle_expenses_through_id INTEGER NOT NULL DEFAULT 0');
      }
      if (!names.has('no_cycle_incomes_through_id')) {
        await db.execAsync('ALTER TABLE preferences ADD COLUMN no_cycle_incomes_through_id INTEGER NOT NULL DEFAULT 0');
      }
      if (!names.has('no_cycle_goal_transactions_through_id')) {
        await db.execAsync('ALTER TABLE preferences ADD COLUMN no_cycle_goal_transactions_through_id INTEGER NOT NULL DEFAULT 0');
      }
      if (!names.has('monthly_effective_at')) {
        await db.execAsync('ALTER TABLE preferences ADD COLUMN monthly_effective_at TEXT');
      }
      await db.execAsync(`
        INSERT OR IGNORE INTO schema_migrations (version, applied_at) VALUES (9, datetime('now'));
        PRAGMA user_version = 9;
      `);
    });
  }

  const v10Result = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  if ((v10Result?.user_version ?? 0) < 10) {
    await db.withTransactionAsync(async () => {
      const [expenseTitles, incomeTitles] = await Promise.all([
        db.getAllAsync<{ id: number; title: string | null }>('SELECT id, title FROM expenses'),
        db.getAllAsync<{ id: number; title: string | null }>('SELECT id, title FROM incomes'),
      ]);
      for (const expense of expenseTitles) {
        if (typeof expense.title !== 'string' || expense.title.trim().length === 0) {
          await db.runAsync('UPDATE expenses SET title=? WHERE id=?', 'Unspecified Expense', expense.id);
        }
      }
      for (const income of incomeTitles) {
        if (typeof income.title !== 'string' || income.title.trim().length === 0) {
          await db.runAsync('UPDATE incomes SET title=? WHERE id=?', 'Unspecified Income', income.id);
        }
      }
      await db.execAsync(`
        INSERT OR IGNORE INTO schema_migrations (version, applied_at) VALUES (10, datetime('now'));
        PRAGMA user_version = 10;
      `);
    });
  }

  const v11Result = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  if ((v11Result?.user_version ?? 0) < 11) {
    await db.withTransactionAsync(async () => {
      const columns = await db.getAllAsync<{ name: string }>('PRAGMA table_info(preferences)');
      const names = new Set(columns.map((column) => column.name));
      const alertColumns: [string, string][] = [
        ['budget_notifications_enabled', 'INTEGER NOT NULL DEFAULT 1'],
        ['in_app_budget_alerts_enabled', 'INTEGER NOT NULL DEFAULT 1'],
        ['daily_check_in_enabled', 'INTEGER NOT NULL DEFAULT 0'],
        ['daily_check_in_hour', 'INTEGER NOT NULL DEFAULT 20'],
        ['daily_check_in_minute', 'INTEGER NOT NULL DEFAULT 0'],
        ['no_cycle_alert_episode', 'INTEGER NOT NULL DEFAULT 0'],
      ];
      for (const [name, definition] of alertColumns) {
        if (!names.has(name)) {
          await db.execAsync(`ALTER TABLE preferences ADD COLUMN ${name} ${definition}`);
        }
      }
      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS budget_alert_events (
          episode_id TEXT NOT NULL,
          threshold TEXT NOT NULL,
          detected_at TEXT NOT NULL,
          presented_at TEXT,
          dismissed_at TEXT,
          notification_sent_at TEXT,
          PRIMARY KEY (episode_id, threshold)
        );
        CREATE TABLE IF NOT EXISTS budget_alert_queue (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          episode_id TEXT NOT NULL,
          threshold TEXT NOT NULL,
          balance_minor INTEGER NOT NULL,
          currency TEXT NOT NULL,
          mode TEXT NOT NULL,
          period_label TEXT NOT NULL,
          detected_at TEXT NOT NULL,
          UNIQUE(episode_id, threshold)
        );
        INSERT OR IGNORE INTO schema_migrations (version, applied_at) VALUES (11, datetime('now'));
        PRAGMA user_version = 11;
      `);
    });
  }

  const v12Result = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  if ((v12Result?.user_version ?? 0) < 12) {
    await db.withTransactionAsync(async () => {
      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS budget_alert_monitor (
          id INTEGER PRIMARY KEY CHECK (id = 1),
          mode TEXT NOT NULL,
          episode_id TEXT NOT NULL,
          is_exhausted INTEGER NOT NULL CHECK (is_exhausted IN (0, 1)),
          event_sequence INTEGER NOT NULL DEFAULT 0,
          last_balance_minor INTEGER NOT NULL,
          updated_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS budget_alert_events_v2 (
          event_id TEXT PRIMARY KEY NOT NULL,
          mode TEXT NOT NULL,
          episode_id TEXT NOT NULL,
          threshold TEXT NOT NULL,
          balance_minor INTEGER NOT NULL,
          currency TEXT NOT NULL,
          period_label TEXT NOT NULL,
          detected_at TEXT NOT NULL,
          presented_at TEXT,
          dismissed_at TEXT,
          notification_sent_at TEXT
        );
        INSERT OR IGNORE INTO schema_migrations (version, applied_at) VALUES (12, datetime('now'));
        PRAGMA user_version = 12;
      `);
    });
  }

  const v13Result = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  if ((v13Result?.user_version ?? 0) < 13) {
    await db.withTransactionAsync(async () => {
      const columns = await db.getAllAsync<{ name: string }>('PRAGMA table_info(preferences)');
      const names = new Set(columns.map((column) => column.name));
      const addedTutorialStatus = !names.has('tutorial_status');
      if (addedTutorialStatus) {
        await db.execAsync(
          "ALTER TABLE preferences ADD COLUMN tutorial_status TEXT NOT NULL DEFAULT 'not_started' CHECK (tutorial_status IN ('not_started','in_progress','completed','skipped'))"
        );
        await db.runAsync(
          "UPDATE preferences SET tutorial_status='completed' WHERE onboarded=1"
        );
      }
      if (!names.has('tutorial_step')) {
        await db.execAsync(
          `ALTER TABLE preferences ADD COLUMN tutorial_step INTEGER NOT NULL DEFAULT 1 CHECK (tutorial_step BETWEEN 1 AND ${TUTORIAL_STEPS.length})`
        );
      }
      await db.execAsync(`
        INSERT OR IGNORE INTO schema_migrations (version, applied_at) VALUES (13, datetime('now'));
        PRAGMA user_version = 13;
      `);
    });
  }

  const v14Result = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  if ((v14Result?.user_version ?? 0) < 14) {
    await db.withTransactionAsync(async () => {
      const columns = await db.getAllAsync<{ name: string }>('PRAGMA table_info(preferences)');
      const names = new Set(columns.map((column) => column.name));
      if (!names.has('monthly_rollover_minor')) {
        await db.execAsync('ALTER TABLE preferences ADD COLUMN monthly_rollover_minor INTEGER NOT NULL DEFAULT 0');
      }
      if (!names.has('monthly_rollover_cycle_start')) {
        await db.execAsync('ALTER TABLE preferences ADD COLUMN monthly_rollover_cycle_start TEXT');
      }
      await db.execAsync(`
        INSERT OR IGNORE INTO schema_migrations (version, applied_at) VALUES (14, datetime('now'));
        PRAGMA user_version = 14;
      `);
    });
  }

  const v15Result = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  if ((v15Result?.user_version ?? 0) < 15) {
    await db.withTransactionAsync(async () => {
      const columns = await db.getAllAsync<{ name: string }>('PRAGMA table_info(preferences)');
      const names = new Set(columns.map((column) => column.name));
      const columnsToAdd: [string, string][] = [
        ['sound_effects_enabled', 'INTEGER NOT NULL DEFAULT 1'],
        ['sound_volume', 'REAL NOT NULL DEFAULT 0.6'],
        ['haptics_enabled', 'INTEGER NOT NULL DEFAULT 1'],
        ['animation_mode', "TEXT NOT NULL DEFAULT 'full' CHECK (animation_mode IN ('full','reduced','off'))"],
        ['celebrations_enabled', 'INTEGER NOT NULL DEFAULT 1'],
        ['tutorial_version', 'INTEGER NOT NULL DEFAULT 2'],
      ];
      for (const [name, definition] of columnsToAdd) {
        if (!names.has(name)) {
          await db.execAsync(`ALTER TABLE preferences ADD COLUMN ${name} ${definition}`);
        }
      }
      await db.execAsync(`
        UPDATE preferences
        SET tutorial_step=CASE WHEN tutorial_status='in_progress' THEN 1 ELSE tutorial_step END,
            tutorial_version=2
        WHERE id=1;
        INSERT OR IGNORE INTO schema_migrations (version, applied_at) VALUES (15, datetime('now'));
        PRAGMA user_version = 15;
      `);
    });
  }

  const v16Result = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  if ((v16Result?.user_version ?? 0) < 16) {
    await db.withTransactionAsync(async () => {
      const columns = await db.getAllAsync<{ name: string }>('PRAGMA table_info(preferences)');
      const names = new Set(columns.map((column) => column.name));
      if (!names.has('visual_style')) {
        await db.execAsync(
          "ALTER TABLE preferences ADD COLUMN visual_style TEXT NOT NULL DEFAULT 'original' CHECK (visual_style IN ('original','glass'))"
        );
      }
      await db.execAsync(`
        UPDATE preferences SET visual_style='original' WHERE visual_style IS NULL;
        INSERT OR IGNORE INTO schema_migrations (version, applied_at) VALUES (16, datetime('now'));
        PRAGMA user_version = 16;
      `);
    });
  }

  const v17Result = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  if ((v17Result?.user_version ?? 0) < 17) {
    await db.withTransactionAsync(async () => {
      const columns = await db.getAllAsync<{ name: string }>('PRAGMA table_info(preferences)');
      const names = new Set(columns.map((column) => column.name));
      if (!names.has('profile_avatar_id')) {
        await db.execAsync("ALTER TABLE preferences ADD COLUMN profile_avatar_id TEXT NOT NULL DEFAULT 'fern'");
      }
      await db.execAsync(`
        UPDATE preferences
        SET profile_avatar_id='fern'
        WHERE profile_avatar_id IS NULL
          OR profile_avatar_id NOT IN ('fern','sunny','river','berry','peach','midnight','photo');
        INSERT OR IGNORE INTO schema_migrations (version, applied_at) VALUES (17, datetime('now'));
        PRAGMA user_version = 17;
      `);
    });
  }

  const v18Result = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  if ((v18Result?.user_version ?? 0) < 18) {
    await db.withTransactionAsync(async () => {
      const columns = await db.getAllAsync<{ name: string }>('PRAGMA table_info(preferences)');
      const names = new Set(columns.map((column) => column.name));
      if (!names.has('profile_picture_mode')) {
        await db.execAsync("ALTER TABLE preferences ADD COLUMN profile_picture_mode TEXT NOT NULL DEFAULT 'default'");
      }
      if (!names.has('profile_builtin_avatar_id')) {
        await db.execAsync('ALTER TABLE preferences ADD COLUMN profile_builtin_avatar_id TEXT');
      }
      if (!names.has('profile_photo_uri')) {
        await db.execAsync('ALTER TABLE preferences ADD COLUMN profile_photo_uri TEXT');
      }
      await db.execAsync(`
        UPDATE preferences
        SET profile_picture_mode=CASE
              WHEN profile_avatar_id='photo' THEN 'custom'
              WHEN profile_avatar_id IN ('sunny','river','berry','peach','midnight') THEN 'builtin'
              ELSE 'default'
            END,
            profile_builtin_avatar_id=CASE
              WHEN profile_avatar_id IN ('sunny','river','berry','peach','midnight') THEN profile_avatar_id
              ELSE NULL
            END,
            profile_photo_uri=NULL
        WHERE id=1;
        INSERT OR IGNORE INTO schema_migrations (version, applied_at) VALUES (18, datetime('now'));
        PRAGMA user_version = 18;
      `);
    });
  }
}

export type ExpenseInput = Omit<Expense, 'id'>;
export type IncomeInput = Omit<Income, 'id'>;

type Store = {
  ready: boolean;
  error: string | null;
  retry: () => Promise<void>;
  preferences: Preferences;
  expenses: Expense[];
  incomes: Income[];
  goals: Goal[];
  goalRecords: Goal[];
  goalTransactions: GoalTransaction[];
  budgets: Record<string, number>;
  zeroSpendDays: string[];
  tutorialMode: boolean;
  savePreferences: (p: Partial<Preferences>) => Promise<void>;
  startTutorial: (sequence?: TutorialSequence, resume?: boolean) => Promise<void>;
  setTutorialStep: (step: number) => Promise<void>;
  finishTutorial: (status: Extract<TutorialStatus, 'completed' | 'skipped'>) => Promise<void>;
  addExpense: (e: ExpenseInput) => Promise<void>;
  updateExpense: (e: Expense) => Promise<void>;
  removeExpense: (id: number) => Promise<void>;
  addIncome: (e: IncomeInput) => Promise<void>;
  updateIncome: (e: Income) => Promise<void>;
  removeIncome: (id: number) => Promise<void>;
  saveGoal: (name: string, targetMinor: number) => Promise<void>;
  updateGoal: (id: number, name: string, targetMinor: number) => Promise<void>;
  addToGoal: (id: number, amountMinor: number) => Promise<void>;
  withdrawFromGoal: (id: number, amountMinor: number) => Promise<void>;
  removeGoal: (id: number) => Promise<void>;
  saveBudget: (category: string, amountMinor: number) => Promise<void>;
  logZeroSpendDay: (dateKey: string) => Promise<void>;
  removeZeroSpendDay: (dateKey: string) => Promise<void>;
  resetAllData: () => Promise<void>;
  restoreBackup: (backup: string | Record<string, unknown>) => Promise<void>;
  budgetAlert: BudgetAlert | null;
  markBudgetAlertPresented: (eventId: string) => Promise<void>;
  dismissBudgetAlert: () => Promise<void>;
};

export type BudgetAlert = {
  eventId: string;
  episodeId: string;
  threshold: 'low' | 'critical' | 'exhausted';
  balanceMinor: number;
  currency: string;
  mode: 'Monthly Cycle' | 'No Fixed Cycle';
  periodLabel: string;
};

type StoredBudgetSnapshot = Awaited<ReturnType<typeof readStoredBudgetSnapshot>>;

const StoreContext = createContext<Store | null>(null);

export function DatabaseProvider({ children }: { children: React.ReactNode }) {
  return (
    <SQLiteProvider databaseName="pocketpal.db" onInit={migrateDatabase} useSuspense>
      <FinanceProvider>{children}</FinanceProvider>
    </SQLiteProvider>
  );
}

function FinanceProvider({ children }: { children: React.ReactNode }) {
  const db = useSQLiteContext();
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preferences, setPreferences] = useState(DEFAULT_PREFERENCES);
  const profilePictureRef = useRef<ProfilePictureSelection>(DEFAULT_PREFERENCES.profilePicture);
  const profilePictureRevisionRef = useRef(0);
  const pendingProfilePictureWritesRef = useRef(0);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [incomes, setIncomes] = useState<Income[]>([]);
  const [goals, setGoals] = useState<Goal[]>([]);
  const [goalRecords, setGoalRecords] = useState<Goal[]>([]);
  const [goalTransactions, setGoalTransactions] = useState<GoalTransaction[]>([]);
  const goalOperationLocks = useRef(new Set<number>());
  const incomeDeleteLocks = useRef(new Set<number>());
  const [budgets, setBudgets] = useState<Record<string, number>>({});
  const [zeroSpendDays, setZeroSpendDays] = useState<string[]>([]);
  const [budgetAlert, setBudgetAlert] = useState<BudgetAlert | null>(null);
  const restoreInProgressRef = useRef(false);
  const budgetMutationQueueRef = useRef<Promise<void>>(Promise.resolve());
  const [tutorialMode, setTutorialMode] = useState(false);
  const tutorialDemoRef = useRef(createTutorialDemoState());
  const tutorialOriginalThemeRef = useRef<Preferences['themeMode']>('system');
  const tutorialOriginalPreferencesRef = useRef<Preferences | null>(null);
  const tutorialOriginalDataRef = useRef<{
    expenses: Expense[];
    incomes: Income[];
    goals: Goal[];
    goalRecords: Goal[];
    goalTransactions: GoalTransaction[];
    budgets: Record<string, number>;
    zeroSpendDays: string[];
  } | null>(null);

  const refresh = useCallback(async () => {
    const profilePictureRevisionAtStart = profilePictureRevisionRef.current;
    const pendingProfilePictureWriteAtStart = pendingProfilePictureWritesRef.current > 0;
    try {
      await reconcileMonthlyRollover(db, new Date());
      const [pref, rows, incomeRows, goalRows, goalTxRows, budgetRows, zeroRows] = await Promise.all([
        db.getFirstAsync<{
          name: string;
          currency: string;
          allowance_minor: number;
          cycle_start_day: number;
          budgeting_mode: string;
          no_cycle_opening_balance_minor: number;
          no_cycle_expenses_through_id: number;
          no_cycle_incomes_through_id: number;
          no_cycle_goal_transactions_through_id: number;
          monthly_effective_at: string | null;
          theme_mode: 'system' | 'light' | 'dark';
          pacing_mode?: 'adaptive' | 'fixed';
          onboarded: number;
          tutorial_status?: string;
          tutorial_step?: number;
          budget_notifications_enabled?: number;
          in_app_budget_alerts_enabled?: number;
          daily_check_in_enabled?: number;
          daily_check_in_hour?: number;
          daily_check_in_minute?: number;
          monthly_rollover_minor: number;
          monthly_rollover_cycle_start: string | null;
          sound_effects_enabled?: number;
          sound_volume?: number;
          haptics_enabled?: number;
          animation_mode?: string;
          celebrations_enabled?: number;
          tutorial_version?: number;
          visual_style?: 'original' | 'glass';
          profile_avatar_id?: string;
          profile_picture_mode?: string;
          profile_builtin_avatar_id?: string | null;
          profile_photo_uri?: string | null;
        }>('SELECT * FROM preferences WHERE id = 1'),
        db.getAllAsync<{
          id: number;
          amount_minor: number;
          title: string;
          category: Category;
          occurred_at: string;
          reflection: Reflection | null;
          note: string | null;
        }>('SELECT id, amount_minor, title, category, occurred_at, reflection, note FROM expenses ORDER BY occurred_at DESC, id DESC'),
        db.getAllAsync<{
          id: number;
          amount_minor: number;
          title: string;
          source: string;
          occurred_at: string;
          note: string | null;
        }>('SELECT id, amount_minor, title, source, occurred_at, note FROM incomes ORDER BY occurred_at DESC, id DESC'),
        db.getAllAsync<{
          id: number;
          name: string;
          target_minor: number;
          saved_minor: number;
          created_at: string;
          deleted_at: string | null;
        }>('SELECT id, name, target_minor, saved_minor, created_at, deleted_at FROM goals ORDER BY created_at DESC, id DESC'),
        db.getAllAsync<{
          id: number;
          goal_id: number;
          kind: 'deposit' | 'withdrawal';
          amount_minor: number;
          occurred_at: string;
          note: string | null;
          goal_name_snapshot: string | null;
          operation_type: 'Added Savings' | 'Withdrawal' | 'Deleted Goal Withdrawal' | null;
        }>('SELECT id, goal_id, kind, amount_minor, occurred_at, note, goal_name_snapshot, operation_type FROM goal_transactions ORDER BY occurred_at DESC, id DESC'),
        db.getAllAsync<{ category: string; amount_minor: number }>('SELECT category, amount_minor FROM category_budgets'),
        db.getAllAsync<{ date_key: string; created_at: string }>('SELECT date_key, created_at FROM zero_spend_days ORDER BY date_key DESC'),
      ]);

      if (pref) {
        const legacyPhotoUri = pref.profile_avatar_id === 'photo' ? getLegacyProfilePhotoUri() : null;
        const hydratedProfilePicture = normalizeProfilePicture(
          pref.profile_picture_mode,
          pref.profile_builtin_avatar_id,
          pref.profile_photo_uri,
          pref.profile_avatar_id,
          legacyPhotoUri,
        );
        if (
          pref.profile_picture_mode === undefined ||
          (pref.profile_picture_mode === 'custom' && !pref.profile_photo_uri && legacyPhotoUri)
        ) {
          const storedSelection = getProfilePicturePersistence(hydratedProfilePicture);
          await db.runAsync(
            `UPDATE preferences SET profile_picture_mode=?, profile_builtin_avatar_id=?, profile_photo_uri=? WHERE id=1`,
            storedSelection.mode,
            storedSelection.avatarId,
            storedSelection.photoUri,
          );
          if (hydratedProfilePicture.mode === 'custom' && legacyPhotoUri) {
            finalizeLegacyProfilePhotoMigration();
          }
        }
        setPreferences(() => {
          const preserveNewerSelection =
            pendingProfilePictureWriteAtStart ||
            profilePictureRevisionRef.current !== profilePictureRevisionAtStart ||
            pendingProfilePictureWritesRef.current > 0;
          const next: Preferences = {
          name: pref.name,
          currency: pref.currency,
          allowanceMinor: pref.allowance_minor,
          cycleStartDay: Math.min(28, Math.max(1, pref.cycle_start_day)),
          budgetingMode: pref.budgeting_mode === 'no_cycle' ? 'no_cycle' : 'monthly_cycle',
          noCycleOpeningBalanceMinor: pref.no_cycle_opening_balance_minor,
          noCycleExpensesThroughId: pref.no_cycle_expenses_through_id,
          noCycleIncomesThroughId: pref.no_cycle_incomes_through_id,
          noCycleGoalTransactionsThroughId: pref.no_cycle_goal_transactions_through_id,
          monthlyEffectiveAt: pref.monthly_effective_at,
          themeMode: pref.theme_mode,
          pacingMode: pref.pacing_mode === 'fixed' ? 'fixed' : 'adaptive',
          onboarded: Boolean(pref.onboarded),
          tutorialStatus:
            pref.tutorial_status === 'in_progress' ||
            pref.tutorial_status === 'completed' ||
            pref.tutorial_status === 'skipped'
              ? pref.tutorial_status
              : 'not_started',
          tutorialStep: Math.min(TUTORIAL_STEPS.length, Math.max(1, Number(pref.tutorial_step) || 1)),
          budgetNotificationsEnabled: pref.budget_notifications_enabled !== 0,
          inAppBudgetAlertsEnabled: pref.in_app_budget_alerts_enabled !== 0,
          dailyCheckInEnabled: Boolean(pref.daily_check_in_enabled),
          dailyCheckInHour: Math.min(23, Math.max(0, Number(pref.daily_check_in_hour ?? 20))),
          dailyCheckInMinute: Math.min(59, Math.max(0, Number(pref.daily_check_in_minute ?? 0))),
          monthlyRolloverMinor: pref.monthly_rollover_minor,
          monthlyRolloverCycleStart: pref.monthly_rollover_cycle_start,
          tutorialVersion: pref.tutorial_version === 3 ? 3 : pref.tutorial_version === 2 ? 2 : 1,
          soundEffectsEnabled: pref.sound_effects_enabled !== 0,
          soundVolume: Math.min(1, Math.max(0, Number(pref.sound_volume ?? 0.6))),
          hapticsEnabled: pref.haptics_enabled !== 0,
          animationMode:
            pref.animation_mode === 'reduced' || pref.animation_mode === 'off'
              ? pref.animation_mode
              : 'full',
          celebrationsEnabled: pref.celebrations_enabled !== 0,
          visualStyle: pref.visual_style === 'glass' ? 'glass' : 'original',
          profilePicture: resolveHydratedProfilePicture(
            profilePictureRef.current,
            hydratedProfilePicture,
            preserveNewerSelection,
          ),
          };
          profilePictureRef.current = next.profilePicture;
          return next;
        });
      }
      setExpenses(
        rows.map((r) => ({
          id: r.id,
          amountMinor: r.amount_minor,
          title: normalizeTransactionDescription(r.title, 'Unspecified Expense'),
          category: r.category,
          occurredAt: r.occurred_at,
          reflection: r.reflection,
          note: r.note,
        }))
      );
      setIncomes(
        incomeRows.map((r) => ({
          id: r.id,
          amountMinor: r.amount_minor,
          title: normalizeTransactionDescription(r.title, 'Unspecified Income'),
          source: r.source,
          occurredAt: r.occurred_at,
          note: r.note,
        }))
      );
      const loadedGoalTransactions = goalTxRows.map((r) => ({
        id: r.id,
        goalId: r.goal_id,
        kind: r.kind,
        amountMinor: r.amount_minor,
        occurredAt: r.occurred_at,
        note: r.note,
        goalNameSnapshot: r.goal_name_snapshot,
        operationType: r.operation_type,
      }));
      const loadedGoals = goalRows.map((r) => ({
          id: r.id,
          name: r.name,
          targetMinor: r.target_minor,
          savedMinor: r.saved_minor,
          createdAt: r.created_at,
          deletedAt: r.deleted_at,
        }));
      const ledgerBalances = reconcileGoalBalances(loadedGoals, loadedGoalTransactions);
      const reconciledGoals = loadedGoals.map((goal) => ({
        ...goal,
        savedMinor: ledgerBalances[goal.id] ?? 0,
      }));
      setGoalRecords(reconciledGoals);
      setGoals(reconciledGoals.filter((goal) => goal.deletedAt === null));
      setGoalTransactions(loadedGoalTransactions);
      setBudgets(Object.fromEntries(budgetRows.map((r) => [r.category, r.amount_minor])));
      setZeroSpendDays(zeroRows.map((r) => r.date_key).sort((a, b) => b.localeCompare(a)));
      setError(null);
      setReady(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Saved data could not be loaded.');
      setReady(true);
    }
  }, [db]);

  useEffect(() => {
    void refresh().catch((err) => {
      setError(err instanceof Error ? err.message : 'Database error');
      setReady(true);
    });
  }, [refresh]);

  useEffect(() => {
    if (!ready || tutorialMode) return;
    const resetAt = nextCycleStart(new Date(), preferences.cycleStartDay);
    const timeout = setTimeout(() => {
      void refresh().catch((refreshError) => {
        setError(refreshError instanceof Error ? refreshError.message : 'Saved data could not be refreshed.');
      });
    }, Math.max(1, resetAt.getTime() - Date.now() + 1000));
    return () => clearTimeout(timeout);
  }, [ready, tutorialMode, preferences.cycleStartDay, refresh]);

  const loadNextBudgetAlert = useCallback(async (snapshot?: StoredBudgetSnapshot) => {
    const current = snapshot ?? await readStoredBudgetSnapshot(db);
    const pending = await db.getAllAsync<{
      event_id: string;
      mode: 'monthly_cycle' | 'no_cycle';
      episode_id: string;
      threshold: 'low' | 'critical' | 'exhausted';
      currency: string;
      period_label: string;
    }>(`
      SELECT event_id, mode, episode_id, threshold, currency, period_label
      FROM budget_alert_events_v2
      WHERE presented_at IS NULL
      ORDER BY CASE threshold
        WHEN 'exhausted' THEN 3
        WHEN 'critical' THEN 2
        ELSE 1
      END DESC, detected_at ASC
    `);
    const severityRank = { low: 1, critical: 2, exhausted: 3 };
    for (const event of pending) {
      const currentSeverity =
        current.availableMinor <= 0
          ? 'exhausted'
          : current.denominatorMinor > 0 && current.availableMinor * 10 <= current.denominatorMinor
          ? 'critical'
          : current.denominatorMinor > 0 && current.availableMinor * 5 <= current.denominatorMinor
          ? 'low'
          : null;
      if (
        event.mode !== current.mode ||
        event.episode_id !== current.episodeId ||
        !currentSeverity ||
        severityRank[currentSeverity] < severityRank[event.threshold]
      ) {
        await db.runAsync(
          'UPDATE budget_alert_events_v2 SET presented_at=?, dismissed_at=? WHERE event_id=? AND presented_at IS NULL',
          new Date().toISOString(),
          new Date().toISOString(),
          event.event_id
        );
        continue;
      }
      setBudgetAlert({
        eventId: event.event_id,
        episodeId: event.episode_id,
        threshold: event.threshold,
        balanceMinor: current.availableMinor,
        currency: event.currency,
        mode: current.mode === 'no_cycle' ? 'No Fixed Cycle' : 'Monthly Cycle',
        periodLabel: event.period_label,
      });
      return;
    }
    setBudgetAlert(null);
  }, [db]);

  const reconcileBudgetAlertQueue = useCallback(async (snapshot: StoredBudgetSnapshot) => {
    if (budgetAlert) {
      const currentSeverity =
        snapshot.availableMinor <= 0
          ? 'exhausted'
          : snapshot.denominatorMinor > 0 && snapshot.availableMinor * 10 <= snapshot.denominatorMinor
          ? 'critical'
          : snapshot.denominatorMinor > 0 && snapshot.availableMinor * 5 <= snapshot.denominatorMinor
          ? 'low'
          : null;
      const severityRank = { low: 1, critical: 2, exhausted: 3 };
      if (
        snapshot.mode === (budgetAlert.mode === 'No Fixed Cycle' ? 'no_cycle' : 'monthly_cycle') &&
        snapshot.episodeId === budgetAlert.episodeId &&
        currentSeverity &&
        severityRank[currentSeverity] >= severityRank[budgetAlert.threshold]
      ) {
        setBudgetAlert((current) => current ? { ...current, balanceMinor: snapshot.availableMinor } : current);
        return;
      }
      const staleAt = new Date().toISOString();
      await db.runAsync(
        'UPDATE budget_alert_events_v2 SET presented_at=COALESCE(presented_at, ?), dismissed_at=COALESCE(dismissed_at, ?) WHERE event_id=?',
        staleAt,
        staleAt,
        budgetAlert.eventId
      );
      setBudgetAlert(null);
    }
    await loadNextBudgetAlert(snapshot);
  }, [budgetAlert, db, loadNextBudgetAlert]);

  const initializeBudgetMonitor = useCallback(async () => {
    const snapshot = await readStoredBudgetSnapshot(db);
    const state = await db.getFirstAsync<{
      mode: string;
      episode_id: string;
      event_sequence: number;
    }>('SELECT mode, episode_id, event_sequence FROM budget_alert_monitor WHERE id=1');
    await db.withTransactionAsync(async () => {
      if (!state || state.mode !== snapshot.mode || state.episode_id !== snapshot.episodeId) {
        await db.runAsync(
          `INSERT INTO budget_alert_monitor
           (id, mode, episode_id, is_exhausted, event_sequence, last_balance_minor, updated_at)
           VALUES (1, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET mode=excluded.mode, episode_id=excluded.episode_id,
             is_exhausted=excluded.is_exhausted, last_balance_minor=excluded.last_balance_minor,
             updated_at=excluded.updated_at`,
          snapshot.mode,
          snapshot.episodeId,
          Number(snapshot.availableMinor <= 0),
          0,
          snapshot.availableMinor,
          new Date().toISOString()
        );
        await db.runAsync(
          'UPDATE budget_alert_events_v2 SET presented_at=?, dismissed_at=? WHERE presented_at IS NULL',
          new Date().toISOString(),
          new Date().toISOString()
        );
      } else {
        await db.runAsync(
          `UPDATE budget_alert_monitor SET is_exhausted=?, last_balance_minor=?, updated_at=? WHERE id=1`,
          Number(snapshot.availableMinor <= 0),
          snapshot.availableMinor,
          new Date().toISOString()
        );
      }
    });
    await loadNextBudgetAlert(snapshot);
  }, [db, loadNextBudgetAlert]);

  const resetBudgetAlertBaseline = useCallback(async () => {
    const now = new Date().toISOString();
    await db.runAsync(
      'UPDATE budget_alert_events_v2 SET presented_at=COALESCE(presented_at, ?), dismissed_at=COALESCE(dismissed_at, ?) WHERE presented_at IS NULL',
      now,
      now
    );
    setBudgetAlert(null);
    await initializeBudgetMonitor();
  }, [db, initializeBudgetMonitor]);

  const runMonitoredMutation = useCallback(async <T,>(operation: () => Promise<T>): Promise<T> => {
    const previousOperation = budgetMutationQueueRef.current;
    let releaseOperation!: () => void;
    budgetMutationQueueRef.current = new Promise<void>((resolve) => {
      releaseOperation = resolve;
    });
    await previousOperation;
    try {
      if (restoreInProgressRef.current) return await operation();
      await reconcileMonthlyRollover(db, new Date());
      const before = await readStoredBudgetSnapshot(db);
      const monitor = await db.getFirstAsync<{ mode: string; episode_id: string }>(
        'SELECT mode, episode_id FROM budget_alert_monitor WHERE id=1'
      );
      if (!monitor || monitor.mode !== before.mode || monitor.episode_id !== before.episodeId) {
        await initializeBudgetMonitor();
      }

      const result = await operation();
      const after = await readStoredBudgetSnapshot(db);
      const transition = detectBudgetAlertTransition(before, after);
      let event: BudgetAlert | null = null;
      let createdEventId: string | null = null;
      if (before.mode === after.mode && before.episodeId === after.episodeId) {
        const current = await db.getFirstAsync<{ event_sequence: number }>(
          'SELECT event_sequence FROM budget_alert_monitor WHERE id=1'
        );
        const eventSequence =
          Number(current?.event_sequence ?? 0) + (transition?.threshold ? 1 : 0);
        createdEventId = transition?.threshold
          ? `budget-${after.mode}-${encodeURIComponent(after.episodeId)}-${eventSequence}-${Date.now()}`
          : null;
        await db.withTransactionAsync(async () => {
          await db.runAsync(
            `UPDATE budget_alert_monitor SET is_exhausted=?, event_sequence=?,
              last_balance_minor=?, updated_at=? WHERE id=1`,
            Number(after.availableMinor <= 0),
            eventSequence,
            after.availableMinor,
            new Date().toISOString()
          );
          if (transition?.threshold && createdEventId) {
            const detectedAt = new Date().toISOString();
            await db.runAsync(
              `INSERT INTO budget_alert_events_v2
               (event_id, mode, episode_id, threshold, balance_minor, currency, period_label, detected_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
              createdEventId,
              after.mode,
              after.episodeId,
              transition.threshold,
              after.availableMinor,
              after.currency,
              after.periodLabel,
              detectedAt
            );
          }
          if (transition?.recovered) {
            await db.runAsync(
              `UPDATE budget_alert_events_v2
               SET presented_at=?, dismissed_at=?
               WHERE mode=? AND episode_id=? AND presented_at IS NULL`,
              new Date().toISOString(),
              new Date().toISOString(),
              after.mode,
              after.episodeId
            );
          }
        });
        if (transition?.threshold && createdEventId) {
          event = {
            eventId: createdEventId,
            episodeId: after.episodeId,
            threshold: transition.threshold,
            balanceMinor: after.availableMinor,
            currency: after.currency,
            mode: after.mode === 'no_cycle' ? 'No Fixed Cycle' : 'Monthly Cycle',
            periodLabel: after.periodLabel,
          };
        }
      } else {
        await initializeBudgetMonitor();
      }

      if (preferences.inAppBudgetAlertsEnabled) {
        await reconcileBudgetAlertQueue(after);
      }
      if (event) {
        if (preferences.budgetNotificationsEnabled) {
          try {
            const permission = await getNotificationPermissionStatus();
            if (permission === 'granted') {
              await scheduleBudgetThresholdNotification(
                event.eventId,
                event.threshold,
                event.balanceMinor,
                event.currency
              );
              await db.runAsync(
                'UPDATE budget_alert_events_v2 SET notification_sent_at=? WHERE event_id=?',
                new Date().toISOString(),
                event.eventId
              );
            }
          } catch (notificationError) {
            console.error(`Budget notification delivery failed for event ${event.eventId}.`, notificationError);
          }
        }
      }
      return result;
    } finally {
      releaseOperation();
    }
  }, [db, initializeBudgetMonitor, preferences.budgetNotificationsEnabled, preferences.inAppBudgetAlertsEnabled, reconcileBudgetAlertQueue]);

  useEffect(() => {
    if (!ready) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Loading persisted alert state after database hydration
    void initializeBudgetMonitor().catch((monitorError) => {
      setError(monitorError instanceof Error ? `Budget alerts could not be synchronized: ${monitorError.message}` : 'Budget alerts could not be synchronized.');
    });
  }, [ready, initializeBudgetMonitor]);

  const markBudgetAlertPresented = useCallback(async (eventId: string) => {
    await db.runAsync(
      'UPDATE budget_alert_events_v2 SET presented_at=? WHERE event_id=? AND presented_at IS NULL',
      new Date().toISOString(),
      eventId
    );
  }, [db]);

  const dismissBudgetAlert = useCallback(async () => {
    if (!budgetAlert) return;
    const dismissedAt = new Date().toISOString();
    await db.runAsync(
      'UPDATE budget_alert_events_v2 SET presented_at=COALESCE(presented_at, ?), dismissed_at=? WHERE event_id=?',
      dismissedAt,
      dismissedAt,
      budgetAlert.eventId
    );
    setBudgetAlert(null);
    if (preferences.inAppBudgetAlertsEnabled) {
      await loadNextBudgetAlert();
    }
  }, [budgetAlert, db, loadNextBudgetAlert, preferences.inAppBudgetAlertsEnabled]);

  const savePreferences = useCallback(
    async (patch: Partial<Preferences>) => {
      const previousProfilePicture = profilePictureRef.current;
      const profilePictureRevision = patch.profilePicture
        ? profilePictureRevisionRef.current + 1
        : profilePictureRevisionRef.current;
      if (patch.profilePicture) {
        profilePictureRevisionRef.current = profilePictureRevision;
        profilePictureRef.current = patch.profilePicture;
        pendingProfilePictureWritesRef.current += 1;
      }
      if (tutorialMode) {
        setPreferences((current) => {
          const next = { ...current, ...patch };
          if (patch.budgetingMode === 'monthly_cycle') {
            const resetDay = patch.cycleStartDay ?? current.cycleStartDay;
            next.monthlyEffectiveAt =
              nextCycleStart(new Date(), resetDay).toISOString();
          } else if (patch.budgetingMode === 'no_cycle') {
            next.monthlyEffectiveAt = null;
          } else if (
            patch.cycleStartDay !== undefined &&
            current.budgetingMode === 'monthly_cycle'
          ) {
            next.monthlyEffectiveAt =
              nextCycleStart(new Date(), patch.cycleStartDay).toISOString();
          }
          profilePictureRef.current = next.profilePicture;
          return next;
        });
        if (patch.profilePicture) pendingProfilePictureWritesRef.current -= 1;
        return;
      }
      try {
        await runMonitoredMutation(async () => {
      const next: Preferences = {
        ...preferences,
        ...patch,
        profilePicture: patch.profilePicture ?? profilePictureRef.current,
        cycleStartDay: patch.cycleStartDay !== undefined ? Math.min(28, Math.max(1, patch.cycleStartDay)) : preferences.cycleStartDay,
      };
      await db.withTransactionAsync(async () => {
        const stored = await db.getFirstAsync<StoredBudgetPreferences>(
          `SELECT allowance_minor, cycle_start_day, budgeting_mode,
            no_cycle_opening_balance_minor, no_cycle_expenses_through_id,
            no_cycle_incomes_through_id, no_cycle_goal_transactions_through_id,
            monthly_effective_at, monthly_rollover_minor, monthly_rollover_cycle_start
          FROM preferences WHERE id=1`
        );
        if (!stored) throw new Error('Preferences could not be loaded.');
        next.monthlyRolloverMinor = stored.monthly_rollover_minor;
        next.monthlyRolloverCycleStart = stored.monthly_rollover_cycle_start;

        const storedMode: BudgetingMode = stored.budgeting_mode === 'no_cycle' ? 'no_cycle' : 'monthly_cycle';
        const targetMode = patch.budgetingMode ?? storedMode;
        const now = new Date();
        const currentNoCycleActive =
          getBudgetModeState(
            { budgetingMode: storedMode, monthlyEffectiveAt: stored.monthly_effective_at },
            now
          ).activeMode === 'no_cycle';

        if (targetMode === 'no_cycle' && (storedMode !== 'no_cycle' || patch.noCycleOpeningBalanceMinor !== undefined)) {
          const openingBalanceMinor =
            patch.noCycleOpeningBalanceMinor !== undefined
              ? patch.noCycleOpeningBalanceMinor
              : (await calculateStoredAvailableBalance(db, stored, now, currentNoCycleActive)).availableMinor;
          if (!Number.isSafeInteger(openingBalanceMinor)) {
            throw new Error('The opening balance is outside the supported range.');
          }
          const cutoffs = await getTransactionIdCutoffs(db);
          next.noCycleOpeningBalanceMinor = openingBalanceMinor;
          next.noCycleExpensesThroughId = cutoffs.expensesThroughId;
          next.noCycleIncomesThroughId = cutoffs.incomesThroughId;
          next.noCycleGoalTransactionsThroughId = cutoffs.goalTransactionsThroughId;
          next.monthlyEffectiveAt = null;
        } else if (
          targetMode === 'monthly_cycle' &&
          patch.budgetingMode === 'monthly_cycle' &&
          currentNoCycleActive
        ) {
          next.monthlyEffectiveAt = nextCycleStart(now, next.cycleStartDay).toISOString();
        } else if (
          targetMode === 'monthly_cycle' &&
          next.monthlyEffectiveAt !== null &&
          Date.parse(next.monthlyEffectiveAt) > now.getTime() &&
          patch.cycleStartDay !== undefined
        ) {
          next.monthlyEffectiveAt = nextCycleStart(now, next.cycleStartDay).toISOString();
        }

        const pictureColumns = getProfilePicturePersistence(next.profilePicture);
        await db.runAsync(
          `UPDATE preferences SET name=?, currency=?, allowance_minor=?, cycle_start_day=?,
            budgeting_mode=?, no_cycle_opening_balance_minor=?, no_cycle_expenses_through_id=?,
            no_cycle_incomes_through_id=?, no_cycle_goal_transactions_through_id=?,
            monthly_effective_at=?, monthly_rollover_minor=?, monthly_rollover_cycle_start=?,
            theme_mode=?, pacing_mode=?, onboarded=?,
            budget_notifications_enabled=?, in_app_budget_alerts_enabled=?,
            daily_check_in_enabled=?, daily_check_in_hour=?, daily_check_in_minute=?,
            sound_effects_enabled=?, sound_volume=?, haptics_enabled=?,
            animation_mode=?, celebrations_enabled=?, tutorial_version=?, visual_style=?,
            profile_avatar_id=?, profile_picture_mode=?, profile_builtin_avatar_id=?,
            profile_photo_uri=? WHERE id=1`,
          next.name,
          next.currency,
          next.allowanceMinor,
          next.cycleStartDay,
          next.budgetingMode,
          next.noCycleOpeningBalanceMinor,
          next.noCycleExpensesThroughId,
          next.noCycleIncomesThroughId,
          next.noCycleGoalTransactionsThroughId,
          next.monthlyEffectiveAt,
          next.monthlyRolloverMinor,
          next.monthlyRolloverCycleStart,
          next.themeMode,
          next.pacingMode,
          Number(next.onboarded),
          Number(next.budgetNotificationsEnabled),
          Number(next.inAppBudgetAlertsEnabled),
          Number(next.dailyCheckInEnabled),
          next.dailyCheckInHour,
          next.dailyCheckInMinute,
          Number(next.soundEffectsEnabled),
          Math.min(1, Math.max(0, next.soundVolume)),
          Number(next.hapticsEnabled),
          next.animationMode,
          Number(next.celebrationsEnabled),
          next.tutorialVersion,
          next.visualStyle,
          next.profilePicture.mode === 'builtin'
            ? next.profilePicture.avatarId
            : next.profilePicture.mode === 'custom' ? 'photo' : 'fern',
          pictureColumns.mode,
          pictureColumns.avatarId,
          pictureColumns.photoUri
        );
      });
      setPreferences(next);
      });
        if (patch.profilePicture) pendingProfilePictureWritesRef.current -= 1;
      } catch (saveError) {
        if (patch.profilePicture) {
          if (profilePictureRevisionRef.current === profilePictureRevision) {
            profilePictureRef.current = previousProfilePicture;
          }
          pendingProfilePictureWritesRef.current -= 1;
        }
        throw saveError;
      }
      if (patch.inAppBudgetAlertsEnabled === true) {
        await loadNextBudgetAlert();
      } else if (patch.inAppBudgetAlertsEnabled === false) {
        setBudgetAlert(null);
      }
    },
    [db, loadNextBudgetAlert, preferences, runMonitoredMutation, tutorialMode]
  );

  const addExpense = useCallback(
    async (e: ExpenseInput) => {
      if (tutorialMode) {
        addDemoExpense(tutorialDemoRef.current, { ...e, reflection: e.reflection ?? null, note: e.note ?? null });
        setExpenses(tutorialDemoRef.current.expenses);
        return;
      }
      await runMonitoredMutation(async () => {
        const createdAt = new Date().toISOString();
        const result = await db.runAsync(
          'INSERT INTO expenses (amount_minor, title, category, occurred_at, reflection, note, created_at) VALUES (?,?,?,?,?,?,?)',
          e.amountMinor,
          normalizeTransactionDescription(e.title, 'Unspecified Expense'),
          e.category,
          e.occurredAt,
          e.reflection,
          e.note,
          createdAt
        );
        setExpenses((current) =>
          [{
            ...e,
            title: normalizeTransactionDescription(e.title, 'Unspecified Expense'),
            id: result.lastInsertRowId,
          }, ...current].sort(
            (a, b) => b.occurredAt.localeCompare(a.occurredAt) || b.id - a.id
          )
        );
      });
    },
    [db, runMonitoredMutation, tutorialMode]
  );

  const updateExpense = useCallback(
    async (e: Expense) => {
      if (tutorialMode) {
        updateDemoExpense(tutorialDemoRef.current, e);
        setExpenses(tutorialDemoRef.current.expenses);
        return;
      }
      await runMonitoredMutation(async () => {
      let adjustedOpeningBalance: number | null = null;
      await db.withTransactionAsync(async () => {
        const previous = await db.getFirstAsync<{ amount_minor: number }>(
          'SELECT amount_minor FROM expenses WHERE id=?',
          e.id
        );
        if (!previous) throw new Error(`Expense record ${e.id} no longer exists.`);
        adjustedOpeningBalance = await adjustNoCycleOpeningBalance(
          db,
          e.id,
          'expense',
          previous.amount_minor - e.amountMinor
        );
        await db.runAsync(
          'UPDATE expenses SET amount_minor=?, title=?, category=?, occurred_at=?, reflection=?, note=? WHERE id=?',
          e.amountMinor,
          normalizeTransactionDescription(e.title, 'Unspecified Expense'),
          e.category,
          e.occurredAt,
          e.reflection,
          e.note,
          e.id
        );
      });
      const openingBalanceAdjustment = adjustedOpeningBalance;
      if (openingBalanceAdjustment !== null) {
        setPreferences((current) => ({ ...current, noCycleOpeningBalanceMinor: openingBalanceAdjustment }));
      }
      setExpenses((current) =>
        current
          .map((item) =>
            item.id === e.id
              ? { ...e, title: normalizeTransactionDescription(e.title, 'Unspecified Expense') }
              : item
          )
          .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt) || b.id - a.id)
      );
      });
    },
    [db, runMonitoredMutation, tutorialMode]
  );

  const removeExpense = useCallback(
    async (id: number) => {
      if (tutorialMode) {
        deleteDemoExpense(tutorialDemoRef.current, id);
        setExpenses(tutorialDemoRef.current.expenses);
        return;
      }
      await runMonitoredMutation(async () => {
      let adjustedOpeningBalance: number | null = null;
      await db.withTransactionAsync(async () => {
        const previous = await db.getFirstAsync<{ amount_minor: number }>(
          'SELECT amount_minor FROM expenses WHERE id=?',
          id
        );
        if (!previous) return;
        adjustedOpeningBalance = await adjustNoCycleOpeningBalance(db, id, 'expense', previous.amount_minor);
        await db.runAsync('DELETE FROM expenses WHERE id=?', id);
      });
      const openingBalanceAdjustment = adjustedOpeningBalance;
      if (openingBalanceAdjustment !== null) {
        setPreferences((current) => ({ ...current, noCycleOpeningBalanceMinor: openingBalanceAdjustment }));
      }
      setExpenses((current) => current.filter((expense) => expense.id !== id));
      });
    },
    [db, runMonitoredMutation, tutorialMode]
  );

  const addIncome = useCallback(
    async (e: IncomeInput) => {
      if (tutorialMode) {
        addDemoIncome(tutorialDemoRef.current, e);
        setIncomes(tutorialDemoRef.current.incomes);
        return;
      }
      await runMonitoredMutation(async () => {
      const createdAt = new Date().toISOString();
      const result = await db.runAsync(
        'INSERT INTO incomes (amount_minor, title, source, occurred_at, note, created_at) VALUES (?,?,?,?,?,?)',
        e.amountMinor,
        normalizeTransactionDescription(e.title, 'Unspecified Income'),
        e.source,
        e.occurredAt,
        e.note,
        createdAt
      );
      setIncomes((current) =>
        [{ ...e, title: normalizeTransactionDescription(e.title, 'Unspecified Income'), id: result.lastInsertRowId }, ...current].sort(
          (a, b) => b.occurredAt.localeCompare(a.occurredAt) || b.id - a.id
        )
      );
      });
    },
    [db, runMonitoredMutation, tutorialMode]
  );

  const removeIncome = useCallback(
    async (id: number) => {
      if (tutorialMode) {
        deleteDemoIncome(tutorialDemoRef.current, id);
        setIncomes(tutorialDemoRef.current.incomes);
        return;
      }
      if (incomeDeleteLocks.current.has(id)) return;
      incomeDeleteLocks.current.add(id);
      try {
        await runMonitoredMutation(async () => {
        let adjustedOpeningBalance: number | null = null;
        await db.withTransactionAsync(async () => {
          const previous = await db.getFirstAsync<{ amount_minor: number }>(
            'SELECT amount_minor FROM incomes WHERE id=?',
            id
          );
          if (!previous) return;
          adjustedOpeningBalance = await adjustNoCycleOpeningBalance(db, id, 'income', -previous.amount_minor);
          await db.runAsync('DELETE FROM incomes WHERE id=?', id);
        });
        const openingBalanceAdjustment = adjustedOpeningBalance;
        if (openingBalanceAdjustment !== null) {
          setPreferences((current) => ({ ...current, noCycleOpeningBalanceMinor: openingBalanceAdjustment }));
        }
        setIncomes((current) => current.filter((income) => income.id !== id));
        });
      } finally {
        incomeDeleteLocks.current.delete(id);
      }
    },
    [db, runMonitoredMutation, tutorialMode]
  );

  const updateIncome = useCallback(
    async (e: Income) => {
      if (tutorialMode) {
        updateDemoIncome(tutorialDemoRef.current, e);
        setIncomes(tutorialDemoRef.current.incomes);
        return;
      }
      await runMonitoredMutation(async () => {
      let adjustedOpeningBalance: number | null = null;
      await db.withTransactionAsync(async () => {
        const previous = await db.getFirstAsync<{ amount_minor: number }>(
          'SELECT amount_minor FROM incomes WHERE id=?',
          e.id
        );
        if (!previous) throw new Error(`Income record ${e.id} no longer exists.`);
        adjustedOpeningBalance = await adjustNoCycleOpeningBalance(
          db,
          e.id,
          'income',
          e.amountMinor - previous.amount_minor
        );
        await db.runAsync(
          'UPDATE incomes SET amount_minor=?, title=?, source=?, occurred_at=?, note=? WHERE id=?',
          e.amountMinor,
          normalizeTransactionDescription(e.title, 'Unspecified Income'),
          e.source.trim(),
          e.occurredAt,
          e.note,
          e.id
        );
      });
      const openingBalanceAdjustment = adjustedOpeningBalance;
      if (openingBalanceAdjustment !== null) {
        setPreferences((current) => ({ ...current, noCycleOpeningBalanceMinor: openingBalanceAdjustment }));
      }
      setIncomes((current) =>
        current
          .map((income) =>
            income.id === e.id
              ? {
                  ...e,
                  title: normalizeTransactionDescription(e.title, 'Unspecified Income'),
                  source: e.source.trim(),
                }
              : income
          )
          .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt) || b.id - a.id)
      );
      });
    },
    [db, runMonitoredMutation, tutorialMode]
  );

  const saveGoal = useCallback(
    async (name: string, targetMinor: number) => {
      if (tutorialMode) {
        addDemoGoal(tutorialDemoRef.current, name, targetMinor);
        setGoals(tutorialDemoRef.current.goals);
        setGoalRecords(tutorialDemoRef.current.goals);
        return;
      }
      const createdAt = new Date().toISOString();
      const result = await db.runAsync(
        'INSERT INTO goals (name, target_minor, saved_minor, created_at) VALUES (?,?,?,?)',
        name.trim(),
        targetMinor,
        0,
        createdAt
      );
      const goal = { id: result.lastInsertRowId, name: name.trim(), targetMinor, savedMinor: 0, createdAt, deletedAt: null };
      setGoals((current) => [goal, ...current]);
      setGoalRecords((current) => [goal, ...current]);
    },
    [db, tutorialMode]
  );

  const updateGoal = useCallback(
    async (id: number, name: string, targetMinor: number) => {
      if (tutorialMode) {
        updateDemoGoal(tutorialDemoRef.current, { id, name: name.trim(), targetMinor });
        setGoals(tutorialDemoRef.current.goals);
        setGoalRecords(tutorialDemoRef.current.goals);
        return;
      }
      let savedMinor = 0;
      await db.withTransactionAsync(async () => {
        const row = await db.getFirstAsync<{ deleted_at: string | null }>(
          'SELECT deleted_at FROM goals WHERE id=?',
          id
        );
        if (!row || row.deleted_at !== null) {
          throw new Error('This goal no longer exists.');
        }
        savedMinor = await getGoalLedgerBalance(db, id);
        if (!Number.isSafeInteger(targetMinor) || targetMinor <= 0 || targetMinor < savedMinor) {
          throw new Error('The target cannot be lower than the amount already saved.');
        }
        await db.runAsync('UPDATE goals SET name=?, target_minor=?, saved_minor=? WHERE id=?', name.trim(), targetMinor, savedMinor, id);
      });
      const update = (goal: Goal) => goal.id === id ? { ...goal, name: name.trim(), targetMinor, savedMinor } : goal;
      setGoals((current) => current.map(update));
      setGoalRecords((current) => current.map(update));
    },
    [db, tutorialMode]
  );

  const addToGoal = useCallback(
    async (id: number, amountMinor: number) => {
      if (tutorialMode) {
        addDemoGoalTransaction(tutorialDemoRef.current, id, 'deposit', amountMinor);
        setGoals(tutorialDemoRef.current.goals);
        setGoalRecords(tutorialDemoRef.current.goals);
        setGoalTransactions(tutorialDemoRef.current.goalTransactions);
        return;
      }
      if (goalOperationLocks.current.has(id)) {
        throw new Error('A savings update for this goal is already being processed.');
      }
      goalOperationLocks.current.add(id);
      try {
        await runMonitoredMutation(async () => {
        const occurredAt = new Date().toISOString();
        let nextSaved = 0;
        let transactionId = 0;
        let transactionGoalName: string | null = null;
        await db.withTransactionAsync(async () => {
          const row = await db.getFirstAsync<{ id: number; name: string; target_minor: number; deleted_at: string | null }>(
            'SELECT id, name, target_minor, deleted_at FROM goals WHERE id = ?',
            id
          );
          if (!row || row.deleted_at !== null) {
            throw new Error('This goal no longer exists.');
          }
          transactionGoalName = row.name;

          const savedMinor = await getGoalLedgerBalance(db, id);
          nextSaved = applyGoalBalanceChange(savedMinor, 'deposit', amountMinor, row.target_minor);
          await db.runAsync('UPDATE goals SET saved_minor = ? WHERE id=?', nextSaved, id);
          const result = await db.runAsync(
            'INSERT INTO goal_transactions (goal_id, kind, amount_minor, occurred_at, note, created_at, goal_name_snapshot, operation_type) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
            id,
            'deposit',
            amountMinor,
            occurredAt,
            null,
            occurredAt,
            row.name ?? null,
            'Added Savings'
          );
          transactionId = Number(result.lastInsertRowId ?? 0);
        });

        setGoals((current) => current.map((goal) => goal.id === id ? { ...goal, savedMinor: nextSaved } : goal));
        setGoalRecords((current) => current.map((goal) => goal.id === id ? { ...goal, savedMinor: nextSaved } : goal));
        if (transactionId > 0) {
          setGoalTransactions((current) => [
            { id: transactionId, goalId: id, kind: 'deposit', amountMinor, occurredAt, note: null, goalNameSnapshot: transactionGoalName, operationType: 'Added Savings' },
            ...current,
          ]);
        }
        });
      } finally {
        goalOperationLocks.current.delete(id);
      }
    },
    [db, runMonitoredMutation, tutorialMode]
  );

  const withdrawFromGoal = useCallback(
    async (id: number, amountMinor: number) => {
      if (tutorialMode) {
        addDemoGoalTransaction(tutorialDemoRef.current, id, 'withdrawal', amountMinor);
        setGoals(tutorialDemoRef.current.goals);
        setGoalRecords(tutorialDemoRef.current.goals);
        setGoalTransactions(tutorialDemoRef.current.goalTransactions);
        return;
      }
      if (goalOperationLocks.current.has(id)) {
        throw new Error('A savings update for this goal is already being processed.');
      }
      goalOperationLocks.current.add(id);
      try {
        await runMonitoredMutation(async () => {
        const occurredAt = new Date().toISOString();
        let nextSaved = 0;
        let transactionId = 0;
        let transactionGoalName: string | null = null;
        await db.withTransactionAsync(async () => {
          const row = await db.getFirstAsync<{ id: number; name: string; deleted_at: string | null }>(
            'SELECT id, name, deleted_at FROM goals WHERE id = ?',
            id
          );
          if (!row || row.deleted_at !== null) {
            throw new Error('This goal no longer exists.');
          }
          transactionGoalName = row.name;

          const savedMinor = await getGoalLedgerBalance(db, id);
          nextSaved = applyGoalBalanceChange(savedMinor, 'withdrawal', amountMinor);
          await db.runAsync('UPDATE goals SET saved_minor = ? WHERE id=?', nextSaved, id);
          const result = await db.runAsync(
            'INSERT INTO goal_transactions (goal_id, kind, amount_minor, occurred_at, note, created_at, goal_name_snapshot, operation_type) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
            id,
            'withdrawal',
            amountMinor,
            occurredAt,
            null,
            occurredAt,
            row.name ?? null,
            'Withdrawal'
          );
          transactionId = Number(result.lastInsertRowId ?? 0);
        });

        setGoals((current) => current.map((goal) => goal.id === id ? { ...goal, savedMinor: nextSaved } : goal));
        setGoalRecords((current) => current.map((goal) => goal.id === id ? { ...goal, savedMinor: nextSaved } : goal));
        if (transactionId > 0) {
          setGoalTransactions((current) => [
            { id: transactionId, goalId: id, kind: 'withdrawal', amountMinor, occurredAt, note: null, goalNameSnapshot: transactionGoalName, operationType: 'Withdrawal' },
            ...current,
          ]);
        }
        });
      } finally {
        goalOperationLocks.current.delete(id);
      }
    },
    [db, runMonitoredMutation, tutorialMode]
  );

  const removeGoal = useCallback(
    async (id: number) => {
      if (tutorialMode) {
        deleteDemoGoal(tutorialDemoRef.current, id);
        setGoals(tutorialDemoRef.current.goals);
        setGoalRecords(tutorialDemoRef.current.goals);
        setGoalTransactions(tutorialDemoRef.current.goalTransactions);
        return;
      }
      if (goalOperationLocks.current.has(id)) {
        throw new Error('A savings update for this goal is already being processed.');
      }
      goalOperationLocks.current.add(id);
      try {
        await runMonitoredMutation(async () => {
        const deletedAt = new Date().toISOString();
        let closedGoal: Goal | null = null;
        let closureTransaction: GoalTransaction | null = null;
        await db.withTransactionAsync(async () => {
          const row = await db.getFirstAsync<{
            id: number;
            name: string;
            target_minor: number;
            created_at: string;
            deleted_at: string | null;
          }>('SELECT id, name, target_minor, created_at, deleted_at FROM goals WHERE id=?', id);
          if (!row || row.deleted_at !== null) {
            throw new Error('This goal has already been closed or no longer exists.');
          }

          const savedMinor = await getGoalLedgerBalance(db, id);
          if (savedMinor > 0) {
            const result = await db.runAsync(
              'INSERT INTO goal_transactions (goal_id, kind, amount_minor, occurred_at, note, created_at, goal_name_snapshot, operation_type) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
              id,
              'withdrawal',
              savedMinor,
              deletedAt,
              `Withdrawn from deleted ${row.name}`,
              deletedAt,
              row.name,
              'Deleted Goal Withdrawal'
            );
            closureTransaction = {
              id: Number(result.lastInsertRowId ?? 0),
              goalId: id,
              kind: 'withdrawal',
              amountMinor: savedMinor,
              occurredAt: deletedAt,
              note: `Withdrawn from deleted ${row.name}`,
              goalNameSnapshot: row.name,
              operationType: 'Deleted Goal Withdrawal',
            };
          }

          await db.runAsync('UPDATE goals SET saved_minor=0, deleted_at=? WHERE id=?', deletedAt, id);
          closedGoal = {
            id: row.id,
            name: row.name,
            targetMinor: row.target_minor,
            savedMinor: 0,
            createdAt: row.created_at,
            deletedAt,
          };
        });

        setGoals((current) => current.filter((goal) => goal.id !== id));
        if (closedGoal) {
          setGoalRecords((current) => current.map((goal) => goal.id === id ? closedGoal as Goal : goal));
        }
        if (closureTransaction) {
          setGoalTransactions((current) => [closureTransaction as GoalTransaction, ...current]);
        }
        });
      } finally {
        goalOperationLocks.current.delete(id);
      }
    },
    [db, runMonitoredMutation, tutorialMode]
  );

  const saveBudget = useCallback(
    async (category: string, amountMinor: number) => {
      if (tutorialMode) {
        setDemoBudget(tutorialDemoRef.current, category, amountMinor);
        setBudgets(tutorialDemoRef.current.budgets);
        return;
      }
      await db.runAsync(
        'INSERT INTO category_budgets(category, amount_minor) VALUES(?,?) ON CONFLICT(category) DO UPDATE SET amount_minor=excluded.amount_minor',
        category,
        amountMinor
      );
      setBudgets((current) => ({ ...current, [category]: amountMinor }));
    },
    [db, tutorialMode]
  );

  const logZeroSpendDay = useCallback(
    async (dateKey: string) => {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) {
        throw new Error('Invalid zero-spend day.');
      }
      if (tutorialMode) {
        setDemoZeroSpendDay(tutorialDemoRef.current, dateKey);
        setZeroSpendDays(tutorialDemoRef.current.zeroSpendDays);
        return;
      }
      const createdAt = new Date().toISOString();
      await db.runAsync('INSERT OR IGNORE INTO zero_spend_days (date_key, created_at) VALUES (?, ?)', dateKey, createdAt);
      setZeroSpendDays((current) => Array.from(new Set([...current, dateKey])).sort((a, b) => b.localeCompare(a)));
    },
    [db, tutorialMode]
  );

  const removeZeroSpendDay = useCallback(
    async (dateKey: string) => {
      if (tutorialMode) {
        removeDemoZeroSpendDay(tutorialDemoRef.current, dateKey);
        setZeroSpendDays(tutorialDemoRef.current.zeroSpendDays);
        return;
      }
      await db.runAsync('DELETE FROM zero_spend_days WHERE date_key = ?', dateKey);
      setZeroSpendDays((current) => current.filter((day) => day !== dateKey));
    },
    [db, tutorialMode]
  );

  const resetAllData = useCallback(async () => {
    if (tutorialMode) throw new Error('Reset All Data is unavailable during the tutorial demonstration.');
    await db.withTransactionAsync(async () => {
      await db.runAsync('DELETE FROM expenses');
      await db.runAsync('DELETE FROM incomes');
      await db.runAsync('DELETE FROM goal_transactions');
      await db.runAsync('DELETE FROM goals');
      await db.runAsync('DELETE FROM category_budgets');
      await db.runAsync('DELETE FROM zero_spend_days');
      await db.runAsync(`UPDATE preferences SET name="", allowance_minor=0, cycle_start_day=1,
        budgeting_mode='monthly_cycle', no_cycle_opening_balance_minor=0,
        no_cycle_expenses_through_id=0, no_cycle_incomes_through_id=0,
        no_cycle_goal_transactions_through_id=0, monthly_effective_at=NULL,
        monthly_rollover_minor=0, monthly_rollover_cycle_start=NULL,
        pacing_mode='adaptive', onboarded=0, tutorial_status='not_started',
        tutorial_step=1, tutorial_version=2, visual_style='original',
        profile_avatar_id='fern', profile_picture_mode='default',
        profile_builtin_avatar_id=NULL, profile_photo_uri=NULL WHERE id=1`);
    });
    await refresh();
    await resetBudgetAlertBaseline();
  }, [db, refresh, resetBudgetAlertBaseline, tutorialMode]);

  const startTutorial = useCallback(async (sequence: TutorialSequence = 'full', resume = false) => {
    if (tutorialMode) return;
    setTutorialSequence(sequence);
    clearTutorialActions();
    const tutorialStep = resume ? clampTutorialStep(preferences.tutorialStep, sequence) : 1;
    const tutorialVersion = sequence === 'quick' ? 3 : 2;
    await db.runAsync(
      "UPDATE preferences SET tutorial_status='in_progress', tutorial_step=?, tutorial_version=? WHERE id=1",
      tutorialStep,
      tutorialVersion
    );
    setActiveTutorialStep(tutorialStep - 1);
    tutorialDemoRef.current = createTutorialDemoState();
    tutorialOriginalThemeRef.current = preferences.themeMode;
    tutorialOriginalPreferencesRef.current = { ...preferences };
    tutorialOriginalDataRef.current = {
      expenses,
      incomes,
      goals,
      goalRecords,
      goalTransactions,
      budgets,
      zeroSpendDays,
    };
    setExpenses([]);
    setIncomes([]);
    setGoals([]);
    setGoalRecords([]);
    setGoalTransactions([]);
    setBudgets({});
    setZeroSpendDays([]);
    setTutorialMode(true);
    setPreferences((current) => ({
      ...current,
      allowanceMinor: preferences.allowanceMinor > 0 ? preferences.allowanceMinor : 500000,
      budgetingMode: 'monthly_cycle',
      monthlyEffectiveAt: null,
      monthlyRolloverMinor: 0,
      monthlyRolloverCycleStart: null,
      tutorialStatus: 'in_progress',
      tutorialStep,
      tutorialVersion,
    }));
  }, [budgets, db, expenses, incomes, goals, goalRecords, goalTransactions, preferences, tutorialMode, zeroSpendDays]);

  const setTutorialStep = useCallback(async (step: number) => {
    if (!Number.isInteger(step) || step < 1 || step > TUTORIAL_STEPS.length) {
      throw new Error('Tutorial step is outside the supported range.');
    }
    const result = await db.runAsync(
      "UPDATE preferences SET tutorial_step=? WHERE id=1 AND tutorial_status='in_progress'",
      step
    );
    if (result.changes !== 1) {
      throw new Error('Tutorial progress could not be saved.');
    }
    setPreferences((current) => ({
      ...current,
      tutorialStep: step,
    }));
  }, [db]);

  const finishTutorial = useCallback(async (status: Extract<TutorialStatus, 'completed' | 'skipped'>) => {
    clearTutorialActions();
    await db.runAsync(
      "UPDATE preferences SET tutorial_status=?, tutorial_version=2 WHERE id=1",
      status
    );
    setPreferences((current) => ({
      ...current,
      ...(tutorialOriginalPreferencesRef.current ?? {}),
      tutorialStatus: status,
      tutorialVersion: 2,
    }));
    const original = tutorialOriginalDataRef.current;
    if (original) {
      setExpenses(original.expenses);
      setIncomes(original.incomes);
      setGoals(original.goals);
      setGoalRecords(original.goalRecords);
      setGoalTransactions(original.goalTransactions);
      setBudgets(original.budgets);
      setZeroSpendDays(original.zeroSpendDays);
      tutorialOriginalDataRef.current = null;
    }
    tutorialOriginalPreferencesRef.current = null;
    tutorialDemoRef.current = createTutorialDemoState();
    setTutorialSequence('full');
    setTutorialMode(false);
  }, [db]);

  const restoreBackup = useCallback(
    async (backup: string | Record<string, unknown>) => {
      if (tutorialMode) throw new Error('Backup restore is unavailable during tutorial demonstration.');
      const { data } = typeof backup === 'string'
        ? parseRestoreBackupJSON(backup)
        : validateRestoreBackupData(backup);

      const payload = data as {
        app?: string;
        version?: number;
        schemaVersion?: number;
        preferences?: Partial<Preferences> & { profileAvatarId?: string };
        expenses?: Expense[];
        incomes?: Income[];
        goals?: Goal[];
        goalTransactions?: GoalTransaction[];
        budgets?: Record<string, number>;
        zeroSpendDays?: string[];
      };

      const currentSnapshot = generateBackupJSON(
        preferences,
        expenses,
        goalRecords,
        budgets,
        zeroSpendDays,
        incomes,
        goalTransactions,
        { includeLocalProfilePhotoUri: true }
      );
      const currentNoCycleActive =
        getBudgetModeState(preferences).activeMode === 'no_cycle';
      const currentAvailableBalance = (await calculateStoredAvailableBalance(
        db,
        {
          allowance_minor: preferences.allowanceMinor,
          cycle_start_day: preferences.cycleStartDay,
          budgeting_mode: preferences.budgetingMode,
          no_cycle_opening_balance_minor: preferences.noCycleOpeningBalanceMinor,
          no_cycle_expenses_through_id: preferences.noCycleExpensesThroughId,
          no_cycle_incomes_through_id: preferences.noCycleIncomesThroughId,
          no_cycle_goal_transactions_through_id: preferences.noCycleGoalTransactionsThroughId,
          monthly_effective_at: preferences.monthlyEffectiveAt,
          monthly_rollover_minor: preferences.monthlyRolloverMinor,
          monthly_rollover_cycle_start: preferences.monthlyRolloverCycleStart,
        },
        new Date(),
        currentNoCycleActive
      )).availableMinor;

      const applyPayload = async (source: typeof payload) => {
        await db.withTransactionAsync(async () => {
          if (source.preferences) {
            const restoredPicture = normalizeProfilePicture(
              source.preferences.profilePicture?.mode,
              source.preferences.profilePicture?.mode === 'builtin'
                ? source.preferences.profilePicture.avatarId
                : null,
              source.preferences.profilePicture?.mode === 'custom'
                ? source.preferences.profilePicture.photoUri
                : null,
              source.preferences.profileAvatarId,
            );
            const restoredPictureColumns = getProfilePicturePersistence(restoredPicture);
            await db.runAsync(
              `UPDATE preferences SET name=?, currency=?, allowance_minor=?, cycle_start_day=?,
                budgeting_mode=?, no_cycle_opening_balance_minor=?, no_cycle_expenses_through_id=?,
                no_cycle_incomes_through_id=?, no_cycle_goal_transactions_through_id=?,
                monthly_effective_at=?, monthly_rollover_minor=?, monthly_rollover_cycle_start=?,
                theme_mode=?, pacing_mode=?, onboarded=?,
                budget_notifications_enabled=?, in_app_budget_alerts_enabled=?,
                daily_check_in_enabled=?, daily_check_in_hour=?, daily_check_in_minute=?,
                sound_effects_enabled=?, sound_volume=?, haptics_enabled=?,
                animation_mode=?, celebrations_enabled=?, visual_style=?, profile_avatar_id=?,
                profile_picture_mode=?, profile_builtin_avatar_id=?, profile_photo_uri=?,
                tutorial_status=?, tutorial_step=?, tutorial_version=? WHERE id=1`,
              source.preferences.name || '',
              source.preferences.currency || 'INR',
              source.preferences.allowanceMinor || 0,
              source.preferences.cycleStartDay || 1,
              source.preferences.budgetingMode ?? preferences.budgetingMode,
              source.preferences.noCycleOpeningBalanceMinor ?? preferences.noCycleOpeningBalanceMinor,
              source.preferences.noCycleExpensesThroughId ?? preferences.noCycleExpensesThroughId,
              source.preferences.noCycleIncomesThroughId ?? preferences.noCycleIncomesThroughId,
              source.preferences.noCycleGoalTransactionsThroughId ?? preferences.noCycleGoalTransactionsThroughId,
              source.preferences.monthlyEffectiveAt !== undefined
                ? source.preferences.monthlyEffectiveAt
                : preferences.monthlyEffectiveAt,
              source.preferences.monthlyRolloverMinor ?? 0,
              source.preferences.monthlyRolloverCycleStart ?? null,
              source.preferences.themeMode || 'system',
              source.preferences.pacingMode || 'adaptive',
              Number(source.preferences.onboarded) || 0,
              source.preferences.budgetNotificationsEnabled === undefined
                ? 1
                : source.preferences.budgetNotificationsEnabled ? 1 : 0,
              source.preferences.inAppBudgetAlertsEnabled === undefined
                ? 1
                : source.preferences.inAppBudgetAlertsEnabled ? 1 : 0,
              source.preferences.dailyCheckInEnabled === undefined
                ? 0
                : source.preferences.dailyCheckInEnabled ? 1 : 0,
              source.preferences.dailyCheckInHour === undefined
                ? 20
                : Math.min(23, Math.max(0, Number(source.preferences.dailyCheckInHour) || 0)),
              source.preferences.dailyCheckInMinute === undefined
                ? 0
                : Math.min(59, Math.max(0, Number(source.preferences.dailyCheckInMinute) || 0)),
              source.preferences.soundEffectsEnabled === undefined
                ? 1
                : source.preferences.soundEffectsEnabled ? 1 : 0,
              source.preferences.soundVolume === undefined
                ? 0.6
                : Math.min(1, Math.max(0, Number(source.preferences.soundVolume))),
              source.preferences.hapticsEnabled === undefined
                ? 1
                : source.preferences.hapticsEnabled ? 1 : 0,
              source.preferences.animationMode === 'reduced' || source.preferences.animationMode === 'off'
                ? source.preferences.animationMode
                : 'full',
              source.preferences.celebrationsEnabled === undefined
                ? 1
                : source.preferences.celebrationsEnabled ? 1 : 0,
              source.preferences.visualStyle === 'glass' ? 'glass' : 'original',
              restoredPicture.mode === 'builtin'
                ? restoredPicture.avatarId
                : restoredPicture.mode === 'custom' ? 'photo' : 'fern',
              restoredPictureColumns.mode,
              restoredPictureColumns.avatarId,
              restoredPictureColumns.photoUri,
              source.preferences.tutorialStatus ?? 'not_started',
              Math.min(TUTORIAL_STEPS.length, Math.max(1, Number(source.preferences.tutorialStep) || 1)),
              2
            );
          }
          if (Array.isArray(source.expenses)) {
            await db.runAsync('DELETE FROM expenses');
            for (const e of source.expenses) {
              await db.runAsync(
                'INSERT INTO expenses (id, amount_minor, title, category, occurred_at, reflection, note, created_at) VALUES (?,?,?,?,?,?,?,?)',
                e.id,
                e.amountMinor,
                normalizeTransactionDescription(e.title, 'Unspecified Expense'),
                e.category,
                e.occurredAt,
                e.reflection || null,
                e.note || null,
                e.occurredAt
              );
            }
          } else {
            await db.runAsync('DELETE FROM expenses');
          }
          if (Array.isArray(source.incomes)) {
            await db.runAsync('DELETE FROM incomes');
            for (const inc of source.incomes) {
              await db.runAsync(
                'INSERT INTO incomes (id, amount_minor, title, source, occurred_at, note, created_at) VALUES (?,?,?,?,?,?,?)',
                inc.id,
                inc.amountMinor,
                normalizeTransactionDescription(inc.title, 'Unspecified Income'),
                inc.source || 'Other',
                inc.occurredAt,
                inc.note || null,
                inc.occurredAt
              );
            }
          } else {
            await db.runAsync('DELETE FROM incomes');
          }
          if (Array.isArray(source.goals)) {
            await db.runAsync('DELETE FROM goals');
            for (const g of source.goals) {
              await db.runAsync(
                'INSERT INTO goals (id, name, target_minor, saved_minor, created_at, deleted_at) VALUES (?,?,?,?,?,?)',
                g.id,
                g.name,
                g.targetMinor,
                g.savedMinor,
                g.createdAt || new Date().toISOString(),
                g.deletedAt || null
              );
            }
          } else {
            await db.runAsync('DELETE FROM goals');
          }
          if (Array.isArray(source.goalTransactions)) {
            await db.runAsync('DELETE FROM goal_transactions');
            for (const tx of source.goalTransactions) {
              if (!tx || !tx.goalId) continue;
              await db.runAsync(
                'INSERT INTO goal_transactions (id, goal_id, kind, amount_minor, occurred_at, note, created_at, goal_name_snapshot, operation_type) VALUES (?,?,?,?,?,?,?,?,?)',
                tx.id,
                tx.goalId,
                tx.kind === 'withdrawal' ? 'withdrawal' : 'deposit',
                tx.amountMinor,
                tx.occurredAt || new Date().toISOString(),
                tx.note || null,
                tx.occurredAt || new Date().toISOString(),
                tx.goalNameSnapshot || null,
                tx.operationType || (tx.kind === 'withdrawal' ? 'Withdrawal' : 'Added Savings')
              );
            }
          } else if (Array.isArray(source.goals)) {
            await db.runAsync('DELETE FROM goal_transactions');
            const importedAt = new Date().toISOString();
            for (const goal of source.goals) {
              if (goal.savedMinor <= 0) continue;
              await db.runAsync(
                'INSERT INTO goal_transactions (goal_id, kind, amount_minor, occurred_at, note, created_at) VALUES (?, ?, ?, ?, ?, ?)',
                goal.id,
                'deposit',
                goal.savedMinor,
                importedAt,
                'Opening balance imported from a legacy backup',
                importedAt
              );
            }
          } else {
            await db.runAsync('DELETE FROM goal_transactions');
          }
          if (source.budgets && typeof source.budgets === 'object') {
            await db.runAsync('DELETE FROM category_budgets');
            for (const [cat, amt] of Object.entries(source.budgets)) {
              await db.runAsync('INSERT INTO category_budgets (category, amount_minor) VALUES (?,?)', cat, amt);
            }
          } else {
            await db.runAsync('DELETE FROM category_budgets');
          }
          if (Array.isArray(source.zeroSpendDays)) {
            await db.runAsync('DELETE FROM zero_spend_days');
            for (const dateKey of source.zeroSpendDays) {
              if (!/^\d{4}-\d{2}-\d{2}$/.test(String(dateKey))) continue;
              await db.runAsync('INSERT INTO zero_spend_days (date_key, created_at) VALUES (?, ?)', String(dateKey), new Date().toISOString());
            }
          } else {
            await db.runAsync('DELETE FROM zero_spend_days');
          }

          const targetMode = source.preferences?.budgetingMode ?? preferences.budgetingMode;
          if (
            targetMode === 'no_cycle' &&
            (!source.preferences ||
              source.preferences.noCycleOpeningBalanceMinor === undefined ||
              source.preferences.noCycleExpensesThroughId === undefined ||
              source.preferences.noCycleIncomesThroughId === undefined ||
              source.preferences.noCycleGoalTransactionsThroughId === undefined)
          ) {
            const cutoffs = await getTransactionIdCutoffs(db);
            await db.runAsync(
              `UPDATE preferences SET no_cycle_opening_balance_minor=?,
                no_cycle_expenses_through_id=?, no_cycle_incomes_through_id=?,
                no_cycle_goal_transactions_through_id=?, monthly_effective_at=NULL WHERE id=1`,
              currentAvailableBalance,
              cutoffs.expensesThroughId,
              cutoffs.incomesThroughId,
              cutoffs.goalTransactionsThroughId
            );
          }
        });
      };

      restoreInProgressRef.current = true;
      try {
        await applyPayload(payload);
        await refresh();
        await resetBudgetAlertBaseline();
        await reconcileDailyCheckInNotification(
          payload.preferences?.dailyCheckInEnabled ?? preferences.dailyCheckInEnabled,
          payload.preferences?.dailyCheckInHour ?? preferences.dailyCheckInHour,
          payload.preferences?.dailyCheckInMinute ?? preferences.dailyCheckInMinute
        ).catch(() => undefined);
        restoreInProgressRef.current = false;
      } catch (error) {
        try {
          const previousPayload = JSON.parse(currentSnapshot) as typeof payload;
          await applyPayload(previousPayload);
          await refresh();
          await resetBudgetAlertBaseline();
        } catch (rollbackError) {
          restoreInProgressRef.current = false;
          throw new Error(
            `The import failed, and rollback also failed${rollbackError instanceof Error ? `: ${rollbackError.message}` : '.'}`
          );
        }
        restoreInProgressRef.current = false;
        throw new Error(
          error instanceof Error
            ? `The import failed, and the previous local data was restored. Reason: ${error.message}`
            : 'The import failed, and the previous local data was restored.'
        );
      }
    },
    [budgets, db, expenses, goalRecords, incomes, preferences, goalTransactions, refresh, resetBudgetAlertBaseline, tutorialMode, zeroSpendDays]
  );

  const value = useMemo(
    () => ({
      ready,
      error,
      retry: refresh,
      preferences,
      expenses,
      incomes,
      goals,
      goalRecords,
      goalTransactions,
      budgets,
      zeroSpendDays,
      tutorialMode,
      savePreferences,
      startTutorial,
      setTutorialStep,
      finishTutorial,
      addExpense,
      updateExpense,
      removeExpense,
      addIncome,
      updateIncome,
      removeIncome,
      saveGoal,
      updateGoal,
      addToGoal,
      withdrawFromGoal,
      removeGoal,
      saveBudget,
      logZeroSpendDay,
      removeZeroSpendDay,
      resetAllData,
      restoreBackup,
      budgetAlert,
      markBudgetAlertPresented,
      dismissBudgetAlert,
    }),
    [
      ready,
      error,
      refresh,
      preferences,
      expenses,
      incomes,
      goals,
      goalRecords,
      goalTransactions,
      budgets,
      zeroSpendDays,
      tutorialMode,
      savePreferences,
      startTutorial,
      setTutorialStep,
      finishTutorial,
      addExpense,
      updateExpense,
      removeExpense,
      addIncome,
      updateIncome,
      removeIncome,
      saveGoal,
      updateGoal,
      addToGoal,
      withdrawFromGoal,
      removeGoal,
      saveBudget,
      logZeroSpendDay,
      removeZeroSpendDay,
      resetAllData,
      restoreBackup,
      budgetAlert,
      markBudgetAlertPresented,
      dismissBudgetAlert,
    ]
  );

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useFinance() {
  const context = useContext(StoreContext);
  if (!context) throw new Error('useFinance must be used inside DatabaseProvider');
  return context;
}
