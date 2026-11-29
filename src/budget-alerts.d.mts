export type BudgetModeKey = 'monthly_cycle' | 'no_cycle';

export type BudgetStateSnapshot = {
  mode: BudgetModeKey;
  episodeId: string;
  availableMinor: number;
  denominatorMinor: number;
};

export function detectBudgetAlertTransition(
  before: BudgetStateSnapshot,
  after: BudgetStateSnapshot
): { threshold: 'low' | 'critical' | 'exhausted' | null; exhausted: boolean; recovered: boolean } | null;
