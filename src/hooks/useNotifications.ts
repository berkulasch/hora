import { useEffect, useState } from 'react';
import { listenNotifications, listenUnreadCount } from '@/services/notifications';
import { AppNotification } from '@/types';

export function useNotifications(uid: string | undefined) {
  const [items, setItems] = useState<AppNotification[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!uid) {
      setItems([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    return listenNotifications(uid, (list) => {
      setItems(list);
      setLoading(false);
    });
  }, [uid]);

  return { items, loading };
}

export function useUnreadNotificationCount(uid: string | undefined) {
  const [count, setCount] = useState(0);

  useEffect(() => {
    if (!uid) {
      setCount(0);
      return;
    }
    return listenUnreadCount(uid, setCount);
  }, [uid]);

  return count;
}
