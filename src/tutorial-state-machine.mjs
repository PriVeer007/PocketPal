export const TUTORIAL_STEPS = [
  { id:'welcome', route:'/tutorial', target:null, type:'informational', title:'Welcome to PocketPal', instruction:'PocketPal is an offline student finance tracker. This guided tour uses isolated demonstration data so you can practise safely.' },
  { id:'dashboard-balance', route:'/', target:'dashboard-balance', type:'informational', title:'Available balance', instruction:'This card shows the money currently available. It already reflects expenses, income, savings allocations and withdrawals.' },
  { id:'dashboard-allowance', route:'/', target:'dashboard-balance', type:'informational', title:'Monthly allowance', instruction:'Monthly Cycle starts from your configured allowance. The dashboard shows the adjusted cycle budget and any eligible income.' },
  { id:'dashboard-extra-income', route:'/', target:'dashboard-balance', type:'informational', title:'Extra income', instruction:'Income other than your configured allowance is added to the eligible cycle budget, while the transaction history remains separate.' },
  { id:'dashboard-rollover', route:'/', target:'dashboard-balance', type:'informational', title:'Previous cycle rollover', instruction:'Unspent cycle money can carry forward according to the existing rollover architecture. No Fixed Cycle balances are preserved when Monthly Cycle activates.' },
  { id:'dashboard-progress', route:'/', target:'dashboard-progress', type:'informational', title:'Spending progress', instruction:'The progress bar compares cycle spending with the adjusted budget. Savings reservations are shown separately.' },
  { id:'dashboard-room', route:'/', target:'dashboard-room', type:'informational', title:'Daily room and average', instruction:'Adaptive Room and Daily Average use the active pacing mode and the current cycle dates.' },
  { id:'dashboard-breakdown', route:'/', target:'dashboard-budget-breakdown', type:'informational', title:'Budget breakdown', instruction:'Open the budget breakdown to inspect the configured allowance, extra income, spending and savings effects.' },
  { id:'dashboard-category', route:'/', target:'dashboard-category', type:'informational', title:'Category budgets', instruction:'Category limits help you review everyday spending by category without replacing the main available balance.' },
  { id:'dashboard-mode', route:'/', target:'dashboard-mode', type:'informational', title:'Budgeting mode', instruction:'The Dashboard heading and available-balance card always reflect the active mode. A future Monthly Cycle remains scheduled until its activation date.' },
  { id:'dashboard-add', route:'/', target:'dashboard-add', type:'interactive', action:'open-add', expectedRoute:'/add', title:'Open transaction entry', instruction:'Tap the green + button to practise recording a demonstration expense or income.' },
  { id:'expense-mode', route:'/add', target:'add-expense-toggle', type:'interactive', action:'select-expense', title:'Choose Expense', instruction:'Tap Expense, then enter a demonstration expense.' },
  { id:'expense-amount', route:'/add', target:'expense-amount', type:'interactive', action:'enter-expense-amount', title:'Enter an expense amount', instruction:'Enter a valid positive amount in the demonstration amount field.' },
  { id:'expense-category', route:'/add', target:'expense-category', type:'interactive', action:'select-expense-category', title:'Choose an expense category', instruction:'Choose the category that best fits this demonstration purchase.' },
  { id:'expense-date', route:'/add', target:'expense-date', type:'informational', title:'Choose an expense date', instruction:'Today, yesterday and 2 days ago are supported. Tutorial entries remain temporary.' },
  { id:'zero-spend', route:'/add', target:'zero-spend-toggle', type:'interactive', action:'log-demo-zero-spend', expectedRoute:'/', title:'Log a Zero-Spend Day', instruction:'Tap Zero-Spend Day to practise maintaining your streak without recording a purchase.' },
  { id:'expense-submit', route:'/add', target:'expense-submit', type:'interactive', action:'submit-demo-expense', expectedRoute:'/', title:'Submit demonstration expense', instruction:'Tap Record Spend. The tutorial pre-fills a safe demonstration amount and purpose.' },
  { id:'income-mode', route:'/add', target:'add-expense-toggle', type:'interactive', action:'select-income', title:'Switch to Income', instruction:'Tap Income to practise adding money to the demonstration balance.' },
  { id:'income-source', route:'/add', target:'income-source', type:'interactive', action:'select-income-source', title:'Select an income source', instruction:'Choose Allowance, Scholarship, Part-time work, Freelance, Other or a custom source.' },
  { id:'income-amount', route:'/add', target:'income-amount', type:'interactive', action:'enter-income-amount', title:'Enter an income amount', instruction:'Enter a valid positive amount for this temporary income.' },
  { id:'income-submit', route:'/add', target:'income-submit', type:'interactive', action:'submit-demo-income', expectedRoute:'/', title:'Submit demonstration income', instruction:'Tap Add Income. No production SQLite row is created.' },
  { id:'activity-open', route:'/', target:'activity-tab', type:'interactive', action:'open-activity', expectedRoute:'/activity', title:'Open Activity', instruction:'Tap Activity to review temporary expense and income records.' },
  { id:'activity-filter', route:'/activity', target:'activity-filter', type:'interactive', action:'use-activity-filter', title:'Filter Activity', instruction:'Choose All Activity so both the demonstration expense and income remain visible.' },
  { id:'activity-edit-expense-open', route:'/activity', target:'activity-expense-edit', type:'interactive', action:'open-demo-expense-edit', expectedRoute:'/edit', title:'Open expense editor', instruction:'Open Edit on the temporary expense to practise changing it safely.' },
  { id:'activity-edit-expense-amount', route:'/edit', target:'edit-expense-amount', type:'interactive', action:'change-demo-expense', title:'Change the demo expense', instruction:'Enter a different positive amount for the temporary expense.' },
  { id:'activity-edit-expense-save', route:'/edit', target:'activity-expense-edit-submit', type:'interactive', action:'edit-demo-expense', expectedRoute:'/activity', title:'Save the demo expense', instruction:'Tap Save Changes to keep the edited expense in tutorial memory.' },
  { id:'activity-edit-income-open', route:'/activity', target:'activity-income-edit', type:'interactive', action:'open-demo-income-edit', expectedRoute:'/income-edit', title:'Open income editor', instruction:'Open Edit Income on the temporary income.' },
  { id:'activity-edit-income-amount', route:'/income-edit', target:'edit-income-amount', type:'interactive', action:'change-demo-income', title:'Change the demo income', instruction:'Enter a different positive amount for the temporary income.' },
  { id:'activity-edit-income-save', route:'/income-edit', target:'activity-income-edit-submit', type:'interactive', action:'edit-demo-income', expectedRoute:'/activity', title:'Save the demo income', instruction:'Tap Save Changes to keep the edited income in tutorial memory.' },
  { id:'activity-delete', route:'/activity', target:'activity-expense-delete', type:'interactive', action:'delete-demo-expense', expectedRoute:'/activity', title:'Delete demonstration transaction', instruction:'Open Remove on a demo expense and confirm deletion. Real transactions are never affected.' },
  { id:'insights-open', route:'/', target:'insights-tab', type:'interactive', action:'open-insights', expectedRoute:'/insights', title:'Open Insights', instruction:'Tap Insights to explore reports made from temporary demonstration records.' },
  { id:'insights-tabs', route:'/insights', target:'insights-tabs', type:'informational', title:'Choose an Insights tab', instruction:'Overview, Spending, Income and Savings views provide different perspectives on the same records.' },
  { id:'insights-period', route:'/insights', target:'insights-period', type:'interactive', action:'use-insights-period', title:'Try a reporting period', instruction:'Change the reporting period or selector to explore the available reports.' },
  { id:'insights-reports', route:'/insights', target:'insights-tabs', type:'informational', title:'Read the reports', instruction:'Check the period, totals and chart labels before drawing conclusions. Tutorial reports use only demo records.' },
  { id:'goals-open', route:'/', target:'goals-tab', type:'interactive', action:'open-goals', expectedRoute:'/goals', title:'Open Savings Goals', instruction:'Tap Goals to view the isolated demonstration savings goals.' },
  { id:'goal-create-open', route:'/goals', target:'goals-create', type:'interactive', action:'open-goal-create', expectedRoute:'/goal-create', title:'Create a demo goal', instruction:'Tap + New Goal to open the goal form.' },
  { id:'goal-name', route:'/goal-create', target:'goal-create-name', type:'interactive', action:'enter-demo-goal-name', title:'Name the demo goal', instruction:'Enter a short name for the temporary savings goal.' },
  { id:'goal-target', route:'/goal-create', target:'goal-create-amount', type:'interactive', action:'enter-demo-goal-amount', title:'Set a demo target', instruction:'Enter a positive target amount for the temporary goal.' },
  { id:'goal-submit', route:'/goal-create', target:'goal-create-submit', type:'interactive', action:'submit-demo-goal', expectedRoute:'/goals', title:'Save the demo goal', instruction:'Tap Create Goal. It exists only in tutorial memory.' },
  { id:'goal-edit-open', route:'/goals', target:'goal-edit', type:'interactive', action:'open-demo-goal-edit', expectedRoute:'/goal-edit', title:'Edit the demo goal', instruction:'Open Edit on the temporary goal to practise changing its name or target.' },
  { id:'goal-edit-fields', route:'/goal-edit', target:'goal-edit-name', type:'interactive', action:'change-demo-goal', title:'Change the demo goal', instruction:'Update the goal name or target. The edit remains isolated from production goals.' },
  { id:'goal-edit-submit', route:'/goal-edit', target:'goal-edit-submit', type:'interactive', action:'edit-demo-goal', expectedRoute:'/goals', title:'Save the demo goal edit', instruction:'Tap Save Changes to keep the edited goal in tutorial memory.' },
  { id:'goal-add-open', route:'/goals', target:'goal-add', type:'interactive', action:'open-demo-goal-add', expectedRoute:'/goal-add', title:'Open savings allocation', instruction:'Tap Add Savings on the temporary goal.' },
  { id:'goal-add-amount', route:'/goal-add', target:'goal-add-amount', type:'interactive', action:'enter-demo-goal-add-amount', title:'Choose an allocation amount', instruction:'Enter a positive amount no greater than the remaining demo goal target.' },
  { id:'goal-add-submit', route:'/goal-add', target:'goal-add-submit', type:'interactive', action:'allocate-demo-savings', expectedRoute:'/goals', title:'Record demo savings', instruction:'Tap Record Contribution to add this amount to the temporary goal.' },
  { id:'goal-withdraw-open', route:'/goals', target:'goal-withdraw', type:'interactive', action:'open-demo-goal-withdraw', expectedRoute:'/goal-withdraw', title:'Open savings withdrawal', instruction:'Tap Withdraw Savings on the temporary goal.' },
  { id:'goal-withdraw-amount', route:'/goal-withdraw', target:'goal-withdraw-amount', type:'interactive', action:'enter-demo-goal-withdraw-amount', title:'Choose a withdrawal amount', instruction:'Enter a positive amount no greater than the demo goal balance.' },
  { id:'goal-withdraw-submit', route:'/goal-withdraw', target:'goal-withdraw-submit', type:'interactive', action:'withdraw-demo-savings', expectedRoute:'/goals', title:'Record demo withdrawal', instruction:'Tap Record Withdrawal to return this amount to the demo balance.' },
  { id:'goal-delete', route:'/goals', target:'goal-delete', type:'interactive', action:'delete-demo-goal', expectedRoute:'/goals', title:'Delete demo goal', instruction:'Open Delete on the temporary goal and confirm its safe demo removal.' },
  { id:'profile-open', route:'/', target:'profile-tab', type:'interactive', action:'open-profile', expectedRoute:'/profile', title:'Open Profile and Settings', instruction:'Tap Settings to open PocketPal settings.' },
  { id:'budget-settings-open', route:'/profile', target:'settings-budget-spending-mode', type:'interactive', action:'open-budget-settings', expectedRoute:'/settings/budget-spending-mode', title:'Open Budget, Spending & Mode', instruction:'Open the settings category for allowance, category limits and budgeting mode.' },
  { id:'profile-mode', route:'/settings/budget-spending-mode', target:'profile-budget-mode', type:'informational', title:'Preview budgeting mode', instruction:'Explore Monthly Cycle and No Fixed Cycle. The tutorial changes only its in-memory preview.' },
  { id:'profile-category-budgets', route:'/settings/budget-spending-mode', target:'profile-category-budgets', type:'interactive', action:'preview-category-budget', title:'Set a demo category budget', instruction:'Enter a category limit and tap its action. This changes only tutorial demo state.' },
  { id:'profile-pacing', route:'/settings/budget-spending-mode', target:'profile-pacing', type:'informational', title:'Choose daily pacing', instruction:'Switch between Adaptive and Fixed pacing and apply the preview.' },
  { id:'alerts-settings-open', route:'/profile', target:'settings-alerts', type:'interactive', action:'open-alerts-settings', expectedRoute:'/settings/alerts', title:'Open Alerts & Reminders', instruction:'Open the alert and daily check-in settings category.' },
  { id:'profile-reminders', route:'/settings/alerts', target:'profile-reminders', type:'informational', title:'Preview reminders', instruction:'Toggle a reminder preference. The tutorial never requests Android permission or schedules a real notification.' },
  { id:'appearance-settings-open', route:'/profile', target:'settings-appearance', type:'informational', title:'Open Appearance & Feel', instruction:'Open the appearance, motion, sound and haptic settings.' },
  { id:'profile-theme', route:'/settings/appearance', target:'profile-theme', type:'informational', title:'Preview a theme', instruction:'Choose Device, Light or Dark. Your real theme is restored when the tutorial exits.' },
  { id:'profile-visual-style', route:'/settings/appearance', target:'profile-appearance-feel', type:'informational', title:'Preview Original or Glass', instruction:'Switch between the Original and Glass visual styles to see the current interface atmosphere.' },
  { id:'profile-appearance-feel', route:'/settings/appearance', target:'profile-appearance-feel', type:'informational', title:'Preview sound and haptics', instruction:'Change a sound, volume, motion or haptic preference. These changes remain tutorial-only.' },
  { id:'data-settings-open', route:'/profile', target:'settings-data', type:'informational', title:'Open Data & Offline Backups', instruction:'Open the backup and restore settings category.' },
  { id:'profile-backup', route:'/settings/data', target:'profile-backup', type:'informational', title:'Backup and restore', instruction:'Exports are available normally. Restore and Reset All Data are blocked during the tutorial to protect production records.' },
  { id:'about-settings-open', route:'/profile', target:'profile-about', type:'informational', title:'Open About PocketPal', instruction:'Open the About category to review PocketPal’s offline architecture and project details.' },
  { id:'profile-about', route:'/settings/about', target:null, type:'informational', title:'About PocketPal', instruction:'PocketPal is designed for local, offline student budgeting with no bank credentials or cloud telemetry.' },
  { id:'completion', route:'/tutorial', target:null, type:'informational', title:'Tutorial complete', instruction:'Finish to discard every demo record and restore your original PocketPal settings, data and preferences.' },
];

export const QUICK_TUTORIAL_STEPS = [
  { id:'balance', route:'/', target:'dashboard-balance', type:'informational', title:'Your balance', instruction:'This is the money you can currently use. It already accounts for spending and savings reserved for goals.' },
  { id:'track-money', route:'/', target:'dashboard-add', type:'informational', title:'Track money', instruction:'Use the + button to record an expense or income. Enter only what you have actually spent or received.' },
  { id:'category', route:'/add', target:'add-expense-toggle', type:'informational', title:'Choose a category', instruction:'Categories make everyday spending easier to understand. Choose the expense type that fits before saving.' },
  { id:'activity', route:'/activity', target:'activity-filter', type:'informational', title:'Review activity', instruction:'Activity is your transaction history. Income, expenses, allocations, and withdrawals remain visually distinct.' },
  { id:'savings-goals', route:'/goals', target:'goals-create', type:'informational', title:'Save towards a goal', instruction:'Goals reserve money for something you are planning. Available balance only changes after a successful allocation or withdrawal.' },
  { id:'insights', route:'/insights', target:'insights-tabs', type:'informational', title:'Understand insights', instruction:'Insights turn your real records into useful patterns. Check the time range before drawing conclusions.' },
];

let activeSequence = 'full';

export function getTutorialSteps(sequence = activeSequence) {
  return sequence === 'quick' ? QUICK_TUTORIAL_STEPS : TUTORIAL_STEPS;
}

export function getTutorialSequence() {
  return activeSequence;
}

export function setTutorialSequence(sequence) {
  activeSequence = sequence === 'quick' ? 'quick' : 'full';
}

export function clampStepIndex(index) {
  const parsed = Number(index);
  if (!Number.isFinite(parsed)) return 0;
  return Math.min(getTutorialSteps().length - 1, Math.max(0, Math.trunc(parsed)));
}

export function getTutorialStep(index) {
  return getTutorialSteps()[clampStepIndex(index)];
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
  if (step.type === 'informational') return !step.expectedRoute || step.expectedRoute === route;
  if (!step.action || !actionCompleted) return false;
  return !step.expectedRoute || step.expectedRoute === route;
}
