import test from 'node:test';
import assert from 'node:assert/strict';
import { requestBudgetModeConfirmation } from './budget-mode-confirmation.mjs';

test('native budget-mode confirmation keeps cancel inert and runs the confirm callback', () => {
  let buttons;
  let confirmed = 0;
  requestBudgetModeConfirmation({
    platform: 'android',
    title: 'Schedule Monthly Cycle?',
    message: 'No Fixed Cycle remains active until the reset date.',
    confirmLabel: 'Schedule',
    onConfirm: () => { confirmed += 1; },
    confirmInBrowser: () => {
      throw new Error('Browser confirmation must not run on Android.');
    },
    showNativeAlert: (title, message, actions) => {
      assert.equal(title, 'Schedule Monthly Cycle?');
      assert.equal(message, 'No Fixed Cycle remains active until the reset date.');
      buttons = actions;
    },
  });

  assert.equal(confirmed, 0);
  assert.equal(buttons[0].text, 'Cancel');
  assert.equal(buttons[0].style, 'cancel');
  buttons[0].onPress?.();
  assert.equal(confirmed, 0);
  assert.equal(buttons[1].text, 'Schedule');
  buttons[1].onPress?.();
  assert.equal(confirmed, 1);
});

test('web confirmation invokes the same callback only after acceptance', () => {
  let confirmed = 0;
  const options = {
    platform: 'web',
    title: 'Schedule Monthly Cycle?',
    message: 'No Fixed Cycle remains active until the reset date.',
    confirmLabel: 'Schedule',
    onConfirm: () => { confirmed += 1; },
    showNativeAlert: () => {
      throw new Error('Native alert must not run on web.');
    },
  };
  let prompt;

  requestBudgetModeConfirmation({
    ...options,
    confirmInBrowser: (message) => {
      prompt = message;
      return false;
    },
  });
  assert.equal(prompt, 'Schedule Monthly Cycle?\n\nNo Fixed Cycle remains active until the reset date.');
  assert.equal(confirmed, 0);

  requestBudgetModeConfirmation({
    ...options,
    confirmInBrowser: () => true,
  });
  assert.equal(confirmed, 1);
});
