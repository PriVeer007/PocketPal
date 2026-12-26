export const TUTORIAL_STEP_COUNT: number;
export function shouldAutoLaunchTutorial(preferences: {
  onboarded?: boolean;
  tutorialStatus?: string;
}, route: string | undefined): boolean;
export function clampTutorialStep(step: number, sequence?: 'quick' | 'full'): number;
