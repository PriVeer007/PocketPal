export const TUTORIAL_STEP_COUNT: number;
export function shouldAutoLaunchTutorial(
  preferences: { onboarded?: boolean; tutorialStatus?: string } | null | undefined,
  route: string | undefined
): boolean;
export function clampTutorialStep(step: number): number;
