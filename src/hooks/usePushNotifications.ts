import * as Notifications from 'expo-notifications';
import { useRootNavigationState, useRouter } from 'expo-router';
import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';
import { registerPushToken } from '@/services/pushTokens';

/** Payload the `push-notify` edge function attaches to every push. */
type PushData = {
  type?: string;
  actorId?: string;
  groupId?: string;
};

if (Platform.OS !== 'web') {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

/**
 * Registers the device for pushes once a user is signed in and routes taps on
 * a push to the relevant screen. Mount once, inside the auth gate.
 */
export function usePushNotifications(uid: string | undefined): void {
  const router = useRouter();
  // Navigating before the root navigator mounts throws; a cold-start push
  // response is parked here until the navigator reports a state.
  const navReady = Boolean(useRootNavigationState()?.key);
  const pending = useRef<PushData | null>(null);
  // The cold-start response is returned again every time this effect reruns;
  // remember it so the same push never navigates twice.
  const handledResponseId = useRef<string | null>(null);

  useEffect(() => {
    if (!uid) return;
    void registerPushToken(uid);
  }, [uid]);

  useEffect(() => {
    if (Platform.OS === 'web') return;

    const open = (data: PushData | undefined) => {
      if (!data) return;
      if (!navReady) {
        pending.current = data;
        return;
      }
      if (data.groupId) {
        router.push({ pathname: '/rooms/[id]', params: { id: data.groupId } });
      } else if (data.type === 'follow') {
        // A new follower lands on the notifications list, where they can
        // follow back or open the profile.
        router.push('/notifications');
      } else if (data.actorId) {
        router.push({ pathname: '/users/[uid]', params: { uid: data.actorId } });
      } else {
        router.push('/notifications');
      }
    };

    if (pending.current) {
      const data = pending.current;
      pending.current = null;
      open(data);
    }

    // Push that launched the app from a cold start.
    Notifications.getLastNotificationResponseAsync()
      .then((response) => {
        if (!response) return;
        const id = response.notification.request.identifier;
        if (handledResponseId.current === id) return;
        handledResponseId.current = id;
        open(response.notification.request.content.data as PushData);
      })
      .catch(() => {});

    const sub = Notifications.addNotificationResponseReceivedListener((response) => {
      handledResponseId.current = response.notification.request.identifier;
      open(response.notification.request.content.data as PushData);
    });
    return () => sub.remove();
  }, [router, navReady]);
}
