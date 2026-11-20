import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';

const TABLE = 'push_tokens';

// Remembered so sign-out can delete the exact row this device registered.
let currentToken: string | null = null;

function projectId(): string | undefined {
  return (
    Constants.expoConfig?.extra?.eas?.projectId ??
    (Constants.easConfig as { projectId?: string } | undefined)?.projectId
  );
}

/**
 * Asks for permission, fetches this device's Expo push token and upserts it
 * for `uid`. Silently no-ops on simulators, web, denied permission, or when
 * the app has no EAS project id (needed by the Expo push service).
 */
export async function registerPushToken(uid: string): Promise<void> {
  if (!isSupabaseConfigured || Platform.OS === 'web' || !Device.isDevice) return;

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', {
      name: 'Default',
      // Exported by expo-notifications; eslint-plugin-import can't follow its
      // SDK 58 re-export, so the namespace check is a false positive.
      // eslint-disable-next-line import/namespace
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  }

  const existing = await Notifications.getPermissionsAsync();
  let status = existing.status;
  if (status !== 'granted') {
    status = (await Notifications.requestPermissionsAsync()).status;
  }
  if (status !== 'granted') return;

  const id = projectId();
  if (!id) {
    if (__DEV__) console.warn('[push] No EAS projectId in app config — run `eas init`.');
    return;
  }

  let token: string;
  try {
    token = (await Notifications.getExpoPushTokenAsync({ projectId: id })).data;
  } catch (e) {
    if (__DEV__) console.warn('[push] Could not get Expo push token', e);
    return;
  }

  currentToken = token;
  const { error } = await supabase.from(TABLE).upsert(
    { token, user_id: uid, platform: Platform.OS, updated_at: new Date().toISOString() },
    { onConflict: 'token' },
  );
  if (error && __DEV__) console.warn('[push] Could not save push token', error.message);
}

/** Removes this device's token so a signed-out user stops receiving pushes. */
export async function unregisterPushToken(): Promise<void> {
  const token = currentToken;
  currentToken = null;
  if (!token || !isSupabaseConfigured) return;
  await supabase.from(TABLE).delete().eq('token', token);
}
