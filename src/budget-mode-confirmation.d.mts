export function requestBudgetModeConfirmation(options: {
  platform: string;
  title: string;
  message: string;
  confirmLabel: string;
  onConfirm: () => void;
  confirmInBrowser: (message: string) => boolean;
  showNativeAlert: (
    title: string,
    message: string,
    buttons: Array<{
      text: string;
      style?: 'cancel';
      onPress?: () => void;
    }>
  ) => void;
}): void;
