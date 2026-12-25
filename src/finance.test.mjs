import test from 'node:test';
import assert from 'node:assert/strict';
import {
  allowanceProgress,
  advanceMonthlyRollover,
  calculateDailyAverageMinor,
  elapsedCycleDays,
  budgetAlertSeverity,
  budgetThresholdCrossing,
  applyGoalBalanceChange,
  buildActivityRecords,
  calculateBudgetSummary,
  calculateRolloverForAvailableBalance,
  calculateNoCycleSummary,
  calculateDailyPace,
  calculateLoggingStreak,
  calculateSpendingProfile,
  calendarWeeklySpendTrend,
  categoryBreakdown,
  categoryColor,
  currencyDigits,
  cycleStart,
  dailySpendTrend,
  describeActivityRecord,
  formatMoney,
  generateBackupJSON,
  generateExpensesCSV,
  incomeSourceFilterOptions,
  getBudgetModeState,
  isNoCycleBudgetActive,
  goalLedgerSummary,
  goalLedgerSummaryForPeriod,
  localDateKey,
  monthCalendarData,
  monthlySpendTrend,
  nextCycleStart,
  reconcileGoalBalances,
  remainingAllowance,
  sumExpenses,
  sumReservedSavingsMinor,
  sumIncome,
  normalizeTransactionDescription,
  toMinorUnits,
  validateBackupPayload,
  validateExpense,
  weeklySpendTrend,
} from './finance.mjs';
import { detectBudgetAlertTransition } from './budget-alerts.mjs';

test('detects exact and negative budget thresholds and prioritizes the highest crossing', () => {
  assert.equal(budgetAlertSeverity(2000, 10000), 'low');
  assert.equal(budgetAlertSeverity(1999, 10000), 'low');
  assert.equal(budgetAlertSeverity(1000, 10000), 'critical');
  assert.equal(budgetAlertSeverity(999, 10000), 'critical');
  assert.equal(budgetAlertSeverity(0, 10000), 'exhausted');
  assert.equal(budgetAlertSeverity(-500, 10000), 'exhausted');
  assert.equal(budgetThresholdCrossing(3000, -500, 10000), 'exhausted');
  assert.equal(budgetThresholdCrossing(1500, 900, 10000), 'critical');
  assert.equal(budgetThresholdCrossing(2500, 1500, 10000), 'low');
  assert.equal(budgetThresholdCrossing(1500, 2000, 10000), null);
});

test('exhaustion transitions re-arm after recovery and do not repeat while exhausted', () => {
  const state = (availableMinor) => ({
    mode: 'no_cycle',
    episodeId: 'no-cycle',
    availableMinor,
    denominatorMinor: 10_000,
  });
  assert.equal(detectBudgetAlertTransition(state(10_000), state(5_000)), null);
  assert.equal(detectBudgetAlertTransition(state(5_000), state(0))?.threshold, 'exhausted');
  assert.equal(detectBudgetAlertTransition(state(0), state(-500)), null);
  assert.deepEqual(detectBudgetAlertTransition(state(-500), state(1)), {
    threshold: null,
    exhausted: false,
    recovered: true,
  });
  assert.equal(detectBudgetAlertTransition(state(1), state(-1))?.threshold, 'exhausted');
  assert.equal(detectBudgetAlertTransition(state(-1), state(-2)), null);
});

test('Monthly Cycle exhaustion transitions use the authoritative income, expense, and savings summary', () => {
  const start = new Date(2026, 10, 1);
  const through = new Date(2026, 10, 28);
  const snapshot = ({ expenses = [], incomes = [], savingsReservedMinor = 0 }) => {
    const expenseMinor = sumExpenses(expenses, start, through);
    const summary = calculateBudgetSummary({
      allowanceMinor: 10_000,
      incomes,
      cycleStartDate: start,
      cycleThroughDate: through,
      expenseMinor,
      savingsReservedMinor,
    });
    return {
      mode: 'monthly_cycle',
      episodeId: `monthly-${localDateKey(start)}`,
      availableMinor: summary.adjustedCycleBudgetMinor - summary.expenseMinor - summary.savingsReservedMinor,
      denominatorMinor: summary.adjustedCycleBudgetMinor,
    };
  };

  const positive = snapshot({
    expenses: [{ amountMinor: 9_000, occurredAt: '2026-11-12T12:00:00.000Z' }],
    incomes: [{ amountMinor: 1_000, source: 'Scholarship', occurredAt: '2026-11-15T12:00:00.000Z' }],
  });
  const exhaustedByExpenseEdit = snapshot({
    expenses: [{ amountMinor: 12_000, occurredAt: '2026-11-12T12:00:00.000Z' }],
    incomes: [{ amountMinor: 1_000, source: 'Scholarship', occurredAt: '2026-11-15T12:00:00.000Z' }],
  });
  assert.equal(positive.availableMinor, 2_000);
  assert.equal(detectBudgetAlertTransition(positive, exhaustedByExpenseEdit)?.threshold, 'exhausted');
  assert.equal(detectBudgetAlertTransition(exhaustedByExpenseEdit, snapshot({
    expenses: [{ amountMinor: 9_000, occurredAt: '2026-11-12T12:00:00.000Z' }],
    incomes: [{ amountMinor: 1_000, source: 'Scholarship', occurredAt: '2026-11-15T12:00:00.000Z' }],
  }))?.recovered, true);

  const exhaustedBySavingsAllocation = snapshot({ savingsReservedMinor: 10_000 });
  const exhaustedBySavingsEdit = snapshot({ savingsReservedMinor: 11_000 });
  assert.equal(exhaustedBySavingsAllocation.availableMinor, 0);
  assert.equal(detectBudgetAlertTransition(snapshot({ savingsReservedMinor: 9_000 }), exhaustedBySavingsEdit)?.threshold, 'exhausted');
  assert.equal(detectBudgetAlertTransition(positive, snapshot({
    expenses: [{ amountMinor: 9_500, occurredAt: '2026-11-12T12:00:00.000Z' }],
    incomes: [
      { amountMinor: 1_000, source: 'Allowance', occurredAt: '2026-11-15T12:00:00.000Z' },
      { amountMinor: 1_000, source: 'Freelance', occurredAt: '2026-11-16T12:00:00.000Z' },
    ],
  })), null);
});

test('No Fixed Cycle mutations use the authoritative ledger and re-arm on income or savings withdrawals', () => {
  const snapshot = ({ expenses = [], incomes = [], goalTransactions = [] }) => {
    const summary = calculateNoCycleSummary({
      openingBalanceMinor: 10_000,
      expensesThroughId: 0,
      incomesThroughId: 0,
      goalTransactionsThroughId: 0,
      expenses,
      incomes,
      goalTransactions,
    });
    return {
      mode: 'no_cycle',
      episodeId: 'no-cycle',
      availableMinor: summary.availableMinor,
      denominatorMinor: Math.max(
        0,
        summary.openingBalanceMinor + summary.incomeMinor + summary.savingsWithdrawnMinor - summary.savingsAllocatedMinor
      ),
    };
  };

  const positive = snapshot({ expenses: [{ id: 1, amountMinor: 9_000 }] });
  const exhausted = snapshot({ expenses: [{ id: 1, amountMinor: 11_000 }] });
  const restoredByIncomeAddition = snapshot({
    expenses: [{ id: 1, amountMinor: 11_000 }],
    incomes: [{ id: 1, amountMinor: 2_000, source: 'Part-time work' }],
  });
  assert.equal(detectBudgetAlertTransition(positive, exhausted)?.threshold, 'exhausted');
  assert.equal(detectBudgetAlertTransition(exhausted, restoredByIncomeAddition)?.recovered, true);
  assert.equal(detectBudgetAlertTransition(restoredByIncomeAddition, exhausted)?.threshold, 'exhausted');

  const beforeWithdrawal = snapshot({
    goalTransactions: [{ id: 1, amountMinor: 11_000, kind: 'deposit' }],
  });
  const afterWithdrawal = snapshot({
    goalTransactions: [
      { id: 1, amountMinor: 11_000, kind: 'deposit' },
      { id: 2, amountMinor: 2_000, kind: 'withdrawal' },
    ],
  });
  assert.equal(detectBudgetAlertTransition(beforeWithdrawal, afterWithdrawal)?.recovered, true);
});

test('bulk changes are evaluated as one committed balance and cycle changes do not cross-trigger', () => {
  const state = (mode, episodeId, availableMinor) => ({
    mode,
    episodeId,
    availableMinor,
    denominatorMinor: 10_000,
  });
  assert.equal(detectBudgetAlertTransition(state('no_cycle', 'no-cycle', -1), state('no_cycle', 'no-cycle', 2_000))?.recovered, true);
  assert.equal(detectBudgetAlertTransition(state('monthly_cycle', 'monthly-2026-11-01', 1), state('monthly_cycle', 'monthly-2026-12-01', -1)), null);
});

test('historical Monthly Cycle records and an already-exhausted restart do not fabricate new transitions', () => {
  const start = new Date(2026, 10, 5);
  const currentCycle = (expenses, cycleStartDate = start) => {
    const summary = calculateBudgetSummary({
      allowanceMinor: 10_000,
      cycleStartDate,
      cycleThroughDate: new Date(2026, 10, 28),
      expenseMinor: sumExpenses(expenses, cycleStartDate, new Date(2026, 10, 28)),
    });
    return {
      mode: 'monthly_cycle',
      episodeId: `monthly-${localDateKey(cycleStartDate)}`,
      availableMinor: summary.adjustedCycleBudgetMinor - summary.expenseMinor - summary.savingsReservedMinor,
      denominatorMinor: summary.adjustedCycleBudgetMinor,
    };
  };
  const historicalExpense = [{ id: 1, amountMinor: 12_000, occurredAt: '2026-11-04T12:00:00.000Z' }];
  const current = currentCycle(historicalExpense);
  assert.equal(current.availableMinor, 10_000);
  assert.equal(detectBudgetAlertTransition(current, current), null);

  const exhausted = { ...current, availableMinor: -1 };
  assert.equal(detectBudgetAlertTransition(exhausted, exhausted), null);
  const nextCycleStart = new Date(2026, 11, 5);
  assert.equal(detectBudgetAlertTransition(exhausted, currentCycle([], nextCycleStart)), null);
});

test('converts currency to integer minor units without floating point drift', () => {
  assert.equal(toMinorUnits(12.34), 1234);
  assert.equal(toMinorUnits(0.1 + 0.2), 30);
  assert.equal(toMinorUnits(-1), null);
  assert.equal(toMinorUnits(Number.NaN), null);
});

test('formats currency and remains usable for unsupported locale data', () => {
  assert.match(formatMoney(125050, 'INR'), /1,250/);
  assert.equal(formatMoney(0, 'INR').includes('0'), true);
});

test('respects currencies with zero, two, and three fractional digits', () => {
  assert.equal(currencyDigits('JPY'), 0);
  assert.equal(currencyDigits('INR'), 2);
  assert.equal(currencyDigits('BHD'), 3);
  assert.equal(toMinorUnits(100, 'JPY'), 100);
  assert.equal(toMinorUnits(1.234, 'BHD'), 1234);
});

test('normalizes missing descriptions with transaction-specific defaults', () => {
  for (const missing of [undefined, null, '', ' \t\r\n ']) {
    assert.equal(normalizeTransactionDescription(missing, 'Unspecified Expense'), 'Unspecified Expense');
    assert.equal(normalizeTransactionDescription(missing, 'Unspecified Income'), 'Unspecified Income');
  }
  assert.equal(normalizeTransactionDescription('Coffee', 'Unspecified Expense'), 'Coffee');
  assert.equal(normalizeTransactionDescription(' Scholarship payment ', 'Unspecified Income'), 'Scholarship payment');
});

test('scheduled Monthly Cycle stays in No Fixed Cycle until its effective instant', () => {
  const effectiveAt = '2027-01-01T00:00:00.000Z';
  const preferences = { budgetingMode: 'monthly_cycle', monthlyEffectiveAt: effectiveAt };
  const beforeActivation = getBudgetModeState(preferences, new Date('2026-12-31T23:59:59.999Z'));
  assert.deepEqual(beforeActivation, {
    activeMode: 'no_cycle',
    scheduledMode: 'monthly_cycle',
    effectiveAt: new Date(effectiveAt),
  });
  assert.equal(isNoCycleBudgetActive(preferences, new Date('2026-12-31T23:59:59.999Z')), true);
  assert.deepEqual(getBudgetModeState(preferences, new Date(effectiveAt)), {
    activeMode: 'monthly_cycle',
    scheduledMode: null,
    effectiveAt: null,
  });
  assert.equal(isNoCycleBudgetActive(preferences, new Date(effectiveAt)), false);
  assert.deepEqual(
    getBudgetModeState(preferences, new Date('2027-01-02T00:00:00.000Z')),
    getBudgetModeState(preferences, new Date('2027-01-02T00:00:00.000Z')),
    'resolving the same persisted state after a restart is idempotent'
  );
  assert.deepEqual(
    getBudgetModeState(
      { budgetingMode: 'monthly_cycle', monthlyEffectiveAt: '2027-02-01T00:00:00.000Z' },
      new Date('2027-01-15T00:00:00.000Z')
    ).effectiveAt,
    new Date('2027-02-01T00:00:00.000Z'),
    'changing the scheduled date takes effect without changing the active mode'
  );
  assert.deepEqual(
    getBudgetModeState({ budgetingMode: 'no_cycle', monthlyEffectiveAt: null }, new Date(effectiveAt)),
    { activeMode: 'no_cycle', scheduledMode: null, effectiveAt: null },
    'cancelling the scheduled mode keeps No Fixed Cycle active'
  );
  assert.equal(
    isNoCycleBudgetActive({ budgetingMode: 'no_cycle', monthlyEffectiveAt: null }, new Date(2026, 11, 1)),
    true
  );
});

test('switching back immediately restores the existing cycle, reports, and ledger balance', () => {
  const now = new Date(2026, 10, 20, 12);
  const cycleStartDay = 5;
  const cycleStartDate = cycleStart(now, cycleStartDay);
  const nextResetDate = nextCycleStart(now, cycleStartDay);
  const at = (year, month, day) => new Date(year, month, day, 12).toISOString();
  const expenses = [
    { id: 1, title: 'Groceries', category: 'Food', amountMinor: 30_000, occurredAt: at(2026, 10, 8) },
    { id: 2, title: 'Bus pass', category: 'Transport', amountMinor: 20_000, occurredAt: at(2026, 10, 15) },
    { id: 3, title: 'Previous cycle meal', category: 'Food', amountMinor: 10_000, occurredAt: at(2026, 9, 30) },
  ];
  const incomes = [
    { id: 1, title: 'Allowance', source: 'Allowance', amountMinor: 80_000, occurredAt: at(2026, 10, 5) },
    { id: 2, title: 'Scholarship', source: 'Scholarship', amountMinor: 15_000, occurredAt: at(2026, 10, 10) },
    { id: 3, title: 'Previous cycle income', source: 'Part-time work', amountMinor: 50_000, occurredAt: at(2026, 9, 30) },
  ];
  const goals = [{
    id: 7,
    name: 'Books',
    targetMinor: 50_000,
    savedMinor: 15_000,
    createdAt: at(2026, 10, 5),
    deletedAt: null,
  }];
  const goalTransactions = [
    { id: 1, goalId: 7, kind: 'deposit', amountMinor: 20_000, occurredAt: at(2026, 10, 8) },
    { id: 2, goalId: 7, kind: 'withdrawal', amountMinor: 5_000, occurredAt: at(2026, 10, 14) },
  ];
  const originalHistory = JSON.stringify({ expenses, incomes, goals, goalTransactions });
  const summarizeMonthlyCycle = () => {
    const cycleSpent = sumExpenses(expenses, cycleStartDate, now);
    const daysLeft = Math.ceil((nextResetDate.getTime() - now.getTime()) / 86400000);
    const totalCycleDays = Math.round((nextResetDate.getTime() - cycleStartDate.getTime()) / 86400000);
    return calculateBudgetSummary({
      allowanceMinor: 200_000,
      incomes,
      cycleStartDate,
      cycleThroughDate: now,
      expenseMinor: cycleSpent,
      savingsReservedMinor: sumReservedSavingsMinor(reconcileGoalBalances(goals, goalTransactions)),
      totalCycleDays,
      daysLeft,
      pacingMode: 'adaptive',
    });
  };

  const firstMonthlySummary = summarizeMonthlyCycle();
  assert.equal(firstMonthlySummary.adjustedCycleBudgetMinor, 295_000);
  assert.equal(firstMonthlySummary.expenseMinor, 50_000);
  assert.equal(firstMonthlySummary.savingsReservedMinor, 15_000);
  assert.equal(firstMonthlySummary.availableMinor, 230_000);

  const noCyclePreferences = {
    budgetingMode: 'no_cycle',
    cycleStartDay,
    allowanceMinor: 200_000,
    monthlyEffectiveAt: null,
  };
  const whileNoCycle = calculateNoCycleSummary({
    openingBalanceMinor: firstMonthlySummary.availableMinor,
    expensesThroughId: 3,
    incomesThroughId: 3,
    goalTransactionsThroughId: 2,
    expenses,
    incomes,
    goalTransactions,
  });
  assert.equal(whileNoCycle.availableMinor, firstMonthlySummary.availableMinor);
  assert.equal(
    getBudgetModeState(noCyclePreferences, now).activeMode,
    'no_cycle',
    'Monthly-to-No Fixed Cycle switches the active dashboard immediately'
  );

  expenses.push({
    id: 4,
    title: 'Lunch',
    category: 'Food',
    amountMinor: 7_000,
    occurredAt: at(2026, 10, 20),
  });
  incomes.push({
    id: 4,
    title: 'Tutoring',
    source: 'Part-time work',
    amountMinor: 12_000,
    occurredAt: at(2026, 10, 20),
  });
  goalTransactions.push(
    { id: 3, goalId: 7, kind: 'deposit', amountMinor: 5_000, occurredAt: at(2026, 10, 20) },
    { id: 4, goalId: 7, kind: 'withdrawal', amountMinor: 2_000, occurredAt: at(2026, 10, 20) }
  );
  goals[0].savedMinor = 18_000;
  const updatedNoCycle = calculateNoCycleSummary({
    openingBalanceMinor: whileNoCycle.openingBalanceMinor,
    expensesThroughId: 3,
    incomesThroughId: 3,
    goalTransactionsThroughId: 2,
    expenses,
    incomes,
    goalTransactions,
  });
  assert.equal(updatedNoCycle.availableMinor, 232_000);

  const persistedMonthlyPreferences = JSON.parse(JSON.stringify({
    ...noCyclePreferences,
    budgetingMode: 'monthly_cycle',
    monthlyEffectiveAt: null,
  }));
  const afterRestart = getBudgetModeState(persistedMonthlyPreferences, now);
  assert.deepEqual(afterRestart, {
    activeMode: 'monthly_cycle',
    scheduledMode: null,
    effectiveAt: null,
  });

  const restoredMonthlySummary = summarizeMonthlyCycle();
  assert.equal(restoredMonthlySummary.allowanceMinor, 200_000);
  assert.equal(restoredMonthlySummary.incomeTopUpMinor, 107_000);
  assert.equal(restoredMonthlySummary.adjustedCycleBudgetMinor, 307_000);
  assert.equal(restoredMonthlySummary.expenseMinor, 57_000);
  assert.equal(restoredMonthlySummary.savingsReservedMinor, 18_000);
  assert.equal(restoredMonthlySummary.availableMinor, updatedNoCycle.availableMinor);
  assert.ok(allowanceProgress(restoredMonthlySummary.expenseMinor, restoredMonthlySummary.adjustedCycleBudgetMinor) > 0);
  assert.equal(
    allowanceProgress(restoredMonthlySummary.expenseMinor, restoredMonthlySummary.adjustedCycleBudgetMinor),
    57_000 / 307_000
  );
  assert.equal(nextCycleStart(now, persistedMonthlyPreferences.cycleStartDay).getTime(), nextResetDate.getTime());
  assert.equal(restoredMonthlySummary.dailyRoomMinor, Math.round(232_000 / 15));
  assert.equal(
    calculateDailyAverageMinor(57_000, elapsedCycleDays(cycleStartDate, now)),
    Math.round(57_000 / 16)
  );
  assert.equal(sumExpenses(expenses.filter((expense) => expense.category === 'Food'), cycleStartDate, now), 37_000);
  assert.equal(monthlySpendTrend(expenses, cycleStartDate, now).reduce((total, point) => total + point.amountMinor, 0), 57_000);
  assert.equal(
    buildActivityRecords({ expenses, incomes, goals, goalTransactions }).length,
    expenses.length + incomes.length + goalTransactions.length
  );

  const noCycleAgain = calculateNoCycleSummary({
    openingBalanceMinor: restoredMonthlySummary.availableMinor,
    expensesThroughId: 4,
    incomesThroughId: 4,
    goalTransactionsThroughId: 4,
    expenses,
    incomes,
    goalTransactions,
  });
  assert.equal(noCycleAgain.availableMinor, restoredMonthlySummary.availableMinor);
  const restoredAgain = summarizeMonthlyCycle();
  assert.equal(restoredAgain.availableMinor, restoredMonthlySummary.availableMinor);
  const originalRecords = JSON.parse(originalHistory);
  assert.deepEqual(expenses.slice(0, originalRecords.expenses.length), originalRecords.expenses);
  assert.deepEqual(incomes.slice(0, originalRecords.incomes.length), originalRecords.incomes);
  assert.equal(goals[0].id, originalRecords.goals[0].id);
  assert.equal(goals[0].name, originalRecords.goals[0].name);
  assert.equal(goals[0].targetMinor, originalRecords.goals[0].targetMinor);
  assert.equal(goals[0].createdAt, originalRecords.goals[0].createdAt);
  assert.equal(goals[0].deletedAt, originalRecords.goals[0].deletedAt);
  assert.deepEqual(goalTransactions.slice(0, originalRecords.goalTransactions.length), originalRecords.goalTransactions);
  for (const records of [expenses, incomes, goalTransactions]) {
    assert.equal(new Set(records.map((record) => record.id)).size, records.length);
  }

  const backup = JSON.parse(generateBackupJSON({
    name: 'Student',
    currency: 'INR',
    allowanceMinor: 200_000,
    cycleStartDay,
    budgetingMode: 'monthly_cycle',
    monthlyEffectiveAt: null,
    noCycleOpeningBalanceMinor: noCycleAgain.openingBalanceMinor,
    noCycleExpensesThroughId: 4,
    noCycleIncomesThroughId: 4,
    noCycleGoalTransactionsThroughId: 4,
  }, expenses, goals, {}, [], incomes, goalTransactions));
  assert.doesNotThrow(() => validateBackupPayload(backup));
  assert.deepEqual(backup.expenses.map(({ id, occurredAt, category }) => ({ id, occurredAt, category })), expenses.map(({ id, occurredAt, category }) => ({ id, occurredAt, category })));
  assert.deepEqual(backup.incomes.map(({ id, occurredAt, source }) => ({ id, occurredAt, source })), incomes.map(({ id, occurredAt, source }) => ({ id, occurredAt, source })));
  assert.deepEqual(backup.goalTransactions.map(({ id, kind, amountMinor }) => ({ id, kind, amountMinor })), goalTransactions.map(({ id, kind, amountMinor }) => ({ id, kind, amountMinor })));
});

test('budget-mode transitions preserve ledger balances and include all income and savings activity', () => {
  const expenses = [{ id: 1, amountMinor: 3_000, occurredAt: '2026-12-10T12:00:00.000Z' }];
  const incomes = [
    { id: 1, amountMinor: 2_000, source: 'Part-time work', occurredAt: '2026-12-08T12:00:00.000Z' },
    { id: 2, amountMinor: 1_000, source: 'Scholarship', occurredAt: '2026-12-09T12:00:00.000Z' },
  ];
  const goalTransactions = [
    { id: 1, goalId: 7, kind: 'deposit', amountMinor: 5_000, occurredAt: '2026-12-11T12:00:00.000Z' },
    { id: 2, goalId: 7, kind: 'withdrawal', amountMinor: 2_000, occurredAt: '2026-12-12T12:00:00.000Z' },
  ];
  const calculateNoCycleBalance = (openingBalanceMinor, cutoffs = {}) =>
    calculateNoCycleSummary({
      openingBalanceMinor,
      expensesThroughId: cutoffs.expensesThroughId ?? 0,
      incomesThroughId: cutoffs.incomesThroughId ?? 0,
      goalTransactionsThroughId: cutoffs.goalTransactionsThroughId ?? 0,
      expenses,
      incomes,
      goalTransactions,
    });

  const beforeSchedule = calculateNoCycleBalance(50_000);
  const whileScheduled = calculateNoCycleBalance(50_000);
  assert.equal(beforeSchedule.availableMinor, 47_000);
  assert.equal(whileScheduled.availableMinor, beforeSchedule.availableMinor);
  assert.equal(whileScheduled.incomeMinor, 3_000);
  assert.equal(whileScheduled.savingsAllocatedMinor, 5_000);
  assert.equal(whileScheduled.savingsWithdrawnMinor, 2_000);

  const monthlyAtActivation = calculateBudgetSummary({
    allowanceMinor: 20_000,
    incomes,
    cycleStartDate: new Date('2026-12-01T00:00:00.000Z'),
    cycleThroughDate: new Date('2026-12-31T23:59:59.999Z'),
    expenseMinor: 3_000,
    savingsReservedMinor: 3_000,
  });
  assert.equal(monthlyAtActivation.incomeTopUpMinor, 3_000);
  assert.equal(monthlyAtActivation.availableMinor, 17_000);

  const monthlyBalanceBeforeReverse = monthlyAtActivation.availableMinor;
  const afterReverse = calculateNoCycleBalance(monthlyBalanceBeforeReverse, {
    expensesThroughId: 1,
    incomesThroughId: 2,
    goalTransactionsThroughId: 2,
  });
  assert.equal(afterReverse.availableMinor, monthlyBalanceBeforeReverse);
  assert.equal(afterReverse.incomeMinor, 0);
  assert.equal(afterReverse.expenseMinor, 0);
  assert.equal(afterReverse.savingsAllocatedMinor, 0);
  assert.equal(afterReverse.savingsWithdrawnMinor, 0);
});

test('scheduled Monthly Cycle activation carries the available No Fixed Cycle balance once', () => {
  const noCycleAvailableMinor = 50_000;
  const allowanceMinor = 80_000;
  const cycleTotals = { incomeMinor: 0, expenseMinor: 0, savingsActivityMinor: 0 };
  const rolloverMinor = calculateRolloverForAvailableBalance({
    availableMinor: noCycleAvailableMinor,
    cycleTotals,
    allowanceAlreadyIncluded: false,
  });
  assert.equal(rolloverMinor, noCycleAvailableMinor);

  const activated = calculateBudgetSummary({
    allowanceMinor,
    rolloverMinor,
    cycleStartDate: new Date('2027-01-01T00:00:00.000Z'),
    cycleThroughDate: new Date('2027-01-01T12:00:00.000Z'),
  });
  assert.equal(activated.adjustedCycleBudgetMinor, 130_000);
  assert.equal(activated.availableMinor, 130_000);

  const reopened = calculateRolloverForAvailableBalance({
    availableMinor: noCycleAvailableMinor,
    cycleTotals,
    allowanceAlreadyIncluded: false,
  });
  assert.equal(reopened, rolloverMinor, 'reprocessing activation produces the same carry');

  const advanced = advanceMonthlyRollover({
    rolloverMinor,
    cycleStartDate: '2027-01-01',
    targetCycleStartDate: new Date('2027-02-01T00:00:00.000Z'),
    cycleStartDay: 1,
    allowanceMinor,
  });
  assert.equal(advanced.rolloverMinor, 130_000);
  assert.equal(advanced.cycleStartDate, '2027-02-01');
});

test('calculates allowance progress and remaining without exceeding bounds', () => {
  assert.equal(remainingAllowance(10000, 2500), 7500);
  assert.equal(remainingAllowance(10000, 12000), 0);
  assert.equal(allowanceProgress(5000, 10000), 0.5);
  assert.equal(allowanceProgress(12000, 10000), 1);
  assert.equal(allowanceProgress(10, 0), 0);
});

test('builds the cycle budget from base allowance and all eligible in-cycle income', () => {
  const cycleStartDate = new Date(2026, 10, 5);
  const cycleThroughDate = new Date(2026, 10, 20);
  const base = calculateBudgetSummary({ allowanceMinor: 10000 });
  assert.equal(base.allowanceMinor, 10000);
  assert.equal(base.incomeTopUpMinor, 0);
  assert.equal(base.adjustedCycleBudgetMinor, 10000);
  const ordinaryIncome = calculateBudgetSummary({
    allowanceMinor: 10000,
    incomes: [{ amountMinor: 5000, source: 'Scholarship', occurredAt: '2026-11-10T12:00:00.000Z' }],
    cycleStartDate,
    cycleThroughDate,
  });
  assert.equal(ordinaryIncome.incomeTopUpMinor, 5000);
  assert.equal(ordinaryIncome.adjustedCycleBudgetMinor, 15000);

  const incomes = [
    { id: 1, amountMinor: 2000, source: 'Allowance', occurredAt: '2026-11-05T12:00:00.000Z' },
    { id: 2, amountMinor: 1000, source: 'Allowance', occurredAt: '2026-11-20T12:00:00.000Z' },
    { id: 3, amountMinor: 5000, source: 'Scholarship', occurredAt: '2026-11-10T12:00:00.000Z' },
    { id: 4, amountMinor: 6000, source: 'Part-time work', occurredAt: '2026-11-12T12:00:00.000Z' },
    { id: 5, amountMinor: 1500, source: 'Freelance', occurredAt: '2026-11-15T12:00:00.000Z' },
    { id: 6, amountMinor: 2500, source: 'Other', occurredAt: '2026-11-16T12:00:00.000Z' },
    { id: 7, amountMinor: 7000, source: 'Custom source', occurredAt: '2026-11-04T12:00:00.000Z' },
    { id: 8, amountMinor: 8000, source: 'Custom source', occurredAt: '2026-11-21T12:00:00.000Z' },
  ];
  const summary = calculateBudgetSummary({
    allowanceMinor: 10000,
    incomes,
    cycleStartDate,
    cycleThroughDate,
  });

  assert.equal(summary.allowanceMinor, 10000);
  assert.equal(summary.incomeTopUpMinor, 18000);
  assert.equal(summary.adjustedCycleBudgetMinor, 28000);
  assert.equal(summary.availableMinor, 28000);
});

test('activity income subcategory options preserve canonical and custom sources', () => {
  const options = incomeSourceFilterOptions([
    { source: 'Scholarship' },
    { source: 'Part-time work' },
    { source: 'Family transfer' },
    { source: 'Family transfer' },
  ]);
  assert.deepEqual(options, [
    'Allowance',
    'Scholarship',
    'Part-time work',
    'Freelance',
    'Other',
    'Family transfer',
  ]);
});

test('includes every built-in and custom income source independently', () => {
  const sources = ['Allowance', 'Scholarship', 'Part-time work', 'Freelance', 'Other', 'Custom source'];
  for (const source of sources) {
    const summary = calculateBudgetSummary({
      allowanceMinor: 10000,
      incomes: [{ id: 1, amountMinor: 1250, source, occurredAt: '2026-11-10T12:00:00.000Z' }],
      cycleStartDate: new Date(2026, 10, 1),
      cycleThroughDate: new Date(2026, 10, 30),
    });
    assert.equal(summary.incomeTopUpMinor, 1250, `${source} should contribute to extra income`);
    assert.equal(summary.adjustedCycleBudgetMinor, 11250, `${source} should not replace or duplicate the base allowance`);
  }
});

test('shows ₹1,500 extra and ₹13,500 available as the five income sources are added', () => {
  const incomes = [];
  const entries = [
    { source: 'Allowance', amountMinor: 20_000 },
    { source: 'Scholarship', amountMinor: 50_000 },
    { source: 'Part-time work', amountMinor: 30_000 },
    { source: 'Freelance', amountMinor: 40_000 },
    { source: 'Other', amountMinor: 10_000 },
  ];
  const cycleStartDate = new Date(2026, 10, 1);
  const cycleThroughDate = new Date(2026, 10, 28);

  entries.forEach((entry, index) => {
    incomes.push({
      ...entry,
      id: index + 1,
      title: entry.source,
      occurredAt: '2026-11-28T12:00:00.000Z',
    });
    const summary = calculateBudgetSummary({
      allowanceMinor: 1_200_000,
      incomes,
      cycleStartDate,
      cycleThroughDate,
      expenseMinor: 0,
      savingsReservedMinor: 0,
    });

    assert.equal(summary.incomeTopUpMinor, entries.slice(0, index + 1).reduce((total, item) => total + item.amountMinor, 0));
    assert.equal(summary.availableMinor, 1_200_000 + summary.incomeTopUpMinor);
  });

  const finalSummary = calculateBudgetSummary({
    allowanceMinor: 1_200_000,
    incomes,
    cycleStartDate,
    cycleThroughDate,
  });
  assert.equal(finalSummary.incomeTopUpMinor, 150_000);
  assert.equal(finalSummary.availableMinor, 1_350_000);
  assert.equal(
    `Base ${formatMoney(finalSummary.allowanceMinor, 'INR')} + Extra ${formatMoney(finalSummary.incomeTopUpMinor, 'INR')}`,
    'Base ₹12,000.00 + Extra ₹1,500.00'
  );
  assert.equal(formatMoney(finalSummary.availableMinor, 'INR'), '₹13,500.00');
});

test('matches the adjusted-cycle dashboard values for the ₹10,000 + ₹1,500 example', () => {
  const summary = calculateBudgetSummary({
    allowanceMinor: 1_000_000,
    incomes: [
      { id: 1, amountMinor: 150_000, source: 'Allowance', occurredAt: '2026-11-20T12:00:00.000Z' },
    ],
    cycleStartDate: new Date(2026, 10, 1),
    cycleThroughDate: new Date(2026, 10, 24),
    expenseMinor: 404_200,
  });

  assert.equal(summary.allowanceMinor, 1_000_000);
  assert.equal(summary.incomeTopUpMinor, 150_000);
  assert.equal(summary.adjustedCycleBudgetMinor, 1_150_000);
  assert.equal(summary.availableMinor, 745_800);
  assert.ok(Math.abs(allowanceProgress(summary.expenseMinor, summary.adjustedCycleBudgetMinor) - 0.3514782609) < 0.000000001);
});

test('counts distinct income transactions once across source types', () => {
  const summary = calculateBudgetSummary({
    allowanceMinor: 1_000_000,
    incomes: [
      { id: 1, amountMinor: 50_000, source: 'Scholarship', occurredAt: '2026-11-20T12:00:00.000Z' },
      { id: 1, amountMinor: 50_000, source: 'Scholarship', occurredAt: '2026-11-20T12:00:00.000Z' },
      { id: 2, amountMinor: 100_000, source: 'Freelance', occurredAt: '2026-11-21T12:00:00.000Z' },
    ],
    cycleStartDate: new Date(2026, 10, 1),
    cycleThroughDate: new Date(2026, 10, 24),
    expenseMinor: 404_200,
  });

  assert.equal(summary.incomeTopUpMinor, 150_000);
  assert.equal(summary.adjustedCycleBudgetMinor, 1_150_000);
  assert.equal(summary.availableMinor, 745_800);
});

test('recalculates the cycle budget when an eligible income top-up is edited or deleted', () => {
  const cycleStartDate = new Date(2026, 10, 1);
  const cycleThroughDate = new Date(2026, 10, 30);
  const topUp = { id: 1, amountMinor: 150_000, source: 'Allowance', occurredAt: '2026-11-10T12:00:00.000Z' };
  const additionalTopUp = { id: 2, amountMinor: 50_000, source: 'Allowance', occurredAt: '2026-11-12T12:00:00.000Z' };
  const summarize = (incomes) => calculateBudgetSummary({
    allowanceMinor: 1_000_000,
    incomes,
    cycleStartDate,
    cycleThroughDate,
    expenseMinor: 404_200,
  });

  const oneTopUp = summarize([topUp]);
  assert.equal(oneTopUp.adjustedCycleBudgetMinor, 1_150_000);
  assert.equal(oneTopUp.availableMinor, 745_800);

  const twoTopUps = summarize([topUp, additionalTopUp]);
  assert.equal(twoTopUps.adjustedCycleBudgetMinor, 1_200_000);
  assert.equal(twoTopUps.availableMinor, 795_800);

  const afterDeletion = summarize([topUp]);
  assert.equal(afterDeletion.adjustedCycleBudgetMinor, 1_150_000);
  assert.equal(afterDeletion.availableMinor, 745_800);

  const afterEdit = summarize([{ ...topUp, amountMinor: 200_000 }]);
  assert.equal(afterEdit.adjustedCycleBudgetMinor, 1_200_000);
  assert.equal(afterEdit.availableMinor, 795_800);

  const afterSourceEdit = summarize([{ ...topUp, source: 'Freelance' }]);
  assert.equal(afterSourceEdit.incomeTopUpMinor, 150_000);
  assert.equal(afterSourceEdit.adjustedCycleBudgetMinor, 1_150_000);
  assert.equal(afterSourceEdit.availableMinor, 745_800);

  const afterDateEdit = summarize([{ ...topUp, occurredAt: '2026-10-31T12:00:00.000Z' }]);
  assert.equal(afterDateEdit.incomeTopUpMinor, 0);
  assert.equal(afterDateEdit.adjustedCycleBudgetMinor, 1_000_000);
  assert.equal(afterDateEdit.availableMinor, 595_800);

  const withUnchangedSavings = calculateBudgetSummary({
    allowanceMinor: 1_000_000,
    incomes: [{ ...topUp, source: 'Freelance' }],
    cycleStartDate,
    cycleThroughDate,
    expenseMinor: 404_200,
    savingsReservedMinor: 20_000,
  });
  assert.equal(withUnchangedSavings.expenseMinor, 404_200);
  assert.equal(withUnchangedSavings.savingsReservedMinor, 20_000);
  assert.equal(withUnchangedSavings.availableMinor, 725_800);

  const noTopUps = summarize([]);
  assert.equal(noTopUps.adjustedCycleBudgetMinor, 1_000_000);
  assert.equal(noTopUps.availableMinor, 595_800);
});

test('deducts expenses and net savings once from the adjusted budget', () => {
  const cycleStartDate = new Date(2026, 10, 1);
  const cycleThroughDate = new Date(2026, 10, 30);
  const incomes = [{ id: 1, amountMinor: 2000, source: 'Allowance', occurredAt: '2026-11-10T12:00:00.000Z' }];
  const goals = [{ id: 1 }];
  const deposit = { id: 1, goalId: 1, kind: 'deposit', amountMinor: 1000 };
  const withdrawal = { id: 2, goalId: 1, kind: 'withdrawal', amountMinor: 1000 };
  const summarize = (goalTransactions) => {
    const balances = reconcileGoalBalances(goals, goalTransactions);
    const savingsReservedMinor = Object.values(balances).reduce((total, amount) => total + amount, 0);
    return calculateBudgetSummary({
      allowanceMinor: 10000,
      incomes,
      cycleStartDate,
      cycleThroughDate,
      expenseMinor: 3000,
      savingsReservedMinor,
    });
  };

  const afterAllocation = summarize([deposit]);
  assert.equal(afterAllocation.adjustedCycleBudgetMinor, 12000);
  assert.equal(afterAllocation.availableMinor, 8000);
  assert.equal(allowanceProgress(afterAllocation.expenseMinor, afterAllocation.adjustedCycleBudgetMinor), 0.25);

  const afterWithdrawal = summarize([deposit, withdrawal]);
  assert.equal(afterWithdrawal.availableMinor, 9000);
  assert.equal(afterWithdrawal.savingsReservedMinor, 0);
  assert.equal(afterWithdrawal.incomeTopUpMinor, 2000);
});

test('reconciles expenses, active savings reservations, withdrawals, and available Monthly Cycle balance', () => {
  const cycleStartDate = new Date(2026, 10, 1);
  const cycleThroughDate = new Date(2026, 10, 29, 12, 45);
  const allowanceMinor = 1_000_000;
  const incomes = [{
    id: 1,
    amountMinor: 1_400_000,
    source: 'Scholarship',
    occurredAt: '2026-11-10T12:00:00.000Z',
  }];
  const expenses = [{ id: 1, amountMinor: 2_120_000, occurredAt: '2026-11-28T12:00:00.000Z' }];
  const goals = [{ id: 1, deletedAt: null }];
  const goalTransactions = [
    { id: 1, goalId: 1, kind: 'deposit', amountMinor: 300_000 },
    { id: 2, goalId: 1, kind: 'withdrawal', amountMinor: 20_000 },
  ];
  const goalBalances = reconcileGoalBalances(goals, goalTransactions);
  const savingsReservedMinor = sumReservedSavingsMinor(goalBalances);
  const expenseMinor = sumExpenses(expenses, cycleStartDate, cycleThroughDate);
  const withoutReservation = calculateBudgetSummary({
    allowanceMinor,
    incomes,
    cycleStartDate,
    cycleThroughDate,
    expenseMinor,
  });
  const withReservation = calculateBudgetSummary({
    allowanceMinor,
    incomes,
    cycleStartDate,
    cycleThroughDate,
    expenseMinor,
    savingsReservedMinor,
  });

  assert.equal(withoutReservation.adjustedCycleBudgetMinor, 2_400_000);
  assert.equal(withoutReservation.expenseMinor, 2_120_000);
  assert.equal(withoutReservation.availableMinor, 280_000);
  assert.equal(withReservation.savingsReservedMinor, 280_000);
  assert.equal(withReservation.availableMinor, 0);
  assert.equal(
    withReservation.expenseMinor + withReservation.savingsReservedMinor + withReservation.availableMinor,
    withReservation.adjustedCycleBudgetMinor
  );
  assert.equal(allowanceProgress(withReservation.expenseMinor, withReservation.adjustedCycleBudgetMinor), 2_120_000 / 2_400_000);

  const afterWithdrawal = reconcileGoalBalances(goals, [
    ...goalTransactions,
    { id: 3, goalId: 1, kind: 'withdrawal', amountMinor: 280_000 },
  ]);
  const restoredBalance = calculateBudgetSummary({
    allowanceMinor,
    incomes,
    cycleStartDate,
    cycleThroughDate,
    expenseMinor,
    savingsReservedMinor: sumReservedSavingsMinor(afterWithdrawal),
  });
  assert.equal(sumReservedSavingsMinor(afterWithdrawal), 0);
  assert.equal(restoredBalance.availableMinor, 280_000);

  const noCycleSummary = calculateNoCycleSummary({
    openingBalanceMinor: allowanceMinor,
    incomes,
    expenses,
    goalTransactions,
  });
  assert.equal(noCycleSummary.availableMinor, 0);
  const noCycleAfterWithdrawal = calculateNoCycleSummary({
    openingBalanceMinor: allowanceMinor,
    incomes,
    expenses,
    goalTransactions: [
      ...goalTransactions,
      { id: 3, goalId: 1, kind: 'withdrawal', amountMinor: 280_000 },
    ],
  });
  assert.equal(noCycleAfterWithdrawal.availableMinor, 280_000);
});

test('cycle elapsed days and daily average match 29 local elapsed days safely', () => {
  const cycleStartDate = new Date(2026, 10, 1);
  const now = new Date(2026, 10, 29, 12, 45);
  const elapsedDays = elapsedCycleDays(cycleStartDate, now);
  assert.equal(elapsedDays, 29);
  assert.equal(calculateDailyAverageMinor(2_120_000, elapsedDays), 73_103);
  assert.equal(formatMoney(calculateDailyAverageMinor(2_120_000, elapsedDays), 'INR'), '₹731.03');
  assert.equal(elapsedCycleDays(now, now), 1);
  assert.equal(calculateDailyAverageMinor(0, 0), 0);
});

test('adaptive room rolls unspent balance across remaining days without adding zero-spend funds', () => {
  const params = {
    allowanceMinor: 2_400_000,
    cycleStartDate: new Date(2026, 10, 1),
    cycleThroughDate: new Date(2026, 10, 20),
    expenseMinor: 0,
    pacingMode: 'adaptive',
  };
  const thirtyDays = calculateBudgetSummary({ ...params, daysLeft: 30 });
  const twentyNineDays = calculateBudgetSummary({
    ...params,
    daysLeft: 29,
    zeroSpendDays: ['2026-11-19'],
  });
  assert.equal(thirtyDays.dailyRoomMinor, 80_000);
  assert.equal(twentyNineDays.dailyRoomMinor, 82_759);
  assert.equal(twentyNineDays.availableMinor, thirtyDays.availableMinor);
  assert.equal(twentyNineDays.zeroSpendDays, 1);
});

test('calculates no-cycle balance from opening funds, all income, expenses, and savings ledger activity', () => {
  const base = {
    openingBalanceMinor: 200_000,
    expensesThroughId: 10,
    incomesThroughId: 20,
    goalTransactionsThroughId: 30,
    incomes: [
      { id: 21, amountMinor: 100_000, source: 'Scholarship' },
      { id: 22, amountMinor: 50_000, source: 'Freelance' },
      { id: 23, amountMinor: 30_000, source: 'Other' },
      { id: 20, amountMinor: 900_000, source: 'Allowance' },
    ],
    expenses: [
      { id: 11, amountMinor: 80_000 },
      { id: 10, amountMinor: 900_000 },
    ],
    goalTransactions: [
      { id: 31, amountMinor: 50_000, kind: 'deposit' },
      { id: 32, amountMinor: 20_000, kind: 'withdrawal' },
      { id: 30, amountMinor: 900_000, kind: 'deposit' },
    ],
  };
  const afterAllocation = calculateNoCycleSummary(base);
  assert.deepEqual(afterAllocation, {
    openingBalanceMinor: 200_000,
    incomeMinor: 180_000,
    expenseMinor: 80_000,
    savingsAllocatedMinor: 50_000,
    savingsWithdrawnMinor: 20_000,
    availableMinor: 270_000,
  });

  const afterDuplicate = calculateNoCycleSummary({
    ...base,
    incomes: [...base.incomes, { ...base.incomes[0] }],
    expenses: [...base.expenses, { ...base.expenses[0] }],
    goalTransactions: [...base.goalTransactions, { ...base.goalTransactions[0] }],
  });
  assert.equal(afterDuplicate.availableMinor, 270_000);

  const afterIncomeEdit = calculateNoCycleSummary({
    ...base,
    incomes: base.incomes.map((income) => income.id === 22 ? { ...income, amountMinor: 70_000 } : income),
  });
  assert.equal(afterIncomeEdit.availableMinor, 290_000);

  const afterIncomeDeletion = calculateNoCycleSummary({
    ...base,
    incomes: base.incomes.filter((income) => income.id !== 23),
  });
  assert.equal(afterIncomeDeletion.availableMinor, 240_000);
});

test('keeps the available balance unchanged when a monthly balance becomes a no-cycle opening balance', () => {
  const monthly = calculateBudgetSummary({
    allowanceMinor: 120_000,
    incomes: [{ id: 1, amountMinor: 20_000, source: 'Allowance', occurredAt: '2026-11-15T12:00:00.000Z' }],
    cycleStartDate: new Date(2026, 10, 1),
    cycleThroughDate: new Date(2026, 10, 28),
    expenseMinor: 45_000,
    savingsReservedMinor: 10_000,
  });
  const noCycle = calculateNoCycleSummary({ openingBalanceMinor: monthly.availableMinor });
  assert.equal(noCycle.availableMinor, monthly.availableMinor);
});

test('uses adjusted budget for zero-spend progress and caps visual progress at 100 percent', () => {
  const cycleStartDate = new Date(2026, 10, 1);
  const cycleThroughDate = new Date(2026, 10, 30);
  const summary = calculateBudgetSummary({
    allowanceMinor: 10000,
    incomes: [{ id: 1, amountMinor: 2000, source: 'Allowance', occurredAt: '2026-11-10T12:00:00.000Z' }],
    cycleStartDate,
    cycleThroughDate,
  });

  assert.equal(summary.availableMinor, 12000);
  assert.equal(allowanceProgress(0, summary.adjustedCycleBudgetMinor), 0);
  assert.equal(allowanceProgress(3000, 13000), 3000 / 13000);
  assert.equal(allowanceProgress(13000, summary.adjustedCycleBudgetMinor), 1);
  assert.equal(allowanceProgress(15000, summary.adjustedCycleBudgetMinor), 1);
});

test('uses local dates for allowance cycle boundaries and avoids month rollover', () => {
  const date = new Date(2026, 10, 8, 16, 30);
  assert.equal(localDateKey(date), '2026-11-08');
  assert.equal(cycleStart(date, 5).getDate(), 5);
  assert.equal(cycleStart(new Date(2026, 10, 2), 5).getMonth(), 9);
  assert.equal(nextCycleStart(new Date(2026, 10, 2), 5).getMonth(), 10);
  assert.throws(() => localDateKey('not-a-date'), RangeError);
  assert.throws(() => cycleStart(date, 31), RangeError);
});

test('sums expense days in local calendar time, including the boundaries', () => {
  const expenses = [
    { amountMinor: 450, occurredAt: new Date(2026, 10, 3, 23, 45).toISOString() },
    { amountMinor: 250, occurredAt: new Date(2026, 10, 5, 8, 10).toISOString() },
    { amountMinor: 999, occurredAt: new Date(2026, 9, 30, 8, 10).toISOString() },
  ];
  assert.equal(sumExpenses(expenses, new Date(2026, 10, 3), new Date(2026, 10, 4)), 450);
});

test('sums income received in the selected reporting period regardless of source', () => {
  const incomes = [
    { amountMinor: 1000, source: 'Scholarship', occurredAt: new Date(2026, 10, 3, 10).toISOString() },
    { amountMinor: 2000, source: 'Freelance', occurredAt: new Date(2026, 10, 5, 10).toISOString() },
    { amountMinor: 3000, source: 'Other', occurredAt: new Date(2026, 10, 6, 10).toISOString() },
  ];
  assert.equal(sumIncome(incomes, new Date(2026, 10, 4), new Date(2026, 10, 6)), 5000);
});

test('groups no-cycle weekly spend by calendar weeks while retaining selected-date boundaries', () => {
  const expenses = [
    { amountMinor: 100, occurredAt: new Date(2026, 9, 31, 12).toISOString() },
    { amountMinor: 200, occurredAt: new Date(2026, 10, 2, 12).toISOString() },
    { amountMinor: 300, occurredAt: new Date(2026, 10, 8, 12).toISOString() },
    { amountMinor: 400, occurredAt: new Date(2026, 10, 9, 12).toISOString() },
    { amountMinor: 500, occurredAt: new Date(2026, 10, 11, 12).toISOString() },
  ];
  const trend = calendarWeeklySpendTrend(expenses, new Date(2026, 10, 1), new Date(2026, 10, 10));

  assert.equal(trend.length, 3);
  assert.deepEqual(trend.map((week) => week.amountMinor), [0, 500, 400]);
});

test('computes daily spend trends across a date window', () => {
  const expenses = [
    { amountMinor: 300, occurredAt: new Date(2026, 10, 2, 10, 0).toISOString() },
    { amountMinor: 200, occurredAt: new Date(2026, 10, 2, 14, 0).toISOString() },
    { amountMinor: 150, occurredAt: new Date(2026, 10, 3, 9, 0).toISOString() },
  ];
  const trend = dailySpendTrend(expenses, new Date(2026, 10, 1), new Date(2026, 10, 3));
  assert.equal(trend.length, 3);
  assert.equal(trend[0].amountMinor, 0);
  assert.equal(trend[1].amountMinor, 500);
  assert.equal(trend[2].amountMinor, 150);
});

test('computes category breakdowns with percentages', () => {
  const expenses = [
    { amountMinor: 400, category: 'Food', occurredAt: new Date(2026, 10, 2).toISOString() },
    { amountMinor: 100, category: 'Transport', occurredAt: new Date(2026, 10, 2).toISOString() },
  ];
  const breakdown = categoryBreakdown(expenses, new Date(2026, 10, 1), new Date(2026, 10, 3));
  assert.equal(breakdown.length, 2);
  assert.equal(breakdown[0].category, 'Food');
  assert.equal(breakdown[0].percentage, 80);
  assert.equal(breakdown[1].category, 'Transport');
  assert.equal(breakdown[1].percentage, 20);
});

test('computes logging streaks correctly', () => {
  const ref = new Date(2026, 10, 15);
  const expenses = [
    { occurredAt: new Date(2026, 10, 15, 12, 0).toISOString() },
    { occurredAt: new Date(2026, 10, 14, 18, 0).toISOString() },
    { occurredAt: new Date(2026, 10, 13, 9, 0).toISOString() },
    { occurredAt: new Date(2026, 10, 10, 9, 0).toISOString() },
  ];

  const streak = calculateLoggingStreak(expenses, ref);
  assert.equal(streak.currentStreak, 3);
  assert.equal(streak.loggedToday, true);
  assert.equal(streak.longestStreak, 3);

  // If not logged today, but logged yesterday, streak stays alive
  const refTomorrow = new Date(2026, 10, 16);
  const aliveStreak = calculateLoggingStreak(expenses, refTomorrow);
  assert.equal(aliveStreak.currentStreak, 3);
  assert.equal(aliveStreak.loggedToday, false);

  const zeroSpendStreak = calculateLoggingStreak([], new Date(2026, 10, 17), ['2026-11-16', '2026-11-17']);
  assert.equal(zeroSpendStreak.loggedToday, true);
  assert.equal(zeroSpendStreak.currentStreak, 2);
});

test('generates calendar heatmap data and identifies zero spend days', () => {
  const ref = new Date(2026, 10, 10);
  const expenses = [
    { id: 1, amountMinor: 200, title: 'Bus', category: 'Transport', occurredAt: new Date(2026, 10, 2, 10, 0).toISOString(), reflection: null, note: null },
    { id: 2, amountMinor: 350, title: 'Lunch', category: 'Food', occurredAt: new Date(2026, 10, 5, 12, 0).toISOString(), reflection: null, note: null },
  ];

  const cal = monthCalendarData(expenses, 2026, 10, ref);
  assert.equal(cal.days.length, 30); // November has 30 days
  assert.equal(cal.activeSpendDays, 2);
  assert.equal(cal.zeroSpendDays, 8); // 10 days elapsed - 2 spend days = 8 zero spend days
  assert.equal(cal.totalSpentMinor, 550);
});

test('summarizes savings activity by period and preserves exact operation classifications', () => {
  const transactions = [
    { id: 1, kind: 'deposit', amountMinor: 25000, occurredAt: '2026-11-03T10:00:00.000Z', operationType: 'Added Savings', goalNameSnapshot: 'Books' },
    { id: 2, kind: 'withdrawal', amountMinor: 5000, occurredAt: '2026-11-10T10:00:00.000Z', operationType: 'Withdrawal', goalNameSnapshot: 'Books' },
    { id: 3, kind: 'withdrawal', amountMinor: 7000, occurredAt: '2026-11-12T10:00:00.000Z', operationType: 'Deleted Goal Withdrawal', goalNameSnapshot: 'Laptop', note: 'Withdrawn from deleted Laptop' },
    { id: 4, kind: 'deposit', amountMinor: 9000, occurredAt: '2026-10-12T10:00:00.000Z', operationType: 'Added Savings', goalNameSnapshot: 'Old goal' },
  ];
  const summary = goalLedgerSummaryForPeriod(
    transactions,
    new Date(2026, 10, 1),
    new Date(2026, 10, 30)
  );

  assert.equal(summary.additionsMinor, 25000);
  assert.equal(summary.withdrawalsMinor, 12000);
  assert.equal(summary.netMinor, 13000);
  assert.equal(summary.transactionCount, 3);

  const records = buildActivityRecords({
    goals: [{ id: 2, name: 'Laptop' }],
    goalTransactions: transactions.map((tx) => ({ ...tx, goalId: 2 })),
  });
  assert.equal(records.find((record) => record.type === 'goalClosure')?.title, 'Withdrawn from deleted Laptop');
  assert.equal(records.find((record) => record.type === 'savingsAllocation')?.title, 'Added Savings — Books');
  assert.equal(records.find((record) => record.type === 'savingsWithdrawal')?.title, 'Withdrawal — Books');
});

test('summarizes savings ledger activity and includes it in backups', () => {
  const summary = goalLedgerSummary([
    { kind: 'deposit', amountMinor: 25000 },
    { kind: 'deposit', amountMinor: 5000 },
    { kind: 'withdrawal', amountMinor: 6000 },
  ]);
  assert.equal(summary.depositsMinor, 30000);
  assert.equal(summary.withdrawalsMinor, 6000);
  assert.equal(summary.netMinor, 24000);

  const expenses = [
    { id: 1, occurredAt: '2026-11-10T12:00:00.000Z', title: 'Lunch "Special"', category: 'Food', amountMinor: 15000, reflection: 'Planned', note: 'With friends' },
  ];
  const csv = generateExpensesCSV(expenses, 'INR');
  assert.match(csv, /"Lunch ""Special"""/);
  assert.match(csv, /150\.00/);

  const zeroSpendDays = ['2026-11-09'];
  const incomes = [
    { id: 1, amountMinor: 25000, title: 'Freelance', source: 'Client', occurredAt: '2026-11-08T10:00:00.000Z', note: null },
    { id: 2, amountMinor: 1000, title: '', source: 'Scholarship', occurredAt: '2026-11-08T11:00:00.000Z', note: null },
  ];
  const backupExpenses = [
    ...expenses,
    { id: 2, occurredAt: '2026-11-10T12:00:00.000Z', title: ' \t ', category: 'Food', amountMinor: 100, reflection: null, note: null },
  ];
  const goalTransactions = [{ id: 1, goalId: 42, kind: 'deposit', amountMinor: 25000, occurredAt: '2026-11-08T10:00:00.000Z', note: null }];
  const goals = [{ id: 42, name: 'Books', targetMinor: 50000, savedMinor: 25000, createdAt: '2026-11-01T10:00:00.000Z', deletedAt: null }];
  const json = generateBackupJSON(
    {
      name: 'Alex',
      budgetingMode: 'monthly_cycle',
      monthlyEffectiveAt: '2027-01-01T00:00:00.000Z',
    },
    backupExpenses,
    goals,
    {},
    zeroSpendDays,
    incomes,
    goalTransactions
  );
  assert.match(json, /PocketPal/);
  assert.match(json, /"name": "Alex"/);
  assert.match(json, /"zeroSpendDays": \[\s*"2026-11-09"/s);
  assert.match(json, /"incomes": \[/);
  assert.match(json, /"goalTransactions": \[/);

  const parsed = JSON.parse(json);
  assert.equal(parsed.preferences.budgetingMode, 'monthly_cycle');
  assert.equal(parsed.preferences.monthlyEffectiveAt, '2027-01-01T00:00:00.000Z');
  assert.equal(
    getBudgetModeState(parsed.preferences, new Date('2026-12-31T23:59:59.999Z')).activeMode,
    'no_cycle',
    'restoring the backup preserves the scheduled mode without activating it early'
  );
  assert.equal(parsed.expenses[0].title, 'Lunch "Special"');
  assert.equal(parsed.expenses[1].title, 'Unspecified Expense');
  assert.equal(parsed.incomes[0].title, 'Freelance');
  assert.equal(parsed.incomes[1].title, 'Unspecified Income');
  const validated = validateBackupPayload(parsed);
  assert.equal(validated.goalTransactionCount, 1);
  assert.doesNotThrow(() => validateBackupPayload(parsed));
  assert.throws(() => validateBackupPayload({ app: 'Wrong' }), /Invalid PocketPal backup file/);
});

test('CSV export uses RFC 4180 record separators, preserves text, and neutralizes formulas', () => {
  const csv = generateExpensesCSV([
    {
      id: 8,
      occurredAt: '2026-11-10T12:00:00.000Z',
      title: '=SUM(1,2)',
      category: 'Food',
      amountMinor: 12550,
      reflection: 'Planned',
      note: '  @HYPERLINK("https://example.invalid")\r\nदोपहर, "विशेष"',
    },
    {
      id: 9,
      occurredAt: '2026-11-11T12:00:00.000Z',
      title: '\t=1+1',
      category: 'Shopping',
      amountMinor: 500,
      reflection: null,
      note: null,
    },
  ]);
  assert.ok(csv.startsWith('ID,Date,Title,Category,Amount,Currency,Reflection,Note\r\n'));
  assert.equal((csv.match(/(?:^|\r\n)\d+,/g) ?? []).length, 2);
  assert.match(csv, /,"'=SUM\(1,2\)","Food",125\.50,"INR","Planned","'  @HYPERLINK\(""https:\/\/example\.invalid""\)\r\nदोपहर, ""विशेष"""/);
  assert.ok(csv.endsWith('9,2026-11-11T12:00:00.000Z,"\'\t=1+1","Shopping",5.00,"INR","",""'));
  assert.equal(csv.includes('Income'), false);
  assert.equal(csv.includes('Savings'), false);
  for (const formula of ['+1+1', '-1+1', '@SUM(1,2)', '\r=1+1', '\n=1+1']) {
    const row = generateExpensesCSV([{
      id: 1,
      occurredAt: '2026-11-12T12:00:00.000Z',
      title: formula,
      category: 'Food',
      amountMinor: 100,
      reflection: null,
      note: null,
    }]);
    assert.ok(row.includes(`,"'${formula.replace(/"/g, '""')}"`), `should neutralize ${JSON.stringify(formula)}`);
  }
});

test('backup restoration preserves income, expenses, and net savings reservation in Monthly Cycle totals', () => {
  const preferences = {
    name: 'Student',
    currency: 'INR',
    allowanceMinor: 1_000_000,
    cycleStartDay: 1,
  };
  const expenses = [{ id: 1, amountMinor: 2_120_000, title: 'Expenses', category: 'Other', occurredAt: '2026-11-28T12:00:00.000Z' }];
  const incomes = [{ id: 1, amountMinor: 1_400_000, title: 'Income', source: 'Scholarship', occurredAt: '2026-11-10T12:00:00.000Z' }];
  const goals = [{ id: 1, name: 'Savings', targetMinor: 500_000, savedMinor: 280_000, createdAt: '2026-11-01T12:00:00.000Z', deletedAt: null }];
  const goalTransactions = [
    { id: 1, goalId: 1, kind: 'deposit', amountMinor: 300_000, occurredAt: '2026-11-10T12:00:00.000Z' },
    { id: 2, goalId: 1, kind: 'withdrawal', amountMinor: 20_000, occurredAt: '2026-11-12T12:00:00.000Z' },
  ];
  const backup = JSON.parse(generateBackupJSON(preferences, expenses, goals, {}, [], incomes, goalTransactions));
  const restoredGoals = reconcileGoalBalances(backup.goals, backup.goalTransactions);
  const restoredSummary = calculateBudgetSummary({
    allowanceMinor: backup.preferences.allowanceMinor,
    incomes: backup.incomes,
    cycleStartDate: new Date(2026, 10, 1),
    cycleThroughDate: new Date(2026, 10, 29, 12, 45),
    expenseMinor: sumExpenses(backup.expenses, new Date(2026, 10, 1), new Date(2026, 10, 29, 12, 45)),
    savingsReservedMinor: sumReservedSavingsMinor(restoredGoals),
  });
  assert.equal(restoredSummary.adjustedCycleBudgetMinor, 2_400_000);
  assert.equal(restoredSummary.expenseMinor, 2_120_000);
  assert.equal(restoredSummary.savingsReservedMinor, 280_000);
  assert.equal(restoredSummary.availableMinor, 0);
});

test('tutorial completion state is included in portable PocketPal backups', () => {
  const backup = JSON.parse(generateBackupJSON({
    name: 'Student',
    currency: 'INR',
    tutorialStatus: 'completed',
    tutorialStep: 7,
  }, [], [], {}));
  assert.equal(backup.preferences.tutorialStatus, 'completed');
  assert.equal(backup.preferences.tutorialStep, 7);
});

test('reconciles goal balances from ledger entries instead of cached balances', () => {
  const goals = [
    { id: 1, savedMinor: 1000 },
    { id: 2, savedMinor: 2000 },
  ];
  const goalTransactions = [
    { goalId: 1, kind: 'deposit', amountMinor: 1500 },
    { goalId: 1, kind: 'withdrawal', amountMinor: 250 },
    { goalId: 2, kind: 'deposit', amountMinor: 800 },
    { goalId: 2, kind: 'withdrawal', amountMinor: 100 },
  ];

  const balances = reconcileGoalBalances(goals, goalTransactions);
  assert.equal(balances[1], 1250);
  assert.equal(balances[2], 700);
  assert.equal(Object.keys(balances).length, 2);
});

test('savings allocation and withdrawal update available budget by the exact amounts', () => {
  const allowanceMinor = 1000000;
  const expenseMinor = 200000;
  const depositMinor = 50000;
  const withdrawalMinor = 20000;

  const afterDeposit = applyGoalBalanceChange(0, 'deposit', depositMinor, 1000000);
  assert.equal(afterDeposit, 50000);
  const afterDepositSummary = calculateBudgetSummary({
    allowanceMinor,
    expenseMinor,
    savingsReservedMinor: afterDeposit,
  });
  assert.equal(afterDepositSummary.availableMinor, 750000);
  assert.equal(afterDepositSummary.expenseMinor, expenseMinor);

  const afterWithdrawal = applyGoalBalanceChange(afterDeposit, 'withdrawal', withdrawalMinor);
  assert.equal(afterWithdrawal, 30000);
  const afterWithdrawalSummary = calculateBudgetSummary({
    allowanceMinor,
    expenseMinor,
    savingsReservedMinor: afterWithdrawal,
  });
  assert.equal(afterWithdrawalSummary.availableMinor, 770000);
  assert.equal(afterWithdrawalSummary.expenseMinor, expenseMinor);
  assert.throws(() => applyGoalBalanceChange(afterWithdrawal, 'withdrawal', 30001), /exceeds the current balance/);
  assert.throws(() => applyGoalBalanceChange(0, 'deposit', 100001, 100000), /exceed the goal target/);
  assert.throws(() => applyGoalBalanceChange(afterWithdrawal, 'withdrawal', 0), /valid savings amount/);

  const persistedBalance = reconcileGoalBalances(
    [{ id: 1, savedMinor: afterWithdrawal }],
    [
      { id: 1, goalId: 1, kind: 'deposit', amountMinor: depositMinor },
      { id: 2, goalId: 1, kind: 'withdrawal', amountMinor: withdrawalMinor },
    ]
  );
  assert.equal(persistedBalance[1], afterWithdrawal);
});

test('builds one shared activity history for expenses, income, savings, and goal closures', () => {
  const records = buildActivityRecords({
    expenses: [
      { id: 1, title: 'Lunch', amountMinor: 2000, occurredAt: '2026-11-03T12:00:00.000Z', category: 'Food', reflection: 'Planned', note: null },
    ],
    incomes: [
      { id: 1, title: 'Allowance', amountMinor: 50000, occurredAt: '2026-11-03T11:00:00.000Z', source: 'Family allowance', note: null },
    ],
    goals: [{ id: 7, name: 'Books' }],
    goalTransactions: [
      { id: 1, goalId: 7, kind: 'deposit', amountMinor: 10000, occurredAt: '2026-11-03T10:00:00.000Z', note: null },
      { id: 2, goalId: 7, kind: 'withdrawal', amountMinor: 5000, occurredAt: '2026-11-03T09:00:00.000Z', note: 'Unexpected medical co-pay' },
      { id: 3, goalId: 7, kind: 'withdrawal', amountMinor: 5000, occurredAt: '2026-11-03T08:00:00.000Z', note: 'Goal closed: Books' },
    ],
  });

  assert.equal(records.length, 5);
  assert.equal(new Set(records.map((record) => record.key)).size, records.length);
  assert.equal(records[0].type, 'expense');
  assert.equal(records.find((record) => record.type === 'income').amountMinor, 50000);
  assert.equal(records.find((record) => record.type === 'savingsAllocation').goalName, 'Books');
  assert.equal(records.find((record) => record.type === 'goalClosure').type, 'goalClosure');
  assert.equal(records.find((record) => record.type === 'savingsAllocation').amountMinor, 10000);
  assert.equal(records.find((record) => record.type === 'savingsWithdrawal').amountMinor, 5000);
  assert.equal(records.find((record) => record.type === 'goalClosure').note, 'Goal closed: Books');
  assert.deepEqual(describeActivityRecord(records.find((record) => record.type === 'savingsAllocation')), {
    title: 'Added Savings',
    subtitle: 'Goal · Books',
    note: null,
  });
  assert.deepEqual(describeActivityRecord(records.find((record) => record.type === 'savingsWithdrawal')), {
    title: 'Withdrawal',
    subtitle: 'Goal · Books',
    note: 'Unexpected medical co-pay',
  });
  assert.deepEqual(describeActivityRecord(records.find((record) => record.type === 'goalClosure')), {
    title: 'Deleted Goal Refund',
    subtitle: 'Goal · Books',
    note: null,
  });
  assert.equal(dailySpendTrend([{ amountMinor: 2000, occurredAt: '2026-11-03T12:00:00.000Z' }], '2026-11-03', '2026-11-03')[0].amountMinor, 2000);
});

test('activity records provide type-specific fallbacks for legacy empty descriptions', () => {
  const records = buildActivityRecords({
    expenses: [
      { id: 1, title: ' \t ', amountMinor: 2000, occurredAt: '2026-11-03T12:00:00.000Z', category: 'Food', reflection: null, note: null },
    ],
    incomes: [
      { id: 2, title: null, amountMinor: 5000, occurredAt: '2026-11-03T13:00:00.000Z', source: 'Scholarship', note: null },
    ],
  });

  assert.equal(records.length, 2);
  assert.equal(records.find((record) => record.type === 'expense').title, 'Unspecified Expense');
  assert.equal(records.find((record) => record.type === 'income').title, 'Unspecified Income');
  assert.equal(records.find((record) => record.type === 'income').description, 'Scholarship');
});

test('spending profiles return no-data and insufficient-data states without fabrication', () => {
  const from = new Date(2026, 10, 1);
  const to = new Date(2026, 10, 30);

  const noData = calculateSpendingProfile({ expenses: [], from, to });
  assert.equal(noData.status, 'no-data');
  assert.equal(noData.persona, null);
  assert.equal(noData.mindfulPercentage, null);

  const oneExpense = calculateSpendingProfile({
    expenses: [
      { amountMinor: 1000, category: 'Food', occurredAt: new Date(2026, 10, 3).toISOString(), reflection: 'Planned' },
    ],
    from,
    to,
  });
  assert.equal(oneExpense.status, 'insufficient-data');
  assert.equal(oneExpense.eligibleTransactionCount, 1);

  const fiveSameDay = calculateSpendingProfile({
    expenses: Array.from({ length: 5 }, (_, index) => ({
      amountMinor: 1000,
      category: 'Food',
      occurredAt: new Date(2026, 10, 3, index + 8).toISOString(),
      reflection: 'Needed',
    })),
    from,
    to,
  });
  assert.equal(fiveSameDay.status, 'insufficient-data');
  assert.equal(fiveSameDay.eligibleTransactionCount, 5);
});

test('spending profiles classify deterministic supported personas', () => {
  const from = new Date(2026, 10, 1);
  const to = new Date(2026, 10, 30);
  const expense = (day, amountMinor, category, reflection = 'Needed') => ({
    amountMinor,
    category,
    occurredAt: new Date(2026, 10, day, 12).toISOString(),
    reflection,
  });

  const food = calculateSpendingProfile({
    expenses: [1, 5, 8, 12, 20].map((day) => expense(day, day === 20 ? 1200 : 2400, 'Food')),
    from,
    to,
  });
  assert.equal(food.status, 'ready');
  assert.equal(food.persona.id, 'food-enthusiast');

  const transport = calculateSpendingProfile({
    expenses: [1, 5, 8, 12, 20].map((day) => expense(day, day === 1 ? 500 : 2000, 'Transport')),
    from,
    to,
  });
  assert.equal(transport.persona.id, 'transport-heavy');

  const impulse = calculateSpendingProfile({
    expenses: [1, 5, 8, 12, 20].map((day, index) =>
      expense(day, 1000 + index * 100, 'Shopping', index < 4 ? 'Just wanted it' : 'Needed')
    ),
    from,
    to,
  });
  assert.equal(impulse.persona.id, 'impulse-prone');
  assert.equal(impulse.mindfulPercentage, 20);

  const balanced = calculateSpendingProfile({
    expenses: [
      expense(1, 1000, 'Food'),
      expense(5, 1000, 'Transport'),
      expense(8, 1000, 'Study'),
      expense(12, 1000, 'Social'),
      expense(20, 1000, 'Shopping'),
    ],
    from,
    to,
  });
  assert.equal(balanced.persona.id, 'balanced');

  const savvy = calculateSpendingProfile({
    expenses: [
      expense(1, 500, 'Food'),
      expense(5, 500, 'Transport'),
      expense(8, 500, 'Study'),
      expense(12, 500, 'Social'),
      expense(20, 500, 'Shopping'),
    ],
    from,
    to,
    allowanceMinor: 10000,
    savingsTransactions: [
      { kind: 'deposit', amountMinor: 3000, occurredAt: new Date(2026, 10, 10).toISOString() },
    ],
  });
  assert.equal(savvy.persona.id, 'savvy-saver');

  const inconsistent = calculateSpendingProfile({
    expenses: [1, 3, 5, 8, 12, 15, 18, 20].map((day, index) =>
      expense(day, index % 2 === 0 ? 400 : 5000, 'Other')
    ),
    from,
    to,
    trend: [
      { amountMinor: 100 },
      { amountMinor: 5000 },
      { amountMinor: 100 },
      { amountMinor: 5000 },
      { amountMinor: 100 },
      { amountMinor: 5000 },
      { amountMinor: 100 },
      { amountMinor: 5000 },
    ],
  });
  assert.equal(inconsistent.persona.id, 'inconsistent');
});

test('spending profiles avoid persona instability for ordinary and changing histories', () => {
  const from = new Date(2026, 10, 1);
  const to = new Date(2026, 10, 30);
  const expense = (day, amountMinor, category, reflection = 'Needed') => ({
    amountMinor,
    category,
    occurredAt: new Date(2026, 10, day, 12).toISOString(),
    reflection,
  });

  const regularDiverse = calculateSpendingProfile({
    expenses: [
      expense(1, 1000, 'Food'),
      expense(3, 1000, 'Transport'),
      expense(5, 1100, 'Study'),
      expense(8, 950, 'Social'),
      expense(12, 1050, 'Shopping'),
      expense(15, 1000, 'Food'),
      expense(18, 1000, 'Transport'),
      expense(22, 1000, 'Study'),
      expense(26, 1050, 'Social'),
    ],
    from,
    to,
    trend: [
      { amountMinor: 2000 },
      { amountMinor: 2100 },
      { amountMinor: 1950 },
      { amountMinor: 2050 },
      { amountMinor: 2000 },
      { amountMinor: 2100 },
    ],
  });
  assert.equal(regularDiverse.status, 'ready');
  assert.equal(regularDiverse.persona.id, 'balanced');
  assert.notEqual(regularDiverse.persona.id, 'inconsistent');

  const frequentBudgetConscious = calculateSpendingProfile({
    expenses: [
      expense(1, 500, 'Food'), expense(3, 500, 'Food'),
      expense(5, 500, 'Transport'), expense(7, 500, 'Transport'),
      expense(9, 500, 'Study'), expense(11, 500, 'Study'),
      expense(13, 500, 'Social'), expense(15, 500, 'Social'),
      expense(17, 500, 'Shopping'), expense(19, 500, 'Shopping'),
      expense(21, 500, 'Food'), expense(23, 500, 'Transport'),
    ],
    from,
    to,
    allowanceMinor: 12000,
    savingsTransactions: [
      { kind: 'deposit', amountMinor: 2500, occurredAt: new Date(2026, 10, 10).toISOString() },
    ],
  });
  assert.equal(frequentBudgetConscious.status, 'ready');
  assert.equal(frequentBudgetConscious.persona.id, 'savvy-saver');

  const changingBehaviour = calculateSpendingProfile({
    expenses: [
      expense(1, 300, 'Food'), expense(2, 300, 'Food'),
      expense(3, 300, 'Food'), expense(4, 300, 'Food'),
      expense(5, 300, 'Food'), expense(20, 4000, 'Shopping'),
    ],
    from,
    to,
  });
  assert.equal(changingBehaviour.status, 'ready');
  assert.equal(changingBehaviour.persona.id, 'category-concentrated');

  const sparse = calculateSpendingProfile({
    expenses: [expense(3, 1000, 'Food'), expense(4, 1000, 'Food')],
    from,
    to,
  });
  assert.equal(sparse.status, 'insufficient-data');
  assert.equal(sparse.persona, null);
});

test('income and savings are excluded from spending profile expenditure', () => {
  const from = new Date(2026, 10, 1);
  const to = new Date(2026, 10, 30);
  const result = calculateSpendingProfile({
    expenses: [
      { amountMinor: 1000, category: 'Food', occurredAt: new Date(2026, 10, 2).toISOString() },
      { amountMinor: 1000, category: 'Food', occurredAt: new Date(2026, 10, 4).toISOString() },
      { amountMinor: 1000, category: 'Food', occurredAt: new Date(2026, 10, 8).toISOString() },
      { amountMinor: 1000, category: 'Food', occurredAt: new Date(2026, 10, 12).toISOString() },
      { amountMinor: 1000, category: 'Food', occurredAt: new Date(2026, 10, 20).toISOString() },
    ],
    incomes: [{ amountMinor: 900000 }],
    savingsTransactions: [{ kind: 'deposit', amountMinor: 900000, occurredAt: new Date(2026, 10, 10).toISOString() }],
    from,
    to,
  });
  assert.equal(result.status, 'ready');
  assert.equal(result.eligibleTransactionCount, 5);
});

test('uses consistent distinct colors for primary and custom categories', () => {
  assert.equal(categoryColor('Food'), '#1DB954');
  assert.equal(categoryColor('Social'), '#9B72CF');
  assert.equal(categoryColor('Transport'), '#4285F4');
  assert.equal(categoryColor('Study'), '#F4B942');
  assert.equal(categoryColor('Other'), '#F06C62');
  assert.equal(categoryColor('Others'), '#F06C62');
  assert.equal(categoryColor('Shopping'), '#22A6A1');

  const customColor = categoryColor('Campus supplies');
  assert.equal(customColor, categoryColor('Campus supplies'));
  assert.match(customColor, /^#[0-9A-F]{6}$/);
  assert.equal(new Set(['#1DB954', '#9B72CF', '#4285F4', '#F4B942', '#F06C62', '#22A6A1']).has(customColor), false);
});

test('uses distinct financial distribution colors that do not reuse category colors', () => {
  const categoryColors = ['Food', 'Social', 'Transport', 'Study', 'Shopping', 'Other']
    .map((category) => categoryColor(category));
  const actualExpenditure = categoryColor('Actual Expenditure');
  const savingsAllocation = categoryColor('Savings Allocation');

  assert.equal(actualExpenditure, '#16805D');
  assert.equal(savingsAllocation, '#C026D3');
  assert.notEqual(actualExpenditure, savingsAllocation);
  assert.equal(categoryColors.includes(actualExpenditure), false);
  assert.equal(categoryColors.includes(savingsAllocation), false);
  assert.equal(categoryColor('actual expenditure'), actualExpenditure);
  assert.equal(categoryColor('savings allocation'), savingsAllocation);
});

test('calculates adaptive rollover vs fixed daily pacing', () => {
  // Allowance = ₹9,000 (900000 minor), 30 days total
  // Day 1: spent = 0, daysLeft = 30
  const day1Adaptive = calculateDailyPace({
    allowanceMinor: 900000,
    spentMinor: 0,
    totalCycleDays: 30,
    daysLeft: 30,
    pacingMode: 'adaptive',
  });
  assert.equal(day1Adaptive.dailyRoomMinor, 30000); // ₹300

  // Day 2: Student spent nothing on day 1! (zero-spend day)
  // Now daysLeft = 29, remaining = 900000
  const day2Adaptive = calculateDailyPace({
    allowanceMinor: 900000,
    spentMinor: 0,
    totalCycleDays: 30,
    daysLeft: 29,
    pacingMode: 'adaptive',
  });
  // Unspent budget rolls over and increases daily room!
  assert.equal(day2Adaptive.dailyRoomMinor, 31034); // ₹310.34
  assert.equal(day2Adaptive.dailyRoomMinor > day1Adaptive.dailyRoomMinor, true);

  // Fixed pacing remains constant benchmark regardless of zero-spend days
  const fixed = calculateDailyPace({
    allowanceMinor: 900000,
    spentMinor: 0,
    totalCycleDays: 30,
    daysLeft: 29,
    pacingMode: 'fixed',
  });
  assert.equal(fixed.dailyRoomMinor, 30000);

  const summary = calculateBudgetSummary({
    allowanceMinor: 900000,
    incomes: [{ amountMinor: 200000, source: 'Freelance', occurredAt: '2026-11-10T12:00:00.000Z' }],
    cycleStartDate: new Date(2026, 10, 1),
    cycleThroughDate: new Date(2026, 10, 20),
    expenseMinor: 250000,
    savingsReservedMinor: 85000,
    totalCycleDays: 30,
    daysLeft: 12,
    pacingMode: 'adaptive',
    zeroSpendDays: ['2026-11-09', '2026-11-10'],
  });
  assert.equal(summary.adjustedCycleBudgetMinor, 1100000);
  assert.equal(summary.availableMinor, 765000);
  assert.equal(summary.remainingMinor, 765000);
  assert.equal(summary.zeroSpendDays, 2);
  assert.equal(summary.dailyRoomMinor, 63750);
});

test('validates required expense fields while allowing an empty description', () => {
  const entry = { amount: 42.5, title: 'Lunch', category: 'Food', currency: 'INR' };
  assert.deepEqual(validateExpense(entry), {});
  assert.ok(validateExpense({ ...entry, amount: 0 }).amount);
  assert.deepEqual(validateExpense({ ...entry, title: '' }), {});
  assert.deepEqual(validateExpense({ ...entry, title: ' ' }), {});
  assert.ok(validateExpense({ ...entry, category: '' }).category);
  assert.ok(validateExpense({ ...entry, amount: undefined }).amount);
});

test('computes weekly and monthly spend trends', () => {
  const expenses = [
    { amountMinor: 2000, occurredAt: '2026-11-02T10:00:00.000Z' },
    { amountMinor: 3000, occurredAt: '2026-11-10T12:00:00.000Z' },
  ];
  const weekly = weeklySpendTrend(expenses, '2026-11-01', '2026-11-28');
  assert.ok(weekly.length >= 4);
  assert.equal(weekly[0].amountMinor, 2000);

  const monthly = monthlySpendTrend(expenses, '2026-10-01', '2026-11-30');
  assert.equal(monthly.length, 2);
  assert.equal(monthly[1].amountMinor, 5000);
});

test('rejects invalid savings backups and preserves ledger summary integrity', () => {
  const envelope = { app: 'PocketPal', preferences: {}, expenses: [], goals: [], budgets: {} };
  const summary = goalLedgerSummary([
    { kind: 'deposit', amountMinor: 1200 },
    { kind: 'withdrawal', amountMinor: 300 },
    { kind: 'deposit', amountMinor: 50 },
  ]);
  assert.equal(summary.netMinor, 950);

  assert.throws(() => validateBackupPayload({ ...envelope, goalTransactions: 'bad' }), /Invalid PocketPal backup file/);
  assert.throws(() => validateBackupPayload({ ...envelope, goalTransactions: [{ goalId: 1 }] }), /Invalid PocketPal backup file/);
  assert.throws(() => validateBackupPayload({ ...envelope, goalTransactions: [{ goalId: 1, kind: 'deposit', amountMinor: 0 }] }), /Invalid PocketPal backup file/);

  const goal = { id: 1, name: 'Books', targetMinor: 10000, savedMinor: 1000 };
  const transaction = { id: 1, goalId: 1, kind: 'deposit', amountMinor: 1000, occurredAt: '2026-11-01T10:00:00.000Z' };
  assert.doesNotThrow(() => validateBackupPayload({ ...envelope, goals: [goal], goalTransactions: [transaction] }));
  assert.doesNotThrow(() => validateBackupPayload({ ...envelope, goals: [goal] }));
  assert.doesNotThrow(() => validateBackupPayload({
    ...envelope,
    goals: [{ ...goal, savedMinor: 500 }],
    goalTransactions: [
      { id: 2, goalId: 1, kind: 'withdrawal', amountMinor: 500, occurredAt: '2026-11-02T10:00:00.000Z' },
      { id: 1, goalId: 1, kind: 'deposit', amountMinor: 1000, occurredAt: '2026-11-01T10:00:00.000Z' },
    ],
  }));
  assert.throws(() => validateBackupPayload({ ...envelope, goals: undefined, goalTransactions: [] }), /Invalid PocketPal backup file/);
  assert.throws(
    () => validateBackupPayload({ ...envelope, goals: [goal], goalTransactions: [{ ...transaction, amountMinor: 999 }] }),
    /Invalid PocketPal backup file/
  );
  assert.throws(
    () => validateBackupPayload({ ...envelope, goals: [goal], goalTransactions: [transaction, transaction] }),
    /Invalid PocketPal backup file/
  );
  assert.throws(
    () => validateBackupPayload({ ...envelope, goals: [goal], goalTransactions: [{ ...transaction, goalId: 2 }] }),
    /Invalid PocketPal backup file/
  );
  assert.throws(
    () => validateBackupPayload({
      ...envelope,
      goals: [{ ...goal, savedMinor: 0 }],
      goalTransactions: [transaction, { ...transaction, id: 2, kind: 'withdrawal', amountMinor: 1001 }],
    }),
    /Invalid PocketPal backup file/
  );
});
