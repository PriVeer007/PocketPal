import { getTutorialSteps, TUTORIAL_STEPS } from './tutorial-state-machine.mjs';
export const TUTORIAL_STEP_COUNT = TUTORIAL_STEPS.length;

export function shouldAutoLaunchTutorial(preferences, route) {
  if (!preferences?.onboarded) return false;
  return preferences.tutorialStatus === 'in_progress' && route !== 'onboarding';
}

export function clampTutorialStep(step, sequence = 'full') {
  const parsed = Number(step);
  if (!Number.isFinite(parsed)) return 1;
  return Math.min(getTutorialSteps(sequence).length, Math.max(1, Math.trunc(parsed)));
}
