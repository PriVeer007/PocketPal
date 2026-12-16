import test from 'node:test';
import assert from 'node:assert/strict';
import { reconcileDailyCheckInSchedule } from './daily-check-in.mjs';

function createNotificationMock() {
  const scheduled = [{
    identifier: 'budget-alert-1',
    content: { data: { kind: 'budget-alert' } },
    trigger: null,
  }];
  const cancelled = [];
  return {
    scheduled,
    cancelled,
    permissions: { status: 'granted' },
    async getAllScheduledNotificationsAsync() {
      return [...scheduled];
    },
    async getPermissionsAsync() {
      return this.permissions;
    },
    async cancelScheduledNotificationAsync(identifier) {
      cancelled.push(identifier);
      const index = scheduled.findIndex((request) => request.identifier === identifier);
      if (index >= 0) scheduled.splice(index, 1);
    },
    async scheduleNotificationAsync(request) {
      const index = scheduled.findIndex((item) => item.identifier === request.identifier);
      const scheduledRequest = {
        identifier: request.identifier,
        content: request.content,
        trigger: request.trigger,
      };
      if (index >= 0) scheduled[index] = scheduledRequest;
      else scheduled.push(scheduledRequest);
      return request.identifier;
    },
  };
}

const config = (notifications, overrides = {}) => ({
  enabled: true,
  hour: 20,
  minute: 15,
  alreadyCompleteToday: false,
  identifier: 'pocketpal-daily-check-in',
  channelId: 'pocketpal-daily-check-in',
  triggerType: 'daily',
  notifications,
  ...overrides,
});

test('daily check-in remains one recurring schedule across completed days and app restarts', async () => {
  const notifications = createNotificationMock();
  await reconcileDailyCheckInSchedule(config(notifications));
  assert.equal(notifications.scheduled.length, 2);

  const firstSchedule = notifications.scheduled.find(
    (request) => request.identifier === 'pocketpal-daily-check-in'
  );
  assert.deepEqual(firstSchedule.trigger, {
    type: 'daily',
    hour: 20,
    minute: 15,
    channelId: 'pocketpal-daily-check-in',
    delivery: 'alarmClock',
  });

  for (let day = 1; day <= 4; day += 1) {
    await reconcileDailyCheckInSchedule(config(notifications, {
      alreadyCompleteToday: day % 2 === 0,
    }));
    assert.equal(
      notifications.scheduled.filter((request) => request.identifier === 'pocketpal-daily-check-in').length,
      1
    );
  }
  assert.equal(notifications.cancelled.length, 0);
  assert.ok(notifications.scheduled.some((request) => request.identifier === 'budget-alert-1'));
});

test('changing reminder time replaces the schedule, disabling cancels it, and re-enabling schedules one', async () => {
  const notifications = createNotificationMock();
  await reconcileDailyCheckInSchedule(config(notifications));
  await reconcileDailyCheckInSchedule(config(notifications, {
    hour: 7,
    minute: 30,
    alreadyCompleteToday: true,
  }));
  let reminders = notifications.scheduled.filter(
    (request) => request.content.data.kind === 'daily-check-in'
  );
  assert.equal(reminders.length, 1);
  assert.equal(reminders[0].trigger.hour, 7);
  assert.equal(reminders[0].trigger.minute, 30);

  await reconcileDailyCheckInSchedule(config(notifications, { enabled: false }));
  assert.equal(notifications.scheduled.some((request) => request.content.data.kind === 'daily-check-in'), false);

  await reconcileDailyCheckInSchedule(config(notifications));
  reminders = notifications.scheduled.filter(
    (request) => request.content.data.kind === 'daily-check-in'
  );
  assert.equal(reminders.length, 1);
  assert.ok(notifications.scheduled.some((request) => request.identifier === 'budget-alert-1'));
});

test('a completed day does not cancel an existing daily repeat, but prevents a new schedule for that day', async () => {
  const notifications = createNotificationMock();
  await reconcileDailyCheckInSchedule(config(notifications));
  await reconcileDailyCheckInSchedule(config(notifications, { alreadyCompleteToday: true }));
  assert.equal(notifications.scheduled.filter(
    (request) => request.content.data.kind === 'daily-check-in'
  ).length, 1);

  await notifications.cancelScheduledNotificationAsync('pocketpal-daily-check-in');
  await reconcileDailyCheckInSchedule(config(notifications, { alreadyCompleteToday: true }));
  assert.equal(notifications.scheduled.some(
    (request) => request.content.data.kind === 'daily-check-in'
  ), false);
});

test('permission denial removes only the daily check-in schedule', async () => {
  const notifications = createNotificationMock();
  await reconcileDailyCheckInSchedule(config(notifications));
  notifications.permissions = { status: 'denied' };
  await reconcileDailyCheckInSchedule(config(notifications));
  assert.equal(notifications.scheduled.some(
    (request) => request.content.data.kind === 'daily-check-in'
  ), false);
  assert.ok(notifications.scheduled.some((request) => request.identifier === 'budget-alert-1'));
});
