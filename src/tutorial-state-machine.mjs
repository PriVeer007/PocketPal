export const TUTORIAL_STEPS = [
  { id:'balance', route:'/', target:'dashboard-balance', type:'informational', title:'Your balance', instruction:'This is the money you can currently use. It already accounts for spending and savings reserved for goals.' },
  { id:'track-money', route:'/', target:'dashboard-add', type:'informational', title:'Track money', instruction:'Use the + button to record an expense or income. Enter only what you have actually spent or received.' },
  { id:'category', route:'/add', target:'add-expense-toggle', type:'informational', title:'Choose a category', instruction:'Categories make everyday spending easier to understand. Choose the expense type that fits before saving.' },
  { id:'activity', route:'/activity', target:'activity-filter', type:'informational', title:'Review activity', instruction:'Activity is your transaction history. Income, expenses, allocations, and withdrawals remain visually distinct.' },
  { id:'savings-goals', route:'/goals', target:'goals-create', type:'informational', title:'Save towards a goal', instruction:'Goals reserve money for something you are planning. Available balance only changes after a successful allocation or withdrawal.' },
  { id:'insights', route:'/insights', target:'insights-tabs', type:'informational', title:'Understand insights', instruction:'Insights turn your real records into useful patterns. Check the time range before drawing conclusions.' },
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
  if (step.type === 'informational') return !step.expectedRoute || step.expectedRoute === route;
  if (!step.action || !actionCompleted) return false;
  return !step.expectedRoute || step.expectedRoute === route;
}
