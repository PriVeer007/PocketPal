import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { generateBackupJSON, validateBackupPayload } from '../src/finance.mjs';

const minor = (rupees) => Math.round(rupees * 100);
const iso = (day, hour = 12, minute = 0) => new Date(`2026-${day}T${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:00.000Z`).toISOString();

const expense = (id, date, amount, title, category, reflection = 'Needed', note = null) => ({
  id, amountMinor: minor(amount), title, category, occurredAt: iso(date), reflection, note,
});

const income = (id, date, amount, title, source, note = null) => ({
  id, amountMinor: minor(amount), title, source, occurredAt: iso(date), note,
});

const expenses = [
  expense(1001, '10-20', 165, 'PG breakfast and filter coffee', 'Food'),
  expense(1002, '10-23', 45, 'Metro fare to campus', 'Transport'),
  expense(1003, '10-25', 320, 'Mess lunch for friends', 'Food', 'Spontaneous'),
  expense(1004, '10-27', 780, 'Course printing and lab reference sheets', 'Study', 'Planned'),
  expense(1005, '10-29', 95, 'Auto ride in rain', 'Transport'),
  expense(1006, '10-31', 640, 'Cinema ticket and snacks', 'Social', 'Spontaneous'),
  expense(1007, '11-02', 185, 'Breakfast and fruit bowl', 'Food'),
  expense(1008, '11-03', 420, 'Bus pass top-up', 'Transport', 'Planned'),
  expense(1009, '11-05', 260, 'Vegetarian mess lunch', 'Food'),
  expense(1010, '11-07', 550, 'Library stationery refill', 'Study', 'Planned'),
  expense(1011, '11-09', 175, 'Canteen dinner', 'Food'),
  expense(1012, '11-11', 220, 'Personal grooming kit', 'Shopping', 'Needed'),
  expense(1013, '11-13', 480, 'Friends dinner near campus', 'Social', 'Just wanted it'),
  expense(1014, '11-15', 135, 'Laundry and detergent', 'Other', 'Needed'),
  expense(1015, '11-16', 210, 'Lunch and tea', 'Food'),
  expense(1016, '11-18', 360, 'Notebook set and graph sheets', 'Study', 'Planned'),
  expense(1017, '11-20', 650, 'Casual footwear sale', 'Shopping', 'Planned'),
  expense(1018, '11-22', 195, 'PG grocery restock', 'Food', 'Planned'),
  expense(1019, '11-24', 85, 'Auto ride home', 'Transport'),
  expense(1020, '11-26', 410, 'Bowling arcade session', 'Social', 'Spontaneous'),
  expense(1021, '11-28', 240, 'South Indian breakfast', 'Food'),
  expense(1022, '11-30', 290, 'Mobile data recharge', 'Other', 'Planned'),
  expense(1023, '12-01', 175, 'PG breakfast', 'Food'),
  expense(1024, '12-02', 60, 'Metro fare', 'Transport'),
  expense(1025, '12-03', 480, 'Textbook second-hand copy', 'Study', 'Planned'),
  expense(1026, '12-06', 225, 'Canteen lunch with classmates', 'Food'),
];

const incomes = [
  income(2001, '10-22', 8000, 'October family allowance', 'Family transfer'),
  income(2002, '11-01', 12000, 'November monthly allowance', 'Family transfer'),
  income(2003, '11-10', 1500, 'Family exam top-up', 'Allowance'),
  income(2004, '11-16', 2200, 'Weekend tutoring payment', 'Part-time work'),
  income(2005, '11-28', 1800, 'Freelance presentation design', 'Freelance'),
  income(2006, '12-01', 12000, 'December monthly allowance', 'Family transfer'),
];

const goals = [
  { id: 3001, name: 'Emergency cushion', targetMinor: minor(5000), savedMinor: minor(2100), createdAt: iso('10-22', 9), deletedAt: null },
  { id: 3002, name: 'College trip', targetMinor: minor(3000), savedMinor: minor(1400), createdAt: iso('11-02', 9), deletedAt: null },
  { id: 3003, name: 'Laptop charger', targetMinor: minor(1500), savedMinor: minor(800), createdAt: iso('11-10', 9), deletedAt: null },
  { id: 3004, name: 'Course bundle', targetMinor: minor(1000), savedMinor: minor(0), createdAt: iso('11-14', 9), deletedAt: iso('11-29', 18) },
];

const goalTransactions = [
  { id: 4001, goalId: 3001, kind: 'deposit', amountMinor: minor(1000), occurredAt: iso('10-24', 10), note: null, goalNameSnapshot: 'Emergency cushion', operationType: 'Added Savings' },
  { id: 4002, goalId: 3001, kind: 'deposit', amountMinor: minor(700), occurredAt: iso('11-08', 10), note: null, goalNameSnapshot: 'Emergency cushion', operationType: 'Added Savings' },
  { id: 4003, goalId: 3001, kind: 'deposit', amountMinor: minor(900), occurredAt: iso('11-22', 10), note: null, goalNameSnapshot: 'Emergency cushion', operationType: 'Added Savings' },
  { id: 4004, goalId: 3001, kind: 'withdrawal', amountMinor: minor(500), occurredAt: iso('12-03', 17), note: 'Unexpected medical co-pay', goalNameSnapshot: 'Emergency cushion', operationType: 'Withdrawal' },
  { id: 4005, goalId: 3002, kind: 'deposit', amountMinor: minor(500), occurredAt: iso('11-05', 10), note: null, goalNameSnapshot: 'College trip', operationType: 'Added Savings' },
  { id: 4006, goalId: 3002, kind: 'deposit', amountMinor: minor(900), occurredAt: iso('11-19', 10), note: null, goalNameSnapshot: 'College trip', operationType: 'Added Savings' },
  { id: 4007, goalId: 3003, kind: 'deposit', amountMinor: minor(300), occurredAt: iso('11-12', 10), note: null, goalNameSnapshot: 'Laptop charger', operationType: 'Added Savings' },
  { id: 4008, goalId: 3003, kind: 'deposit', amountMinor: minor(500), occurredAt: iso('11-25', 10), note: null, goalNameSnapshot: 'Laptop charger', operationType: 'Added Savings' },
  { id: 4009, goalId: 3004, kind: 'deposit', amountMinor: minor(600), occurredAt: iso('11-15', 10), note: null, goalNameSnapshot: 'Course bundle', operationType: 'Added Savings' },
  { id: 4010, goalId: 3004, kind: 'withdrawal', amountMinor: minor(600), occurredAt: iso('11-29', 18), note: 'Withdrawn from deleted Course bundle', goalNameSnapshot: 'Course bundle', operationType: 'Deleted Goal Withdrawal' },
];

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

const zeroSpendDays = [
  '2026-10-24', '2026-10-26', '2026-10-28', '2026-10-30',
  '2026-11-04', '2026-11-06', '2026-11-08', '2026-11-12',
  '2026-11-14', '2026-11-17', '2026-11-21', '2026-11-23',
  '2026-11-27', '2026-11-29', '2026-12-05',
];

const backup = generateBackupJSON(preferences, expenses, goals, budgets, zeroSpendDays, incomes, goalTransactions);
validateBackupPayload(JSON.parse(backup));
fs.writeFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'presentation-demo-backup.json'), backup + '\n');
