import { TUTORIAL_STEPS } from './tutorial-state-machine.mjs';
export const TUTORIAL_STEP_COUNT = TUTORIAL_STEPS.length;

const resumableStatuses = new Set(['not_started', 'in_progress']);

export function shouldAutoLaunchTutorial(preferences, route) {
  if (!preferences?.onboarded) return false;
  if (preferences.tutorialStatus === 'in_progress') {
    return route !== 'onboarding';
  }
  if (preferences.tutorialStatus === 'not_started') {
    return route === 'index';
  }
  return false;
}

export function clampTutorialStep(step) {
  const parsed = Number(step);
  if (!Number.isFinite(parsed)) return 1;
  return Math.min(TUTORIAL_STEP_COUNT, Math.max(1, Math.trunc(parsed)));
}
