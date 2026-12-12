import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import {
  advanceMonthlyRollover,
  buildActivityRecords,
  calculateBudgetSummary,
  calculateCycleLedgerTotals,
  calculateNoCycleSummary,
  calculateRolloverForAvailableBalance,
  categoryBreakdown,
  cycleStart,
  generateBackupJSON,
  localDateKey,
  monthlySpendTrend,
  nextCycleStart,
  validateBackupPayload,
} from './finance.mjs';

function createSandbox() {
  const db = new DatabaseSync(':memory:');
  db.exec(`
    CREATE TABLE expenses (id INTEGER PRIMARY KEY, amount_minor INTEGER NOT NULL, category TEXT NOT NULL, occurred_at TEXT NOT NULL);
    CREATE TABLE incomes (id INTEGER PRIMARY KEY, amount_minor INTEGER NOT NULL, source TEXT NOT NULL, occurred_at TEXT NOT NULL);
    CREATE TABLE goal_transactions (id INTEGER PRIMARY KEY, goal_id INTEGER NOT NULL, kind TEXT NOT NULL, amount_minor INTEGER NOT NULL, occurred_at TEXT NOT NULL);
    CREATE TABLE rollover_state (id INTEGER PRIMARY KEY CHECK(id=1), cycle_start TEXT NOT NULL, rollover_minor INTEGER NOT NULL);
  `);
  return db;
}

function dateAt(year, month, day, hour = 12) {
  return new Date(year, month, day, hour).toISOString();
}

function ledgerRows(db) {
  return {
    expenses: db.prepare('SELECT id, amount_minor AS amountMinor, category, occurred_at AS occurredAt FROM expenses').all(),
    incomes: db.prepare('SELECT id, amount_minor AS amountMinor, source, occurred_at AS occurredAt FROM incomes').all(),
    goalTransactions: db.prepare('SELECT id, goal_id AS goalId, kind, amount_minor AS amountMinor, occurred_at AS occurredAt FROM goal_transactions').all(),
  };
}

function advanceFromState(db, targetDate, allowanceMinor, cycleStartDay = 1) {
  const targetCycleStart = cycleStart(targetDate, cycleStartDay);
  const rows = ledgerRows(db);
  const stored = db.prepare('SELECT cycle_start, rollover_minor FROM rollover_state WHERE id=1').get();
  const state = advanceMonthlyRollover({
    rolloverMinor: stored?.rollover_minor ?? 0,
    cycleStartDate: stored?.cycle_start ?? targetCycleStart,
    targetCycleStartDate: targetCycleStart,
    cycleStartDay,
    allowanceMinor,
    ...rows,
  });
  db.prepare(
    'INSERT INTO rollover_state (id, cycle_start, rollover_minor) VALUES (1, ?, ?) ON CONFLICT(id) DO UPDATE SET cycle_start=excluded.cycle_start, rollover_minor=excluded.rollover_minor'
  ).run(state.cycleStartDate, state.rolloverMinor);
  return state;
}

test('isolated SQLite sandbox rolls three consecutive cycles forward from real finance helpers', () => {
  const db = createSandbox();
  try {
    db.prepare('INSERT INTO incomes VALUES (?, ?, ?, ?)').run(1, 200_000, 'Scholarship', dateAt(2026, 9, 15));
    db.prepare('INSERT INTO expenses VALUES (?, ?, ?, ?)').run(1, 700_000, 'Food', dateAt(2026, 9, 20));
    db.prepare('INSERT INTO goal_transactions VALUES (?, ?, ?, ?, ?)').run(1, 1, 'deposit', 100_000, dateAt(2026, 9, 25));

    db.prepare('INSERT INTO incomes VALUES (?, ?, ?, ?)').run(2, 100_000, 'Part-time work', dateAt(2026, 10, 12));
    db.prepare('INSERT INTO expenses VALUES (?, ?, ?, ?)').run(2, 600_000, 'Transport', dateAt(2026, 10, 28));
    db.prepare('INSERT INTO goal_transactions VALUES (?, ?, ?, ?, ?)').run(2, 1, 'deposit', 50_000, dateAt(2026, 10, 30));
    db.prepare('INSERT INTO goal_transactions VALUES (?, ?, ?, ?, ?)').run(3, 1, 'withdrawal', 100_000, dateAt(2026, 10, 30));

    db.prepare('INSERT INTO incomes VALUES (?, ?, ?, ?)').run(3, 50_000, 'Refund', dateAt(2026, 11, 30));
    db.prepare('INSERT INTO expenses VALUES (?, ?, ?, ?)').run(3, 1_200_000, 'Study', dateAt(2026, 11, 30, 23));
    db.prepare('INSERT INTO goal_transactions VALUES (?, ?, ?, ?, ?)').run(4, 1, 'deposit', 20_000, dateAt(2026, 11, 30, 23));
    db.prepare('INSERT INTO goal_transactions VALUES (?, ?, ?, ?, ?)').run(5, 1, 'withdrawal', 20_000, dateAt(2026, 11, 30, 23));

    const recordsBefore = {
      expenses: db.prepare('SELECT COUNT(*) AS n FROM expenses').get().n,
      incomes: db.prepare('SELECT COUNT(*) AS n FROM incomes').get().n,
      savings: db.prepare('SELECT COUNT(*) AS n FROM goal_transactions').get().n,
    };
    const openingCycle = new Date(2026, 9, 1);
    db.prepare('INSERT INTO rollover_state VALUES (1, ?, ?)').run(localDateKey(openingCycle), 0);
    const january = new Date(2027, 0, 1);
    const state = advanceFromState(db, january, 1_000_000);
    assert.deepEqual(state.transitions.map((transition) => transition.closingMinor), [
      400_000,
      950_000,
      800_000,
    ]);
    assert.equal(state.rolloverMinor, 800_000);
    assert.equal(state.transitions.length, 3);

    const rows = ledgerRows(db);
    const currentStart = cycleStart(january, 1);
    const totals = calculateCycleLedgerTotals({
      cycleStartDate: currentStart,
      cycleEndDate: nextCycleStart(currentStart, 1),
      ...rows,
    });
    const summary = calculateBudgetSummary({
      allowanceMinor: 1_000_000,
      rolloverMinor: state.rolloverMinor,
      incomes: rows.incomes,
      cycleStartDate: currentStart,
      cycleThroughDate: january,
      expenseMinor: totals.expenseMinor,
      savingsActivityMinor: totals.savingsActivityMinor,
    });
    assert.equal(summary.allowanceMinor + summary.rolloverMinor, 1_800_000);
    assert.equal(summary.availableMinor, 1_800_000);

    const history = rows.expenses.filter((expense) => expense.occurredAt < dateAt(2027, 0, 1));
    assert.equal(
      categoryBreakdown(history, openingCycle, new Date(2026, 11, 31))
        .reduce((sum, item) => sum + item.totalMinor, 0),
      2_500_000
    );
    assert.ok(monthlySpendTrend(history, openingCycle, new Date(2026, 11, 31)).length > 0);
    assert.equal(
      buildActivityRecords({ expenses: rows.expenses, incomes: rows.incomes, goalTransactions: rows.goalTransactions }).length,
      recordsBefore.expenses + recordsBefore.incomes + recordsBefore.savings
    );

    const restartedState = advanceFromState(db, january, 1_000_000);
    assert.deepEqual(restartedState.transitions, []);
    assert.equal(restartedState.rolloverMinor, state.rolloverMinor);
    assert.deepEqual({
      expenses: db.prepare('SELECT COUNT(*) AS n FROM expenses').get().n,
      incomes: db.prepare('SELECT COUNT(*) AS n FROM incomes').get().n,
      savings: db.prepare('SELECT COUNT(*) AS n FROM goal_transactions').get().n,
    }, recordsBefore);

    const backup = JSON.parse(generateBackupJSON(
      { currency: 'INR', allowanceMinor: 1_000_000, budgetingMode: 'monthly_cycle' },
      rows.expenses.map((row) => ({ ...row, title: 'Sandbox', reflection: null, note: null })),
      [{ id: 1, name: 'Sandbox goal', targetMinor: 300_000, savedMinor: 50_000, createdAt: dateAt(2026, 9, 25), deletedAt: null }],
      { Food: 500_000 },
      [],
      rows.incomes.map((row) => ({ ...row, title: row.source, note: null })),
      rows.goalTransactions.map((row) => ({ ...row, goalNameSnapshot: 'Goal', operationType: row.kind === 'deposit' ? 'Added Savings' : 'Withdrawal', note: null }))
    ));
    assert.doesNotThrow(() => validateBackupPayload(backup));
  } finally {
    db.close();
  }
});

test('isolated sandbox carries zero and negative closes, boundary activity, and non-first reset days', () => {
  const zero = advanceMonthlyRollover({
    cycleStartDate: new Date(2026, 0, 1),
    targetCycleStartDate: new Date(2026, 1, 1),
    allowanceMinor: 100_000,
    expenses: [{ id: 1, amountMinor: 100_000, occurredAt: dateAt(2026, 0, 31, 23) }],
  });
  assert.equal(zero.rolloverMinor, 0);

  const deficit = advanceMonthlyRollover({
    cycleStartDate: new Date(2026, 0, 1),
    targetCycleStartDate: new Date(2026, 2, 1),
    allowanceMinor: 100_000,
    expenses: [
      { id: 2, amountMinor: 120_000, occurredAt: dateAt(2026, 0, 31, 23) },
      { id: 3, amountMinor: 30_000, occurredAt: dateAt(2026, 1, 28, 23) },
    ],
  });
  assert.deepEqual(deficit.transitions.map((transition) => transition.closingMinor), [-20_000, 50_000]);
  assert.equal(deficit.rolloverMinor, 50_000);

  const differentReset = advanceMonthlyRollover({
    cycleStartDate: new Date(2026, 0, 15),
    targetCycleStartDate: new Date(2026, 2, 15),
    cycleStartDay: 15,
    allowanceMinor: 100_000,
    incomes: [
      { id: 4, amountMinor: 25_000, occurredAt: dateAt(2026, 1, 14) },
      { id: 5, amountMinor: 40_000, occurredAt: dateAt(2026, 1, 15) },
    ],
    goalTransactions: [
      { id: 6, kind: 'deposit', amountMinor: 20_000, occurredAt: dateAt(2026, 1, 15) },
      { id: 7, kind: 'withdrawal', amountMinor: 5_000, occurredAt: dateAt(2026, 1, 14, 23) },
    ],
  });
  assert.equal(differentReset.transitions[0].closingMinor, 130_000);
  assert.equal(differentReset.transitions[1].closingMinor, 250_000);
});

test('immediate No Fixed Cycle return preserves balance, and scheduled activation adds its allowance once', () => {
  const monthlyCycleStart = new Date(2026, 4, 1);
  const currentDate = new Date(2026, 4, 20);
  const expenses = [{ id: 1, amountMinor: 150_000, occurredAt: dateAt(2026, 4, 10) }];
  const incomes = [{ id: 1, amountMinor: 50_000, occurredAt: dateAt(2026, 4, 12) }];
  const goalTransactions = [
    { id: 1, kind: 'deposit', amountMinor: 30_000, occurredAt: dateAt(2026, 4, 15) },
    { id: 2, kind: 'withdrawal', amountMinor: 10_000, occurredAt: dateAt(2026, 4, 18) },
  ];
  const noCycle = calculateNoCycleSummary({
    openingBalanceMinor: 500_000,
    expensesThroughId: 0,
    incomesThroughId: 0,
    goalTransactionsThroughId: 0,
    expenses,
    incomes,
    goalTransactions,
  });
  const totals = calculateCycleLedgerTotals({
    cycleStartDate: monthlyCycleStart,
    cycleEndDate: nextCycleStart(monthlyCycleStart, 1),
    expenses,
    incomes,
    goalTransactions,
  });
  const reopenedRollover = calculateRolloverForAvailableBalance({
    availableMinor: noCycle.availableMinor,
    allowanceMinor: 300_000,
    cycleTotals: totals,
  });
  const resumed = calculateBudgetSummary({
    allowanceMinor: 300_000,
    rolloverMinor: reopenedRollover,
    incomes,
    cycleStartDate: monthlyCycleStart,
    cycleThroughDate: currentDate,
    expenseMinor: totals.expenseMinor,
    savingsActivityMinor: totals.savingsActivityMinor,
  });
  assert.equal(resumed.availableMinor, noCycle.availableMinor);
  assert.equal(resumed.expenseMinor, 150_000);

  const scheduledRollover = calculateRolloverForAvailableBalance({
    availableMinor: noCycle.availableMinor,
    cycleTotals: totals,
    allowanceAlreadyIncluded: false,
  });
  const scheduled = calculateBudgetSummary({
    allowanceMinor: 300_000,
    rolloverMinor: scheduledRollover,
    incomes,
    cycleStartDate: monthlyCycleStart,
    cycleThroughDate: currentDate,
    expenseMinor: totals.expenseMinor,
    savingsActivityMinor: totals.savingsActivityMinor,
  });
  assert.equal(scheduled.availableMinor, noCycle.availableMinor + 300_000);
});
