import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  advanceMonthlyRollover,
  calculateCycleLedgerTotals,
  calculateBudgetSummary,
  generateBackupJSON,
  validateBackupPayload,
} from '../src/finance.mjs';
import { parseRestoreBackupJSON } from '../src/restore-backup.mjs';

const minor = (rupees) => Math.round(rupees * 100);
const iso = (date, hour = 12, minute = 0) => {
  return new Date(
    `${date}T${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:00.000+05:30`
  ).toISOString();
};
const randomFrom = (random, values) => values[Math.floor(random() * values.length)];

function seededRandom(seed) {
  let state = seed;
  return () => {
    state += 0x6d2b79f5;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

const START_DATE = '2026-11-12';
const END_DATE = '2026-12-16';
const dates = [];
for (
  let date = new Date(`${START_DATE}T00:00:00.000Z`);
  date <= new Date(`${END_DATE}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + 1)
) {
  dates.push(date.toISOString().slice(0, 10));
}

const random = seededRandom(202611);
const weekdays = dates.filter((date) => {
  const day = new Date(`${date}T00:00:00.000Z`).getUTCDay();
  return day !== 0 && day !== 6 && date !== START_DATE && date !== END_DATE;
});
for (let index = weekdays.length - 1; index > 0; index -= 1) {
  const swapIndex = Math.floor(random() * (index + 1));
  [weekdays[index], weekdays[swapIndex]] = [weekdays[swapIndex], weekdays[index]];
}
const zeroSpendDays = weekdays.slice(0, 4).sort();
const zeroSpendSet = new Set(zeroSpendDays);

function activeDate(preferredDate) {
  const startIndex = dates.indexOf(preferredDate);
  if (startIndex < 0) throw new RangeError(`Income date ${preferredDate} is outside the data range.`);
  for (let index = startIndex; index < dates.length; index += 1) {
    if (!zeroSpendSet.has(dates[index])) return dates[index];
  }
  for (let index = startIndex - 1; index >= 0; index -= 1) {
    if (!zeroSpendSet.has(dates[index])) return dates[index];
  }
  throw new Error('No active date is available for an income transaction.');
}

const expenseOptions = {
  Food: {
    weight: 36,
    titles: ['Breakfast at the campus canteen', 'Lunch thali near the library', 'Idli and coffee before class', 'Evening snack after lab', 'Groceries for two quick meals', 'Dinner with the project group'],
    amounts: [45, 65, 80, 110, 135, 170, 220],
  },
  Transport: {
    weight: 14,
    titles: ['Bus fare to campus', 'Metro ride back from class', 'Shared auto after evening study', 'Campus shuttle top-up', 'Bus connection after a late lab'],
    amounts: [25, 35, 45, 60, 85, 120],
  },
  Study: {
    weight: 12,
    titles: ['Printed lecture slides', 'Lab record and graph sheets', 'Notebook for coursework', 'Reference book photocopies', 'Replacement calculator batteries', 'Used textbook for the next unit'],
    amounts: [40, 75, 120, 185, 280, 640, 980],
  },
  Social: {
    weight: 12,
    weekendWeight: 25,
    titles: ['Tea with classmates after lecture', 'Shared dessert after study group', 'Club activity contribution', 'Movie ticket with friends', 'Weekend lunch with the group', 'College fest entry pass'],
    amounts: [70, 110, 160, 240, 380, 620, 850],
  },
  Shopping: {
    weight: 8,
    weekendWeight: 16,
    titles: ['Laundry detergent and supplies', 'Personal care essentials', 'Phone cable replacement', 'Refill for a water bottle', 'Rain cover for the backpack', 'Affordable desk lamp'],
    amounts: [80, 140, 210, 330, 560, 1150],
  },
  Other: {
    weight: 18,
    titles: ['Mobile data add-on', 'Room cleaning supplies', 'Pharmacy essentials', 'Print shop binding charge', 'Water and fruit between classes', 'Small stationery refill'],
    amounts: [35, 55, 90, 145, 260, 440],
  },
};
const reflections = ['Needed', 'Planned', 'Spontaneous', 'Just wanted it'];
const categories = Object.keys(expenseOptions);

function pickCategory(isWeekend, excludedCategory) {
  const available = categories.filter((category) => category !== excludedCategory);
  const totalWeight = available.reduce(
    (total, category) => total + (isWeekend ? expenseOptions[category].weekendWeight ?? expenseOptions[category].weight : expenseOptions[category].weight),
    0
  );
  let selection = random() * totalWeight;
  for (const category of available) {
    selection -= isWeekend
      ? expenseOptions[category].weekendWeight ?? expenseOptions[category].weight
      : expenseOptions[category].weight;
    if (selection < 0) return category;
  }
  return available[0];
}

const expenses = [];
let expenseId = 1001;
for (const date of dates) {
  if (zeroSpendSet.has(date)) continue;
  const weekday = new Date(`${date}T00:00:00.000Z`).getUTCDay();
  const isWeekend = weekday === 0 || weekday === 6;
  const transactionCount = random() < (isWeekend ? 0.62 : 0.42) ? 3 : 2;
  let previousCategory = null;
  for (let index = 0; index < transactionCount; index += 1) {
    const category = pickCategory(isWeekend, index === 1 ? previousCategory : null);
    const option = expenseOptions[category];
    const hour = index === 0 ? 8 + Math.floor(random() * 3) : index === 1 ? 12 + Math.floor(random() * 5) : 17 + Math.floor(random() * 4);
    const title = randomFrom(random, option.titles);
    expenses.push({
      id: expenseId++,
      amountMinor: minor(randomFrom(random, option.amounts)),
      title,
      category,
      occurredAt: iso(date, hour, Math.floor(random() * 60)),
      reflection: randomFrom(random, reflections),
      note: null,
    });
    previousCategory = category;
  }
}
expenses.sort((left, right) => left.occurredAt.localeCompare(right.occurredAt));

const incomes = [
  { id: 2001, amountMinor: minor(4500), title: 'Semester merit scholarship instalment', source: 'Scholarship', date: '2026-11-13', hour: 10 },
  { id: 2002, amountMinor: minor(1450), title: 'Tutoring payment for two sessions', source: 'Part-time work', date: '2026-11-15', hour: 18 },
  { id: 2003, amountMinor: minor(1200), title: 'One-off family allowance top-up', source: 'Allowance', date: '2026-11-18', hour: 11, note: 'Additional to the configured monthly allowance.' },
  { id: 2004, amountMinor: minor(2150), title: 'Poster layout for the department club', source: 'Freelance', date: '2026-11-22', hour: 15 },
  { id: 2005, amountMinor: minor(1750), title: 'Tutoring payment for the week', source: 'Part-time work', date: '2026-11-25', hour: 19 },
  { id: 2006, amountMinor: minor(680), title: 'Refund for a returned course reader', source: 'Other', date: '2026-11-29', hour: 12 },
  { id: 2007, amountMinor: minor(2500), title: 'Scholarship travel support', source: 'Scholarship', date: '2026-12-03', hour: 9 },
  { id: 2008, amountMinor: minor(1350), title: 'Infographic design for a student society', source: 'Freelance', date: '2026-12-08', hour: 16 },
  { id: 2009, amountMinor: minor(1650), title: 'Weekend tutoring payment', source: 'Part-time work', date: '2026-12-15', hour: 17 },
].map(({ date, hour, ...income }) => ({
  ...income,
  occurredAt: iso(activeDate(date), hour),
  note: income.note ?? null,
})).sort((left, right) => left.occurredAt.localeCompare(right.occurredAt));

const goals = [
  { id: 3001, name: 'Emergency cushion', targetMinor: minor(5000), savedMinor: minor(1600), createdAt: iso('2026-11-12', 9), deletedAt: null },
  { id: 3002, name: 'Semester trip', targetMinor: minor(3500), savedMinor: minor(1150), createdAt: iso('2026-11-13', 9), deletedAt: null },
  { id: 3003, name: 'Noise-cancelling headphones', targetMinor: minor(4500), savedMinor: minor(700), createdAt: iso('2026-11-15', 9), deletedAt: null },
];
const goalTransactions = [
  { id: 4001, goalId: 3001, kind: 'deposit', amountMinor: minor(700), date: '2026-11-14', hour: 20 },
  { id: 4002, goalId: 3002, kind: 'deposit', amountMinor: minor(800), date: '2026-11-18', hour: 20 },
  { id: 4003, goalId: 3003, kind: 'deposit', amountMinor: minor(400), date: '2026-11-21', hour: 20 },
  { id: 4004, goalId: 3001, kind: 'deposit', amountMinor: minor(500), date: '2026-11-25', hour: 20 },
  { id: 4005, goalId: 3002, kind: 'deposit', amountMinor: minor(500), date: '2026-11-29', hour: 20 },
  { id: 4006, goalId: 3003, kind: 'deposit', amountMinor: minor(300), date: '2026-12-02', hour: 20 },
  { id: 4007, goalId: 3001, kind: 'withdrawal', amountMinor: minor(200), date: '2026-12-05', hour: 18, note: 'Used for an unexpected prescription.' },
  { id: 4008, goalId: 3002, kind: 'withdrawal', amountMinor: minor(150), date: '2026-12-10', hour: 18, note: 'Trip plan changed; returning part of the allocation.' },
  { id: 4009, goalId: 3001, kind: 'deposit', amountMinor: minor(600), date: '2026-12-14', hour: 20 },
].map(({ date, hour, ...transaction }) => ({
  ...transaction,
  occurredAt: iso(date, hour),
  note: transaction.note ?? null,
  goalNameSnapshot: goals.find(({ id }) => id === transaction.goalId).name,
  operationType: transaction.kind === 'deposit' ? 'Added Savings' : 'Withdrawal',
})).sort((left, right) => left.occurredAt.localeCompare(right.occurredAt));

const rolloverState = advanceMonthlyRollover({
  rolloverMinor: 0,
  cycleStartDate: '2026-11-01',
  targetCycleStartDate: '2026-12-01',
  cycleStartDay: 1,
  allowanceMinor: minor(18000),
  expenses,
  incomes,
  goalTransactions,
});

const preferences = {
  name: 'Ishaan',
  currency: 'INR',
  allowanceMinor: minor(18000),
  cycleStartDay: 1,
  budgetingMode: 'monthly_cycle',
  noCycleOpeningBalanceMinor: 0,
  noCycleExpensesThroughId: 0,
  noCycleIncomesThroughId: 0,
  noCycleGoalTransactionsThroughId: 0,
  monthlyEffectiveAt: null,
  monthlyRolloverMinor: rolloverState.rolloverMinor,
  monthlyRolloverCycleStart: rolloverState.cycleStartDate,
  themeMode: 'system',
  pacingMode: 'adaptive',
  onboarded: true,
  tutorialStatus: 'completed',
  tutorialStep: 1,
  tutorialVersion: 2,
  budgetNotificationsEnabled: true,
  inAppBudgetAlertsEnabled: true,
  dailyCheckInEnabled: true,
  dailyCheckInHour: 20,
  dailyCheckInMinute: 30,
  soundEffectsEnabled: true,
  soundVolume: 0.6,
  hapticsEnabled: true,
  animationMode: 'full',
  celebrationsEnabled: true,
  visualStyle: 'original',
};
const budgets = {
  Food: minor(4500),
  Transport: minor(2500),
  Study: minor(3000),
  Social: minor(2800),
  Shopping: minor(2600),
  Other: minor(2000),
};

const dailyCounts = new Map(dates.map((date) => [date, 0]));
for (const transaction of [...expenses, ...incomes]) {
  const date = transaction.occurredAt.slice(0, 10);
  dailyCounts.set(date, dailyCounts.get(date) + 1);
}
for (const date of dates) {
  const count = dailyCounts.get(date);
  if (zeroSpendSet.has(date)) {
    if (expenses.some((expense) => expense.occurredAt.slice(0, 10) === date)) {
      throw new Error(`${date} is marked zero-spend but contains an expense.`);
    }
  } else if (count < 2) {
    throw new Error(`${date} must have at least two income or expense transactions.`);
  }
}

const transactionIds = [...expenses, ...incomes, ...goalTransactions].map(({ id }) => id);
if (new Set(transactionIds).size !== transactionIds.length) {
  throw new Error('Expense, income, and savings transaction IDs must be unique.');
}
for (const records of [expenses, incomes, goalTransactions]) {
  const timestamps = records.map(({ occurredAt }) => Date.parse(occurredAt));
  if (timestamps.some((timestamp, index) => index > 0 && timestamp < timestamps[index - 1])) {
    throw new Error('Each transaction ledger must be chronologically ordered.');
  }
}

const backup = JSON.parse(generateBackupJSON(
  preferences,
  expenses,
  goals,
  budgets,
  zeroSpendDays,
  incomes,
  goalTransactions
));
const validated = parseRestoreBackupJSON(JSON.stringify(backup));
validateBackupPayload(validated.data);

const totals = calculateCycleLedgerTotals({
  cycleStartDate: `${START_DATE}T00:00:00.000Z`,
  cycleEndDate: '2026-12-17T00:00:00.000Z',
  expenses,
  incomes,
  goalTransactions,
});
const currentCycleTotals = calculateCycleLedgerTotals({
  cycleStartDate: '2026-12-01T00:00:00.000Z',
  cycleEndDate: '2026-12-17T00:00:00.000Z',
  expenses,
  incomes,
  goalTransactions,
});
const budgetSummary = calculateBudgetSummary({
  allowanceMinor: preferences.allowanceMinor,
  rolloverMinor: preferences.monthlyRolloverMinor,
  incomes,
  cycleStartDate: '2026-12-01T00:00:00.000Z',
  cycleThroughDate: '2026-12-16T23:59:59.999Z',
  expenseMinor: currentCycleTotals.expenseMinor,
  savingsActivityMinor: currentCycleTotals.savingsActivityMinor,
});
if (budgetSummary.availableMinor <= 0) {
  throw new Error('Demo finances must retain a positive available balance.');
}

const outputPath = path.join(path.dirname(fileURLToPath(import.meta.url)), 'presentation-demo-backup.json');
fs.writeFileSync(outputPath, `${JSON.stringify(backup, null, 2)}\n`);
console.log(JSON.stringify({
  file: outputPath,
  dateRange: [START_DATE, END_DATE],
  calendarDays: dates.length,
  activeDays: dates.length - zeroSpendDays.length,
  zeroSpendDays,
  expenseCount: expenses.length,
  incomeCount: incomes.length,
  savingsTransactionCount: goalTransactions.length,
  totalExpensesMinor: totals.expenseMinor,
  totalIncomeMinor: totals.incomeMinor,
  netSavingsMinor: totals.savingsActivityMinor,
  decemberRolloverMinor: preferences.monthlyRolloverMinor,
  availableBalanceMinor: budgetSummary.availableMinor,
}, null, 2));
