import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import {
  generateBackupJSON,
  reconcileGoalBalances,
  validateBackupPayload,
} from './finance.mjs';

const demoPath = path.join(process.cwd(), 'demo-backups', 'presentation-demo-backup.json');

function createIsolatedDatabase() {
  const db = new DatabaseSync(':memory:');
  db.exec(`
    PRAGMA foreign_keys = ON;
    CREATE TABLE preferences (
      id INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      currency TEXT NOT NULL,
      allowance_minor INTEGER NOT NULL,
      cycle_start_day INTEGER NOT NULL,
      budgeting_mode TEXT NOT NULL,
      no_cycle_opening_balance_minor INTEGER NOT NULL,
      no_cycle_expenses_through_id INTEGER NOT NULL,
      no_cycle_incomes_through_id INTEGER NOT NULL,
      no_cycle_goal_transactions_through_id INTEGER NOT NULL,
      monthly_effective_at TEXT,
      theme_mode TEXT NOT NULL,
      pacing_mode TEXT NOT NULL,
      onboarded INTEGER NOT NULL
    );
    CREATE TABLE expenses (id INTEGER PRIMARY KEY, amount_minor INTEGER NOT NULL, title TEXT NOT NULL, category TEXT NOT NULL, occurred_at TEXT NOT NULL, reflection TEXT, note TEXT, created_at TEXT NOT NULL);
    CREATE TABLE incomes (id INTEGER PRIMARY KEY, amount_minor INTEGER NOT NULL, title TEXT NOT NULL, source TEXT NOT NULL, occurred_at TEXT NOT NULL, note TEXT, created_at TEXT NOT NULL);
    CREATE TABLE goals (id INTEGER PRIMARY KEY, name TEXT NOT NULL, target_minor INTEGER NOT NULL, saved_minor INTEGER NOT NULL, created_at TEXT NOT NULL, deleted_at TEXT);
    CREATE TABLE goal_transactions (id INTEGER PRIMARY KEY, goal_id INTEGER NOT NULL, kind TEXT NOT NULL, amount_minor INTEGER NOT NULL, occurred_at TEXT NOT NULL, note TEXT, created_at TEXT NOT NULL, goal_name_snapshot TEXT, operation_type TEXT);
    CREATE TABLE category_budgets (category TEXT PRIMARY KEY, amount_minor INTEGER NOT NULL);
    CREATE TABLE zero_spend_days (date_key TEXT PRIMARY KEY, created_at TEXT NOT NULL);
  `);
  return db;
}

test('backup export round-trips financial records and IDs', () => {
  const preferences = {
    name: 'Test Student',
    currency: 'INR',
    allowanceMinor: 1200000,
    cycleStartDay: 1,
    budgetingMode: 'monthly_cycle',
    noCycleOpeningBalanceMinor: 0,
    noCycleExpensesThroughId: 0,
    noCycleIncomesThroughId: 0,
    noCycleGoalTransactionsThroughAt: 0,
    monthlyEffectiveAt: null,
    themeMode: 'system',
    pacingMode: 'adaptive',
    onboarded: true,
  };
  const expenses = [
    { id: 11, amountMinor: 12550, title: 'Tiffin', category: 'Food', occurredAt: '2026-11-10T06:30:00.000Z', reflection: 'Needed', note: null },
  ];
  const incomes = [
    { id: 21, amountMinor: 900000, title: 'Allowance', source: 'Family transfer', occurredAt: '2026-11-01T06:30:00.000Z', note: null },
  ];
  const goals = [
    { id: 31, name: 'Books', targetMinor: 400000, savedMinor: 50000, createdAt: '2026-11-01T06:30:00.000Z', deletedAt: null },
  ];
  const transactions = [
    { id: 41, goalId: 31, kind: 'deposit', amountMinor: 50000, occurredAt: '2026-11-05T06:30:00.000Z', note: null, goalNameSnapshot: 'Books', operationType: 'Added Savings' },
  ];
  const backup = JSON.parse(generateBackupJSON(preferences, expenses, goals, { Food: 300000 }, ['2026-11-12'], incomes, transactions));
  assert.doesNotThrow(() => validateBackupPayload(backup));

  const restored = backup;
  assert.deepEqual(restored.expenses, expenses);
  assert.deepEqual(restored.incomes, incomes);
  assert.deepEqual(restored.goals, goals);
  assert.deepEqual(restored.goalTransactions, transactions);
  assert.deepEqual(restored.preferences, preferences);
});

test('backup validator rejects malformed records, duplicate IDs, and invalid zero-spend dates', () => {
  assert.throws(() => validateBackupPayload({ app: 'PocketPal', version: 99 }), /Invalid PocketPal backup file/);
  assert.throws(() => validateBackupPayload({ app: 'PocketPal', expenses: [{ id: 1, amountMinor: 100, title: 'Tea', category: 'Invalid', occurredAt: '2026-11-01T10:00:00.000Z' }] }), /Invalid PocketPal backup file/);
  assert.throws(() => validateBackupPayload({ app: 'PocketPal', expenses: [{ id: 1, amountMinor: 100, category: 'Food', occurredAt: '2026-11-01T10:00:00.000Z' }, { id: 1, amountMinor: 200, category: 'Food', occurredAt: '2026-11-02T10:00:00.000Z' }] }), /Invalid PocketPal backup file/);
  assert.throws(() => validateBackupPayload({ app: 'PocketPal', incomes: [{ id: 1, amountMinor: 100, title: 'Allowance', source: 'Family transfer', occurredAt: '2026-11-01T10:00:00.000Z' }, { id: 1, amountMinor: 200, title: 'Top-up', source: 'Allowance', occurredAt: '2026-11-02T10:00:00.000Z' }] }), /Invalid PocketPal backup file/);
  assert.throws(() => validateBackupPayload({ app: 'PocketPal', zeroSpendDays: ['2026-02-30'] }), /Invalid PocketPal backup file/);
  assert.throws(() => validateBackupPayload({ app: 'PocketPal', zeroSpendDays: ['2026-11-01', '2026-11-01'] }), /Invalid PocketPal backup file/);
});

test('presentation backup is importable and financially reconciles through an isolated database', () => {
  assert.ok(fs.existsSync(demoPath), 'presentation backup must exist');
  const backup = JSON.parse(fs.readFileSync(demoPath, 'utf8'));
  assert.doesNotThrow(() => validateBackupPayload(backup));

  const db = createIsolatedDatabase();
  for (const expense of backup.expenses) {
    db.prepare('INSERT INTO expenses (id, amount_minor, title, category, occurred_at, reflection, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(expense.id, expense.amountMinor, expense.title, expense.category, expense.occurredAt, expense.reflection ?? null, expense.note ?? null, expense.occurredAt);
  }
  for (const income of backup.incomes) {
    db.prepare('INSERT INTO incomes (id, amount_minor, title, source, occurred_at, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)').run(income.id, income.amountMinor, income.title, income.source, income.occurredAt, income.note ?? null, income.occurredAt);
  }
  for (const goal of backup.goals) {
    db.prepare('INSERT INTO goals (id, name, target_minor, saved_minor, created_at, deleted_at) VALUES (?, ?, ?, ?, ?, ?)').run(goal.id, goal.name, goal.targetMinor, goal.savedMinor, goal.createdAt, goal.deletedAt ?? null);
  }
  for (const tx of backup.goalTransactions) {
    db.prepare('INSERT INTO goal_transactions (id, goal_id, kind, amount_minor, occurred_at, note, created_at, goal_name_snapshot, operation_type) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').run(tx.id, tx.goalId, tx.kind, tx.amountMinor, tx.occurredAt, tx.note ?? null, tx.occurredAt, tx.goalNameSnapshot ?? null, tx.operationType ?? null);
  }

  const dbExpenseMinor = db.prepare('SELECT COALESCE(SUM(amount_minor), 0) AS n FROM expenses').get().n;
  const dbIncomeMinor = db.prepare('SELECT COALESCE(SUM(amount_minor), 0) AS n FROM incomes').get().n;
  const ledger = reconcileGoalBalances(backup.goals, backup.goalTransactions);
  const savingsReservedMinor = Object.values(ledger).reduce((sum, value) => sum + Math.max(0, value), 0);

  assert.equal(dbExpenseMinor, backup.expenses.reduce((sum, row) => sum + row.amountMinor, 0));
  assert.equal(dbIncomeMinor, backup.incomes.reduce((sum, row) => sum + row.amountMinor, 0));
  assert.equal(savingsReservedMinor, Object.values(ledger).reduce((sum, value) => sum + value, 0));
  db.close();

  const earliest = backup.expenses.concat(backup.incomes).concat(backup.goalTransactions).map((row) => Date.parse(row.occurredAt)).sort((a, b) => a - b);
  assert.ok(Math.ceil((earliest.at(-1) - earliest[0]) / 86400000) >= 45);
});

test('presentation backup re-export preserves the same financial state', () => {
  const backup = JSON.parse(fs.readFileSync(demoPath, 'utf8'));
  const reexported = JSON.parse(generateBackupJSON(
    backup.preferences,
    backup.expenses,
    backup.goals,
    backup.budgets,
    backup.zeroSpendDays,
    backup.incomes,
    backup.goalTransactions
  ));

  assert.deepEqual(reexported.preferences, backup.preferences);
  assert.deepEqual(reexported.expenses, backup.expenses);
  assert.deepEqual(reexported.incomes, backup.incomes);
  assert.deepEqual(reexported.goals, backup.goals);
  assert.deepEqual(reexported.goalTransactions, backup.goalTransactions);
  assert.deepEqual(reexported.budgets, backup.budgets);
  assert.deepEqual(reexported.zeroSpendDays, backup.zeroSpendDays);
});
