export type TutorialDemoState = {
  expenses: any[];
  incomes: any[];
  goals: any[];
  goalTransactions: any[];
  themePreview: string | null;
};
export function createTutorialDemoState(): TutorialDemoState;
export function addDemoExpense(state: TutorialDemoState, expense: any): any;
export function updateDemoExpense(state: TutorialDemoState, expense: any): any;
export function deleteDemoExpense(state: TutorialDemoState, id: number): void;
export function addDemoIncome(state: TutorialDemoState, income: any): any;
export function updateDemoIncome(state: TutorialDemoState, income: any): any;
export function deleteDemoIncome(state: TutorialDemoState, id: number): void;
export function addDemoGoal(state: TutorialDemoState, name: string, targetMinor: number): any;
export function updateDemoGoal(state: TutorialDemoState, goal: any): void;
export function addDemoGoalTransaction(state: TutorialDemoState, goalId: number, kind: 'deposit' | 'withdrawal', amountMinor: number): void;
export function deleteDemoGoal(state: TutorialDemoState, id: number): void;
