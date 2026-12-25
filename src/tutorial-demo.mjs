export function createTutorialDemoState() {
  return {
    expenses: [],
    incomes: [],
    goals: [],
    goalTransactions: [],
    budgets: {},
    zeroSpendDays: [],
    themePreview: null,
  };
}

function nextId(records) {
  return records.reduce((maximum, record) => Math.max(maximum, Number(record.id) || 0), 0) + 1;
}

export function addDemoExpense(state, expense) {
  const record = { ...expense, id: nextId(state.expenses), title: expense.title?.trim() || 'Tutorial Expense' };
  state.expenses = [record, ...state.expenses];
  return record;
}

export function updateDemoExpense(state, expense) {
  state.expenses = state.expenses.map((record) => record.id === expense.id ? { ...record, ...expense } : record);
  return expense;
}

export function deleteDemoExpense(state, id) {
  state.expenses = state.expenses.filter((record) => record.id !== id);
}

export function addDemoIncome(state, income) {
  const record = { ...income, id: nextId(state.incomes), title: income.title?.trim() || 'Tutorial Income' };
  state.incomes = [record, ...state.incomes];
  return record;
}

export function updateDemoIncome(state, income) {
  state.incomes = state.incomes.map((record) => record.id === income.id ? { ...record, ...income } : record);
  return income;
}

export function deleteDemoIncome(state, id) {
  state.incomes = state.incomes.filter((record) => record.id !== id);
}

export function addDemoGoal(state, name, targetMinor) {
  const id = nextId(state.goals);
  const goal = { id, name: name.trim() || 'Tutorial Savings Goal', targetMinor, savedMinor: 0, createdAt: new Date().toISOString(), deletedAt: null };
  state.goals = [goal, ...state.goals];
  return goal;
}

export function updateDemoGoal(state, goal) {
  state.goals = state.goals.map((record) => record.id === goal.id ? { ...record, ...goal } : record);
}

export function addDemoGoalTransaction(state, goalId, kind, amountMinor) {
  const goal = state.goals.find((record) => record.id === goalId);
  if (!goal) throw new Error('Tutorial goal was not found.');
  if (kind === 'withdrawal' && amountMinor > goal.savedMinor) throw new Error('Withdrawal exceeds the demonstration balance.');
  if (kind === 'deposit' && goal.savedMinor + amountMinor > goal.targetMinor) throw new Error('Contribution would exceed the goal target.');
  goal.savedMinor = kind === 'deposit' ? goal.savedMinor + amountMinor : goal.savedMinor - amountMinor;
  state.goalTransactions = [{
    id: nextId(state.goalTransactions),
    goalId,
    kind,
    amountMinor,
    occurredAt: new Date().toISOString(),
    note: null,
  }, ...state.goalTransactions];
}

export function deleteDemoGoal(state, id) {
  const goal = state.goals.find((record) => record.id === id);
  if (goal && goal.savedMinor > 0) {
    state.goalTransactions = [{
      id: nextId(state.goalTransactions),
      goalId: goal.id,
      kind: 'withdrawal',
      amountMinor: goal.savedMinor,
      occurredAt: new Date().toISOString(),
      note: 'Tutorial goal deletion refund',
      goalNameSnapshot: goal.name,
      operationType: 'Deleted Goal Withdrawal',
    }, ...state.goalTransactions];
  }
  state.goals = state.goals.filter((goal) => goal.id !== id);
}

export function setDemoBudget(state, category, amountMinor) {
  state.budgets = { ...state.budgets, [category]: amountMinor };
}

export function setDemoZeroSpendDay(state, dateKey) {
  state.zeroSpendDays = Array.from(new Set([...state.zeroSpendDays, dateKey])).sort((a, b) => b.localeCompare(a));
}

export function removeDemoZeroSpendDay(state, dateKey) {
  state.zeroSpendDays = state.zeroSpendDays.filter((day) => day !== dateKey);
}
