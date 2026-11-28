/**
 * Local notifications only (no push server): a daily study reminder and a
 * "new sets available" note after sync. Works in Expo Go and in builds.
 */
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { Platform } from 'react-native';

const CHANNEL_ID = 'study';
const REMINDER_ID = 'daily-reminder';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

async function ensureChannel() {
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
      name: 'Study reminders',
      importance: AndroidImportance.DEFAULT,
    });
  }
}

export const notificationService = {
  async requestPermission(): Promise<boolean> {
    await ensureChannel();
    const current = await Notifications.getPermissionsAsync();
    if (current.granted) return true;
    const asked = await Notifications.requestPermissionsAsync();
    return asked.granted;
  },

  async scheduleDailyReminder(hour: number, minute: number) {
    await notificationService.cancelDailyReminder();
    await Notifications.scheduleNotificationAsync({
      identifier: REMINDER_ID,
      content: {
        title: 'Time for today’s practice',
        body: 'A short session keeps your revision on track.',
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DAILY,
        hour,
        minute,
        channelId: CHANNEL_ID,
      },
    });
  },

  async cancelDailyReminder() {
    await Notifications.cancelScheduledNotificationAsync(REMINDER_ID).catch(() => undefined);
  },

  async notifyNewSets(count: number) {
    if (count <= 0) return;
    const { granted } = await Notifications.getPermissionsAsync();
    if (!granted) return;
    await ensureChannel();
    await Notifications.scheduleNotificationAsync({
      content: {
        title: count === 1 ? 'New practice set available' : `${count} new practice sets available`,
        body: 'Open LawPrep to take it.',
      },
      trigger: null,
    });
  },
};
