import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { listenMyRooms } from '@/services/rooms';
import { Group } from '@/types';

export function useMyRooms(uid: string | undefined) {
  const [rooms, setRooms] = useState<Group[]>([]);
  const [loading, setLoading] = useState(true);
  // Bumped on focus: a user removed from a room never receives that realtime
  // event (they can no longer read the row), so re-subscribe to refetch.
  const [epoch, setEpoch] = useState(0);

  useFocusEffect(
    useCallback(() => {
      setEpoch((n) => n + 1);
    }, []),
  );

  useEffect(() => {
    if (!uid) {
      setRooms([]);
      setLoading(false);
      return;
    }
    return listenMyRooms(uid, setRooms, setLoading);
  }, [uid, epoch]);

  return { rooms, loading };
}
