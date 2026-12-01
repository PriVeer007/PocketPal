import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addDemoExpense, updateDemoExpense, deleteDemoExpense,
  addDemoIncome, updateDemoIncome, deleteDemoIncome,
  addDemoGoal, updateDemoGoal, addDemoGoalTransaction, deleteDemoGoal,
  createTutorialDemoState,
} from './tutorial-demo.mjs';

test('tutorial demo records support full isolated expense, income, and goal CRUD', () => {
  const state = createTutorialDemoState();
  const expense = addDemoExpense(state, { amountMinor: 1000, title: '', category: 'Food', occurredAt: '2026-11-29T00:00:00Z', reflection: null, note: null });
  assert.equal(state.expenses.length, 1);
  updateDemoExpense(state, { ...expense, amountMinor: 750, category: 'Study' });
  assert.equal(state.expenses[0].amountMinor, 750);
  deleteDemoExpense(state, expense.id);
  assert.equal(state.expenses.length, 0);

  const income = addDemoIncome(state, { amountMinor: 5000, title: 'Scholarship', source: 'Scholarship', occurredAt: '2026-11-29T00:00:00Z', note: null });
  updateDemoIncome(state, { ...income, amountMinor: 6000, source: 'Part-time work' });
  assert.equal(state.incomes[0].source, 'Part-time work');
  deleteDemoIncome(state, income.id);
  assert.equal(state.incomes.length, 0);

  const goal = addDemoGoal(state, 'Tutorial Laptop', 10000);
  updateDemoGoal(state, { ...goal, name: 'Updated Laptop Goal' });
  addDemoGoalTransaction(state, goal.id, 'deposit', 2500);
  assert.equal(state.goals[0].savedMinor, 2500);
  addDemoGoalTransaction(state, goal.id, 'withdrawal', 500);
  assert.equal(state.goals[0].savedMinor, 2000);
  deleteDemoGoal(state, goal.id);
  assert.equal(state.goals.length, 0);
  assert.equal(state.expenses.length, 0);
  assert.equal(state.incomes.length, 0);
});

test('demo cleanup leaves no temporary records', () => {
  const state = createTutorialDemoState();
  addDemoExpense(state, { amountMinor: 100, title: 'Temporary', category: 'Other', occurredAt: '2026-11-29T00:00:00Z', reflection: null, note: null });
  const cleaned = createTutorialDemoState();
  assert.equal(cleaned.expenses.length, 0);
  assert.equal(cleaned.goals.length, 0);
  assert.equal(cleaned.goalTransactions.length, 0);
});
