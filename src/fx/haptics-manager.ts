import * as Haptics from 'expo-haptics';
import { NativeModules, Platform } from 'react-native';

export type HapticEvent = 'press' | 'selection' | 'success' | 'warning' | 'delete';

export async function triggerHaptic(event: HapticEvent, enabled: boolean) {
  if (!enabled || Platform.OS === 'web') return;
  try {
    if (event === 'success') {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } else if (event === 'warning') {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    } else if (event === 'delete') {
      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    } else if (event === 'selection') {
      await Haptics.selectionAsync();
    } else {
      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }

  } catch {
    // Haptic hardware is optional and must never affect finance actions.
  }
}

export function startHoldHaptic(enabled: boolean) {
  if (!enabled || Platform.OS !== 'android') return;
  try {
    NativeModules.PocketPalHaptics?.startHoldVibration();
  } catch {
    void triggerHaptic('press', enabled);
  }
}

export function stopHoldHaptic() {
  if (Platform.OS !== 'android') return;
  try {
    NativeModules.PocketPalHaptics?.stopHoldVibration();
  } catch {
    // The native vibrator is optional.
  }
}

