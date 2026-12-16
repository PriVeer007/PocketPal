import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { router } from 'expo-router';
import { formatMoney } from '@/finance.mjs';
import { reconcileDailyCheckInSchedule } from './daily-check-in.mjs';

export const BUDGET_CHANNEL_ID = 'pocketpal-budget-alerts';
export const CHECK_IN_CHANNEL_ID = 'pocketpal-daily-check-in';
export const DAILY_NOTIFICATION_IDENTIFIER = 'pocketpal-daily-check-in';

export async function configureNotificationChannels() {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync(BUDGET_CHANNEL_ID, {
    name: 'PocketPal budget alerts',
    description: 'Alerts when your available budget reaches a warning threshold.',
    importance: AndroidImportance.HIGH,
  });
  await Notifications.setNotificationChannelAsync(CHECK_IN_CHANNEL_ID, {
    name: 'PocketPal daily check-in',
    description: 'A reminder to record today spending or mark a zero-spend day.',
    importance: AndroidImportance.DEFAULT,
  });
}

export async function getNotificationPermissionStatus() {
  if (Platform.OS !== 'android') return 'unsupported';
  const status = await Notifications.getPermissionsAsync();
  return status.status;
}

export async function requestNotificationPermission() {
  if (Platform.OS !== 'android') return 'unsupported';
  const status = await Notifications.requestPermissionsAsync();
  return status.status;
}

export async function getExactAlarmPermissionStatus() {
  if (Platform.OS !== 'android') return 'unsupported';
  const status = await Notifications.getExactAlarmPermissionsAsync();
  return status.status;
}

export async function requestExactAlarmPermission() {
  if (Platform.OS !== 'android') return 'unsupported';
  const status = await Notifications.requestExactAlarmPermissionsAsync();
  return status.status;
}

export async function scheduleBudgetThresholdNotification(
  eventId: string,
  threshold: 'low' | 'critical' | 'exhausted',
  balanceMinor: number,
  currency: string
) {
  if (Platform.OS !== 'android') return;
  await configureNotificationChannels();
  const amount = formatMoney(Math.max(0, balanceMinor), currency);
  const content =
    threshold === 'low'
      ? { title: 'Your budget is running low', body: `You have ${amount} remaining.` }
      : threshold === 'critical'
      ? { title: 'Budget alert: critical', body: `Only ${amount} remains available.` }
      : { title: 'Your available budget is exhausted', body: 'Review your recent spending before making another purchase.' };
  await Notifications.scheduleNotificationAsync({
    identifier: eventId,
    content: {
      ...content,
      data: { url: '/', kind: 'budget-alert', eventId },
      sound: 'default',
    },
    trigger: null,
  });
}

export async function reconcileDailyCheckInNotification(
  enabled: boolean,
  hour: number,
  minute: number,
  alreadyCompleteToday = false
) {
  if (Platform.OS !== 'android') return;
  await configureNotificationChannels();
  await reconcileDailyCheckInSchedule({
    enabled,
    hour,
    minute,
    alreadyCompleteToday,
    identifier: DAILY_NOTIFICATION_IDENTIFIER,
    channelId: CHECK_IN_CHANNEL_ID,
    triggerType: Notifications.SchedulableTriggerInputTypes.DAILY,
    notifications: {
      getAllScheduledNotificationsAsync: () => Notifications.getAllScheduledNotificationsAsync(),
      getPermissionsAsync: () => Notifications.getPermissionsAsync(),
      cancelScheduledNotificationAsync: (identifier: string) =>
        Notifications.cancelScheduledNotificationAsync(identifier),
      scheduleNotificationAsync: (request: Notifications.NotificationRequestInput) =>
        Notifications.scheduleNotificationAsync(request),
    },
  });
}

export function handleNotificationNavigation(data: unknown) {
  if (!data || typeof data !== 'object') return;
  const url = (data as { url?: unknown }).url;
  if (typeof url === 'string' && (url === '/' || url === '/add')) {
    router.push(url);
  }
}
