import { useEffect } from 'react';
import { useKeyedResult } from '@/hooks/useKeyedResult';
import { listenNotifications, listenUnreadCount } from '@/services/notifications';
import { AppNotification } from '@/types';

const NO_ITEMS: AppNotification[] = [];

export function useNotifications(uid: string | undefined) {
  const { data: items, loading, set } = useKeyedResult(uid ?? null, NO_ITEMS);

  useEffect(() => {
    if (!uid) return;
    return listenNotifications(uid, (list) => set(uid, list));
  }, [uid, set]);

  return { items, loading };
}

export function useUnreadNotificationCount(uid: string | undefined) {
  const { data: count, set } = useKeyedResult(uid ?? null, 0);

  useEffect(() => {
    if (!uid) return;
    return listenUnreadCount(uid, (n) => set(uid, n));
  }, [uid, set]);

  return count;
}
