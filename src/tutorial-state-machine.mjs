export const TUTORIAL_STEPS = [
  { id:'welcome', route:'/tutorial', target:null, type:'informational', title:'Welcome to PocketPal', instruction:'PocketPal is an offline student finance tracker. Start the guided tour to practise safely with demo data.' },
  { id:'dashboard-balance', route:'/', target:'dashboard-balance', type:'informational', title:'Available balance', instruction:'Your available balance comes from the existing monthly or no-fixed-cycle calculation.' },
  { id:'dashboard-progress', route:'/', target:'dashboard-progress', type:'informational', title:'Spending progress', instruction:'This progress uses recorded expenses against the eligible budget. Savings remain reserved separately.' },
  { id:'dashboard-room', route:'/', target:'dashboard-room', type:'informational', title:'Adaptive Room', instruction:'Adaptive Room and Daily Average use the app’s existing budget pacing calculations.' },
  { id:'dashboard-category', route:'/', target:'dashboard-category', type:'informational', title:'Category budgets', instruction:'Optional category limits help you review everyday spending by category.' },
  { id:'dashboard-add', route:'/', target:'dashboard-add', type:'interactive', action:'open-add', expectedRoute:'/add', title:'Open transaction entry', instruction:'Tap the green + Add button. The form will use demo records only.' },
  { id:'expense-mode', route:'/add', target:'add-expense-toggle', type:'interactive', action:'select-expense', title:'Choose Expense', instruction:'Tap Expense, then enter a demonstration expense.' },
  { id:'expense-amount', route:'/add', target:'expense-amount', type:'interactive', action:'enter-expense-amount', title:'Enter an amount', instruction:'Enter a valid positive amount in the demo amount field.' },
  { id:'expense-category', route:'/add', target:'expense-category', type:'interactive', action:'select-expense-category', title:'Select a category', instruction:'Choose any expense category. It stays inside tutorial demo state.' },
  { id:'expense-date', route:'/add', target:'expense-date', type:'informational', title:'Choose a date', instruction:'Today, yesterday, or 2 days ago are supported without changing real history.' },
  { id:'expense-submit', route:'/add', target:'expense-submit', type:'interactive', action:'submit-demo-expense', expectedRoute:'/', title:'Submit demonstration expense', instruction:'Enter a purpose and tap Record Spend to create only the temporary expense.' },
  { id:'income-mode', route:'/add', target:'add-expense-toggle', type:'interactive', action:'select-income', title:'Switch to Income', instruction:'Tap Income to practise adding money to the demonstration balance.' },
  { id:'income-source', route:'/add', target:'income-source', type:'interactive', action:'select-income-source', title:'Select an income source', instruction:'Choose Allowance, Scholarship, Part-time work, Freelance or Other.' },
  { id:'income-amount', route:'/add', target:'income-amount', type:'interactive', action:'enter-income-amount', title:'Enter an income amount', instruction:'Enter a valid positive amount for this temporary income.' },
  { id:'income-submit', route:'/add', target:'income-submit', type:'interactive', action:'submit-demo-income', expectedRoute:'/', title:'Submit demonstration income', instruction:'Tap Add Income to record the temporary entry. No SQLite row is created.' },
  { id:'activity-open', route:'/', target:'activity-tab', type:'interactive', action:'open-activity', expectedRoute:'/activity', title:'Open Activity', instruction:'Tap the Activity tab to review temporary expense and income records.' },
  { id:'activity-filter', route:'/activity', target:'activity-filter', type:'interactive', action:'use-activity-filter', title:'Filter Activity', instruction:'Choose Expenses to review the demonstration purchase.' },
  { id:'activity-edit-expense', route:'/activity', target:'activity-expense-edit', type:'interactive', action:'open-demo-expense-edit', expectedRoute:'/edit', title:'Open expense editor', instruction:'Open Edit on the temporary expense to practise changing it safely.' },
  { id:'activity-edit-expense-amount', route:'/edit', target:'edit-expense-amount', type:'interactive', action:'change-demo-expense', title:'Change the demo expense', instruction:'Enter a different positive amount for the temporary expense.' },
  { id:'activity-edit-expense-save', route:'/edit', target:'activity-expense-edit-submit', type:'interactive', action:'edit-demo-expense', expectedRoute:'/activity', title:'Save the demo expense', instruction:'Tap Save Changes to keep the edited expense in temporary demo state.' },
  { id:'activity-edit-income', route:'/activity', target:'activity-income-edit', type:'interactive', action:'open-demo-income-edit', expectedRoute:'/income-edit', title:'Open income editor', instruction:'Open Edit Income on the temporary income to practise changing it safely.' },
  { id:'activity-edit-income-amount', route:'/income-edit', target:'edit-income-amount', type:'interactive', action:'change-demo-income', title:'Change the demo income', instruction:'Enter a different positive amount for the temporary income.' },
  { id:'activity-edit-income-save', route:'/income-edit', target:'activity-income-edit-submit', type:'interactive', action:'edit-demo-income', expectedRoute:'/activity', title:'Save the demo income', instruction:'Tap Save Changes to keep the edited income in temporary demo state.' },
  { id:'activity-delete', route:'/activity', target:'activity-expense-delete', type:'interactive', action:'delete-demo-expense', expectedRoute:'/activity', title:'Delete demonstration transaction', instruction:'Open Remove on a demo expense and confirm deletion. Real transactions are never affected.' },
  { id:'insights-open', route:'/insights', target:'insights-tabs', type:'informational', title:'Insights', instruction:'Insights use your real recorded data; in this demo view no fake analytics are added.' },
  { id:'insights-period', route:'/insights', target:'insights-period', type:'interactive', action:'use-insights-period', title:'Try a reporting period', instruction:'Change a real period or tab selector to explore the reports.' },
  { id:'goals-open', route:'/', target:'goals-tab', type:'interactive', action:'open-goals', expectedRoute:'/goals', title:'Open Savings Goals', instruction:'Tap Goals in the bottom navigation to view savings goals.' },
  { id:'goal-create', route:'/goals', target:'goals-create', type:'interactive', action:'open-goal-create', expectedRoute:'/goal-create', title:'Create a demo goal', instruction:'Tap + New Goal to open the goal form.' },
  { id:'goal-name', route:'/goal-create', target:'goal-create-name', type:'interactive', action:'enter-demo-goal-name', title:'Name your demo goal', instruction:'Enter a short name for the temporary savings goal.' },
  { id:'goal-amount', route:'/goal-create', target:'goal-create-amount', type:'interactive', action:'enter-demo-goal-amount', title:'Set a demo target', instruction:'Enter a positive target amount for the temporary goal.' },
  { id:'goal-submit', route:'/goal-create', target:'goal-create-submit', type:'interactive', action:'submit-demo-goal', expectedRoute:'/goals', title:'Save demo goal', instruction:'Tap Create Goal. It exists only in tutorial memory.' },
  { id:'goal-add-open', route:'/goals', target:'goal-add', type:'interactive', action:'open-demo-goal-add', expectedRoute:'/goal-add', title:'Open savings allocation', instruction:'Tap Add Savings on the temporary goal.' },
  { id:'goal-add-amount', route:'/goal-add', target:'goal-add-amount', type:'interactive', action:'enter-demo-goal-add-amount', title:'Choose an amount to save', instruction:'Enter a positive amount no greater than the remaining demo goal target.' },
  { id:'goal-add-submit', route:'/goal-add', target:'goal-add-submit', type:'interactive', action:'allocate-demo-savings', expectedRoute:'/goals', title:'Record demo savings', instruction:'Tap Record Contribution to add this amount to the temporary goal.' },
  { id:'goal-withdraw-open', route:'/goals', target:'goal-withdraw', type:'interactive', action:'open-demo-goal-withdraw', expectedRoute:'/goal-withdraw', title:'Open savings withdrawal', instruction:'Tap Withdraw Savings on the temporary goal.' },
  { id:'goal-withdraw-amount', route:'/goal-withdraw', target:'goal-withdraw-amount', type:'interactive', action:'enter-demo-goal-withdraw-amount', title:'Choose an amount to withdraw', instruction:'Enter a positive amount no greater than the demo goal balance.' },
  { id:'goal-withdraw-submit', route:'/goal-withdraw', target:'goal-withdraw-submit', type:'interactive', action:'withdraw-demo-savings', expectedRoute:'/goals', title:'Record demo withdrawal', instruction:'Tap Record Withdrawal to return this amount to the demo balance.' },
  { id:'goal-delete', route:'/goals', target:'goal-delete', type:'interactive', action:'delete-demo-goal', expectedRoute:'/goals', title:'Delete demo goal', instruction:'Open Delete on the temporary goal and confirm its safe demo removal.' },
  { id:'profile-mode', route:'/profile', target:'profile-budget-mode', type:'interactive', action:'preview-budget-mode', title:'Budgeting mode', instruction:'Explore the real Monthly Cycle and No Fixed Cycle controls. Changes stay preview-only during the tutorial.' },
  { id:'profile-theme', route:'/profile', target:'profile-theme', type:'interactive', action:'preview-theme', title:'Preview a theme', instruction:'Choose Light, Dark or System. Your original theme will be restored on exit.' },
  { id:'profile-reminders', route:'/profile', target:'profile-reminders', type:'informational', title:'Reminders and alerts', instruction:'Explore reminder preferences. No Android permission or real reminder is activated during the tour.' },
  { id:'profile-backup', route:'/profile', target:'profile-backup', type:'informational', title:'Backup and reset', instruction:'Exports are available normally, while restore and Reset All Data are blocked in demo mode.' },
  { id:'completion', route:'/tutorial', target:null, type:'informational', title:'Tutorial complete', instruction:'Finish to discard every demo record and restore your original PocketPal settings.' },
];

export function clampStepIndex(index) {
  const parsed = Number(index);
  if (!Number.isFinite(parsed)) return 0;
  return Math.min(TUTORIAL_STEPS.length - 1, Math.max(0, Math.trunc(parsed)));
}

export function getTutorialStep(index) {
  return TUTORIAL_STEPS[clampStepIndex(index)];
}

let activeStepIndex = 0;
const stepListeners = new Set();

export function setActiveTutorialStep(index) {
  activeStepIndex = clampStepIndex(index);
  completedActions.clear();
  actionListeners.forEach((listener) => listener(null));
  stepListeners.forEach((listener) => listener(activeStepIndex));
}

export function getActiveTutorialStepIndex() {
  return activeStepIndex;
}

export function subscribeActiveTutorialStep(listener) {
  stepListeners.add(listener);
  return () => stepListeners.delete(listener);
}

const completedActions = new Set();
const actionListeners = new Set();

export function markTutorialAction(action) {
  if (!action || getTutorialStep(activeStepIndex).action !== action) return;
  completedActions.add(action);
  actionListeners.forEach((listener) => listener(action));
}

export function isTutorialActionCompleted(action) {
  return Boolean(action && completedActions.has(action));
}

export function clearTutorialActions() {
  completedActions.clear();
  actionListeners.forEach((listener) => listener(null));
}

export function subscribeTutorialActions(listener) {
  actionListeners.add(listener);
  return () => actionListeners.delete(listener);
}

export function getTutorialTargetForRoute(step, route) {
  const routeTarget = step.targetRoutes?.find((item) => item.route === route);
  if (routeTarget) return routeTarget.target;
  return step.route === route ? step.target : null;
}

export function isTutorialStepReady(step, actionCompleted, route) {
  if (!step.action || !actionCompleted) return false;
  return !step.expectedRoute || step.expectedRoute === route;
}
