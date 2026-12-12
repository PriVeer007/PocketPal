import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { advanceMonthlyRollover, generateBackupJSON, validateBackupPayload } from '../src/finance.mjs';

const minor = (rupees) => Math.round(rupees * 100);
const iso = (date, hour = 12, minute = 0) => {
  const timestamp = new Date(`${date}T00:00:00.000Z`);
  timestamp.setUTCHours(hour, minute, 0, 0);
  return timestamp.toISOString();
};

const expense = (id, date, hour, amount, title, category, reflection = 'Needed', note = null) => ({
  id, amountMinor: minor(amount), title, category, occurredAt: iso(date, hour), reflection, note,
});

const income = (id, date, hour, amount, title, source, note = null) => ({
  id, amountMinor: minor(amount), title, source, occurredAt: iso(date, hour), note,
});

const START_DATE = '2026-10-20';
const END_DATE = '2026-12-06';
const categoryDetails = [
  { category: 'Food', titles: ['PG breakfast and filter coffee', 'Canteen lunch with classmates', 'Fruit and yoghurt from campus shop', 'Evening dosa near the library', 'Mess dinner and tea'], amounts: [65, 145, 95, 120, 180] },
  { category: 'Transport', titles: ['Metro fare to campus', 'Bus ride back from class', 'Shared auto after evening study', 'Campus shuttle pass top-up'], amounts: [35, 45, 70, 90] },
  { category: 'Study', titles: ['Printed lecture notes', 'Graph sheets and lab record', 'Notebook refill for coursework', 'Library photocopy balance'], amounts: [55, 85, 130, 210] },
  { category: 'Social', titles: ['Tea with a project group', 'Weekend snack with friends', 'Club activity entry', 'Movie ticket split'], amounts: [90, 160, 240, 320] },
  { category: 'Shopping', titles: ['Laundry supplies', 'Phone cable replacement', 'Personal care essentials', 'Rain cover for backpack'], amounts: [110, 175, 260, 390] },
  { category: 'Other', titles: ['Mobile data add-on', 'Water bottle refill', 'Small room supplies', 'Prescription refill'], amounts: [49, 80, 145, 230] },
];
const reflectionOptions = ['Needed', 'Planned', 'Spontaneous', 'Just wanted it'];
const dates = [];
for (let date = new Date(`${START_DATE}T00:00:00.000Z`); date <= new Date(`${END_DATE}T00:00:00.000Z`); date.setUTCDate(date.getUTCDate() + 1)) {
  dates.push(date.toISOString().slice(0, 10));
}

const expenses = [];
for (const [dayIndex, date] of dates.entries()) {
  const first = categoryDetails[dayIndex % categoryDetails.length];
  const second = categoryDetails[(dayIndex * 5 + 2) % categoryDetails.length];
  expenses.push(
    expense(
      1001 + expenses.length,
      date,
      8 + (dayIndex % 3),
      first.amounts[(dayIndex * 3) % first.amounts.length] + (dayIndex % 4) * 7,
      `${first.titles[dayIndex % first.titles.length]}${dayIndex % 2 ? ` (${date.slice(5)})` : ''}`,
      first.category,
      reflectionOptions[dayIndex % reflectionOptions.length]
    ),
    expense(
      1002 + expenses.length,
      date,
      13 + (dayIndex % 7),
      second.amounts[(dayIndex + 1) % second.amounts.length] + (dayIndex % 5) * 9,
      `${second.titles[(dayIndex + 1) % second.titles.length]}${dayIndex % 3 ? ` (${date.slice(5)})` : ''}`,
      second.category,
      reflectionOptions[(dayIndex + 1) % reflectionOptions.length]
    )
  );
  if (dayIndex % 6 === 3) {
    const extra = categoryDetails[(dayIndex + 3) % categoryDetails.length];
    expenses.push(
      expense(
        1001 + expenses.length,
        date,
        17 + (dayIndex % 5),
        extra.amounts[dayIndex % extra.amounts.length] + dayIndex,
        `${extra.titles[(dayIndex + 2) % extra.titles.length]} (${date.slice(5)} evening)`,
        extra.category,
        reflectionOptions[(dayIndex + 2) % reflectionOptions.length]
      )
    );
  }
}

const incomes = [
  income(2001, '2026-10-22', 10, 1500, 'Family exam-week top-up', 'Allowance'),
  income(2002, '2026-10-29', 16, 1200, 'Campus research scholarship instalment', 'Scholarship'),
  income(2003, '2026-11-01', 9, 1200, 'Family lab-supplies top-up', 'Allowance'),
  income(2004, '2026-11-08', 18, 2200, 'Weekend tutoring payment', 'Part-time work'),
  income(2005, '2026-11-14', 14, 1800, 'Freelance poster design', 'Freelance'),
  income(2006, '2026-11-19', 12, 900, 'Used textbook sale', 'Other'),
  income(2007, '2026-11-23', 19, 1700, 'Weekend tutoring payment', 'Part-time work'),
  income(2008, '2026-11-27', 11, 1500, 'Scholarship travel allowance', 'Scholarship'),
  income(2009, '2026-12-01', 9, 1000, 'Family travel top-up', 'Allowance'),
  income(2010, '2026-12-04', 16, 2100, 'Freelance presentation layout', 'Freelance'),
  income(2011, '2026-12-06', 15, 750, 'Campus poster contest prize', 'Design award'),
];

const goals = [
  { id: 3001, name: 'Emergency cushion', targetMinor: minor(5000), savedMinor: minor(2100), createdAt: iso('2026-10-22', 9), deletedAt: null },
  { id: 3002, name: 'College trip', targetMinor: minor(3000), savedMinor: minor(1400), createdAt: iso('2026-11-02', 9), deletedAt: null },
  { id: 3003, name: 'Laptop charger', targetMinor: minor(1500), savedMinor: minor(800), createdAt: iso('2026-11-10', 9), deletedAt: null },
  { id: 3004, name: 'Course bundle', targetMinor: minor(1000), savedMinor: minor(0), createdAt: iso('2026-11-14', 9), deletedAt: iso('2026-11-29', 18) },
];

const goalTransactions = [
  { id: 4001, goalId: 3001, kind: 'deposit', amountMinor: minor(1000), occurredAt: iso('2026-10-24', 10), note: null, goalNameSnapshot: 'Emergency cushion', operationType: 'Added Savings' },
  { id: 4005, goalId: 3002, kind: 'deposit', amountMinor: minor(500), occurredAt: iso('2026-11-05', 10), note: null, goalNameSnapshot: 'College trip', operationType: 'Added Savings' },
  { id: 4002, goalId: 3001, kind: 'deposit', amountMinor: minor(700), occurredAt: iso('2026-11-08', 10), note: null, goalNameSnapshot: 'Emergency cushion', operationType: 'Added Savings' },
  { id: 4007, goalId: 3003, kind: 'deposit', amountMinor: minor(300), occurredAt: iso('2026-11-12', 10), note: null, goalNameSnapshot: 'Laptop charger', operationType: 'Added Savings' },
  { id: 4009, goalId: 3004, kind: 'deposit', amountMinor: minor(600), occurredAt: iso('2026-11-15', 10), note: null, goalNameSnapshot: 'Course bundle', operationType: 'Added Savings' },
  { id: 4006, goalId: 3002, kind: 'deposit', amountMinor: minor(900), occurredAt: iso('2026-11-19', 10), note: null, goalNameSnapshot: 'College trip', operationType: 'Added Savings' },
  { id: 4003, goalId: 3001, kind: 'deposit', amountMinor: minor(900), occurredAt: iso('2026-11-22', 10), note: null, goalNameSnapshot: 'Emergency cushion', operationType: 'Added Savings' },
  { id: 4008, goalId: 3003, kind: 'deposit', amountMinor: minor(500), occurredAt: iso('2026-11-25', 10), note: null, goalNameSnapshot: 'Laptop charger', operationType: 'Added Savings' },
  { id: 4010, goalId: 3004, kind: 'withdrawal', amountMinor: minor(600), occurredAt: iso('2026-11-29', 18), note: 'Withdrawn from deleted Course bundle', goalNameSnapshot: 'Course bundle', operationType: 'Deleted Goal Withdrawal' },
  { id: 4004, goalId: 3001, kind: 'withdrawal', amountMinor: minor(500), occurredAt: iso('2026-12-03', 17), note: 'Unexpected medical co-pay', goalNameSnapshot: 'Emergency cushion', operationType: 'Withdrawal' },
];

const rolloverState = advanceMonthlyRollover({
  rolloverMinor: 0,
  cycleStartDate: '2026-10-01',
  targetCycleStartDate: '2026-12-01',
  cycleStartDay: 1,
  allowanceMinor: minor(12000),
  expenses,
  incomes,
  goalTransactions,
});

const preferences = {
  name: 'Ishaan',
  currency: 'INR',
  allowanceMinor: minor(12000),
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
  budgetNotificationsEnabled: true,
  inAppBudgetAlertsEnabled: true,
  dailyCheckInEnabled: true,
  dailyCheckInHour: 20,
  dailyCheckInMinute: 30,
};

const budgets = {
  Food: minor(3000),
  Transport: minor(1800),
  Study: minor(2200),
  Social: minor(1800),
  Shopping: minor(1800),
  Other: minor(800),
};

const zeroSpendDays = [];

const countsByDate = new Map(dates.map((date) => [date, 0]));
for (const transaction of [...expenses, ...incomes]) {
  const date = transaction.occurredAt.slice(0, 10);
  if (countsByDate.has(date)) countsByDate.set(date, countsByDate.get(date) + 1);
}
if (dates.length < 40 || [...countsByDate.values()].some((count) => count < 2)) {
  throw new Error('Presentation backup must cover 40 consecutive days with at least two income/expense transactions each.');
}
const allTransactionIds = [...expenses, ...incomes, ...goalTransactions].map(({ id }) => id);
if (new Set(allTransactionIds).size !== allTransactionIds.length) {
  throw new Error('Presentation backup transaction IDs must be unique.');
}
const backup = generateBackupJSON(preferences, expenses, goals, budgets, zeroSpendDays, incomes, goalTransactions);
validateBackupPayload(JSON.parse(backup));
fs.writeFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'presentation-demo-backup.json'), backup + '\n');
