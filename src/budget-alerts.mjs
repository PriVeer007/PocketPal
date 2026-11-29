import { budgetThresholdCrossing } from './finance.mjs';

export function detectBudgetAlertTransition(before, after) {
  if (!before || !after) return null;
  if (before.mode !== after.mode || before.episodeId !== after.episodeId) return null;
  if (before.availableMinor <= 0 && after.availableMinor > 0) {
    return { threshold: null, exhausted: false, recovered: true };
  }
  const threshold = budgetThresholdCrossing(
    before.availableMinor,
    after.availableMinor,
    after.denominatorMinor
  );
  if (!threshold) return null;
  return {
    threshold,
    exhausted: after.availableMinor <= 0,
    recovered: before.availableMinor <= 0 && after.availableMinor > 0,
  };
}
