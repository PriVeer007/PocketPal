export async function reconcileDailyCheckInSchedule({
  enabled,
  hour,
  minute,
  alreadyCompleteToday,
  identifier,
  channelId,
  triggerType,
  notifications,
}) {
  const scheduled = await notifications.getAllScheduledNotificationsAsync();
  const owned = scheduled.filter(
    (request) =>
      request.identifier === identifier ||
      request.content?.data?.kind === 'daily-check-in'
  );
  const matching = owned.find((request) => {
    const trigger = request.trigger;
    return (
      trigger?.type === triggerType &&
      trigger.hour === hour &&
      trigger.minute === minute &&
      trigger.channelId === channelId
    );
  });
  const duplicates = owned.filter((request) => request !== matching);

  if (!enabled) {
    for (const request of owned) {
      await notifications.cancelScheduledNotificationAsync(request.identifier);
    }
    return;
  }

  const permission = await notifications.getPermissionsAsync();
  if (permission.status !== 'granted') {
    for (const request of owned) {
      await notifications.cancelScheduledNotificationAsync(request.identifier);
    }
    return;
  }

  if (matching) {
    for (const request of duplicates) {
      await notifications.cancelScheduledNotificationAsync(request.identifier);
    }
    return;
  }

  for (const request of owned) {
    await notifications.cancelScheduledNotificationAsync(request.identifier);
  }
  if (alreadyCompleteToday && owned.length === 0) return;

  await notifications.scheduleNotificationAsync({
    identifier,
    content: {
      title: 'Time for your PocketPal check-in!',
      body: 'Record today spending or mark a Zero-Spend Day to keep your financial habits on track.',
      data: { url: '/add', kind: 'daily-check-in' },
      sound: 'default',
    },
    trigger: {
      type: triggerType,
      hour,
      minute,
      channelId,
      delivery: 'alarmClock',
    },
  });
}
