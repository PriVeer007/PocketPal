export function requestBudgetModeConfirmation({
  platform,
  title,
  message,
  confirmLabel,
  onConfirm,
  confirmInBrowser,
  showNativeAlert,
}) {
  if (platform === 'web') {
    if (confirmInBrowser(`${title}\n\n${message}`)) onConfirm();
    return;
  }

  showNativeAlert(title, message, [
    { text: 'Cancel', style: 'cancel' },
    { text: confirmLabel, onPress: onConfirm },
  ]);
}
