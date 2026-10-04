import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { useKeyedResult } from '@/hooks/useKeyedResult';
import { listenMyRooms } from '@/services/rooms';
import { Group } from '@/types';

const NO_ROOMS: Group[] = [];

export function useMyRooms(uid: string | undefined) {
  // Keyed by uid only: focus refreshes update the list quietly instead of
  // flipping back to a loading state on every visit.
  const { data: rooms, loading, set } = useKeyedResult(uid ?? null, NO_ROOMS);
  // Bumped on focus: a user removed from a room never receives that realtime
  // event (they can no longer read the row), so re-subscribe to refetch.
  const [epoch, setEpoch] = useState(0);

  useFocusEffect(
    useCallback(() => {
      setEpoch((n) => n + 1);
    }, []),
  );

  useEffect(() => {
    if (!uid) return;
    return listenMyRooms(uid, (list) => set(uid, list));
  }, [uid, epoch, set]);

  return { rooms, loading };
}
