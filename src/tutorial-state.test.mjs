import test from 'node:test';
import assert from 'node:assert/strict';
import { clampTutorialStep, shouldAutoLaunchTutorial, TUTORIAL_STEP_COUNT } from './tutorial-state.mjs';

test('only resumes unfinished tutorials; first-time setup never automatically launches one', () => {
  assert.equal(shouldAutoLaunchTutorial({ onboarded: true, tutorialStatus: 'not_started' }, 'index'), false);
  assert.equal(shouldAutoLaunchTutorial({ onboarded: true, tutorialStatus: 'in_progress' }, 'index'), true);
  assert.equal(shouldAutoLaunchTutorial({ onboarded: true, tutorialStatus: 'in_progress' }, 'add'), true);
  assert.equal(shouldAutoLaunchTutorial({ onboarded: false, tutorialStatus: 'not_started' }, 'index'), false);
  assert.equal(shouldAutoLaunchTutorial({ onboarded: true, tutorialStatus: 'completed' }, 'index'), false);
  assert.equal(shouldAutoLaunchTutorial({ onboarded: true, tutorialStatus: 'skipped' }, 'index'), false);
  assert.equal(shouldAutoLaunchTutorial({ onboarded: true, tutorialStatus: 'not_started' }, 'profile'), false);
});

test('clamps persisted tutorial progress to the configured step count', () => {
  assert.ok(TUTORIAL_STEP_COUNT >= 50 && TUTORIAL_STEP_COUNT <= 65);
  assert.equal(clampTutorialStep(1), 1);
  assert.equal(clampTutorialStep(4.9), 4);
  assert.equal(clampTutorialStep(0), 1);
  assert.equal(clampTutorialStep(100), TUTORIAL_STEP_COUNT);
  assert.equal(clampTutorialStep(Number.NaN), 1);
  assert.equal(clampTutorialStep(100, 'quick'), 6);
});
