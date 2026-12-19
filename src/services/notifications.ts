import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { AndroidImportance, IosAuthorizationStatus } from 'expo-notifications';
import { Platform } from 'react-native';

import { Brand } from '@/constants/theme';
import { libraryStore } from '@/store/library';
import { settingsStore } from '@/store/settings';

export const CHANNELS = {
  transcriptions: 'transcriptions',
  practice: 'practice',
} as const;

const REMINDER_ID = 'earworm-daily-practice';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

let channelsReady: Promise<void> | null = null;

/** Android requires channels before any notification (and before asking for permission on 13+). */
export function ensureChannels(): Promise<void> {
  if (Platform.OS !== 'android') return Promise.resolve();
  if (!channelsReady) {
    channelsReady = Promise.all([
      Notifications.setNotificationChannelAsync(CHANNELS.transcriptions, {
        name: 'Transcriptions',
        description: 'When a song has finished transcribing',
        importance: AndroidImportance.HIGH,
        lightColor: Brand.violet,
        vibrationPattern: [0, 120, 80, 120],
      }),
      Notifications.setNotificationChannelAsync(CHANNELS.practice, {
        name: 'Practice reminders',
        description: 'Your daily practice nudge',
        importance: AndroidImportance.DEFAULT,
        lightColor: Brand.pink,
      }),
    ]).then(() => undefined);
  }
  return channelsReady;
}

export async function getPermissionStatus(): Promise<'granted' | 'denied' | 'undetermined'> {
  const s = await Notifications.getPermissionsAsync();
  if (s.granted || s.ios?.status === IosAuthorizationStatus.PROVISIONAL) return 'granted';
  return s.canAskAgain ? 'undetermined' : 'denied';
}

export async function requestPermission(): Promise<boolean> {
  await ensureChannels();
  const existing = await Notifications.getPermissionsAsync();
  if (existing.granted) return true;
  const res = await Notifications.requestPermissionsAsync({
    ios: { allowAlert: true, allowBadge: false, allowSound: true },
  });
  return res.granted || res.ios?.status === IosAuthorizationStatus.PROVISIONAL;
}

/** Local push when a transcription finishes (deep-links into the player). */
export async function notifyTranscriptionReady(songId: string, title: string, keyName?: string) {
  if (!settingsStore.get().notifyOnComplete) return;
  if ((await getPermissionStatus()) !== 'granted') return;
  await ensureChannels();
  await Notifications.scheduleNotificationAsync({
    content: {
      title: 'Your transcription is ready 🎹',
      body: `“${title}”${keyName ? ` · ${keyName}` : ''} – tap to see the notes and the theory behind them.`,
      data: { url: `/song/${songId}` },
      color: Brand.violet,
    },
    trigger: Platform.OS === 'android' ? { channelId: CHANNELS.transcriptions } : null,
  });
}

export async function notifyTranscriptionFailed(title: string) {
  if ((await getPermissionStatus()) !== 'granted') return;
  await ensureChannels();
  await Notifications.scheduleNotificationAsync({
    content: { title: 'Transcription didn’t finish', body: `We couldn’t finish “${title}”. Open Earworm to retry.`, data: { url: '/' } },
    trigger: Platform.OS === 'android' ? { channelId: CHANNELS.transcriptions } : null,
  });
}

function reminderBody(): { title: string; body: string; url: string } {
  const songs = libraryStore.get().songs.filter((s) => s.status === 'ready');
  const recent = [...songs].sort((a, b) => (b.lastPlayedAt ?? b.createdAt) - (a.lastPlayedAt ?? a.createdAt))[0];
  if (recent) {
    return {
      title: 'Ten minutes at the keys?',
      body: `Pick up “${recent.title}” where you left off – loop one tricky bar at 70% speed.`,
      url: `/song/${recent.id}`,
    };
  }
  return { title: 'Ten minutes at the keys?', body: 'Upload a song you love and learn how it’s played.', url: '/' };
}

/** (Re)schedule or cancel the daily practice reminder according to settings. */
export async function syncPracticeReminder(): Promise<void> {
  await Notifications.cancelScheduledNotificationAsync(REMINDER_ID).catch(() => undefined);
  const { practiceReminder, reminderHour, reminderMinute } = settingsStore.get();
  if (!practiceReminder) return;
  if ((await getPermissionStatus()) !== 'granted') return;
  await ensureChannels();
  const { title, body, url } = reminderBody();
  await Notifications.scheduleNotificationAsync({
    identifier: REMINDER_ID,
    content: { title, body, data: { url } },
    trigger:
      Platform.OS === 'android'
        ? { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour: reminderHour, minute: reminderMinute, channelId: CHANNELS.practice }
        : { type: Notifications.SchedulableTriggerInputTypes.CALENDAR, hour: reminderHour, minute: reminderMinute, repeats: true },
  });
}

export interface PushRegistration {
  token: string | null;
  error?: string;
}

/**
 * Register for remote push via Expo's push service. Requires a physical
 * device and an EAS project id (and FCM credentials on Android).
 */
export async function registerForPush(): Promise<PushRegistration> {
  if (!Device.isDevice) return { token: null, error: 'Push notifications need a physical device.' };
  if (!(await requestPermission())) return { token: null, error: 'Notification permission was not granted.' };
  const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
  if (!projectId) return { token: null, error: 'Missing EAS project id.' };
  try {
    const { data } = await Notifications.getExpoPushTokenAsync({ projectId });
    return { token: data };
  } catch (e) {
    return { token: null, error: e instanceof Error ? e.message : String(e) };
  }
}
