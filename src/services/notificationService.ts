/**
 * Notifications:
 * - local: a daily study reminder and a "new sets available" note after sync (Expo Go too);
 * - push: the backend announces newly generated content. Push needs an installed build
 *   (EAS) with an EAS project id; Expo Go on Android cannot receive it.
 */
import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { Platform } from 'react-native';

import { isSyncConfigured } from '@/config/env';

import { api } from './remote/api';

const CHANNEL_ID = 'study';
const REMINDER_ID = 'daily-reminder';

/** Written into app.json by `eas init`; push tokens cannot be issued without it. */
const easProjectId = (): string | undefined =>
  (Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined)?.eas?.projectId ??
  Constants.easConfig?.projectId;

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

  /** Registers this install for "new content" push notifications. */
  async enablePush(): Promise<{ ok: true; token: string } | { ok: false; reason: string }> {
    if (!isSyncConfigured())
      return { ok: false, reason: 'Content updates are not set up (EXPO_PUBLIC_API_URL).' };
    const projectId = easProjectId();
    if (!projectId) {
      return {
        ok: false,
        reason: 'This build has no EAS project id. Run `eas init` and build the app with EAS.',
      };
    }
    if (!(await notificationService.requestPermission())) {
      return { ok: false, reason: 'Notifications are turned off for LawPrep in Android settings.' };
    }
    try {
      const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
      await api.registerDevice({
        token,
        platform: Platform.OS === 'ios' ? 'ios' : 'android',
        appVersion: Constants.expoConfig?.version,
      });
      return { ok: true, token };
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      return {
        ok: false,
        reason: /expo go/i.test(message)
          ? 'Push notifications need the installed app (an EAS build), not Expo Go.'
          : `Could not register for notifications: ${message}`,
      };
    }
  },

  /**
   * Re-registers on app start when push is on, so the server keeps a live token even if
   * Expo rotated it or the server's device list was reset. Never asks for permission: if it
   * was revoked in Android settings, nothing happens. Resolves to the current token, or null.
   */
  async refreshPush(): Promise<string | null> {
    const projectId = easProjectId();
    if (!isSyncConfigured() || !projectId || Platform.OS === 'web') return null;
    try {
      if (!(await Notifications.getPermissionsAsync()).granted) return null;
      const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
      await api.registerDevice({
        token,
        platform: Platform.OS === 'ios' ? 'ios' : 'android',
        appVersion: Constants.expoConfig?.version,
      });
      return token;
    } catch {
      return null;
    }
  },

  async disablePush(token: string | null) {
    if (token) await api.unregisterDevice(token).catch(() => undefined);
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
