import { useLocalSearchParams } from 'expo-router';
import { useCallback } from 'react';
import { FollowList } from '@/components/FollowList';
import { fetchFollowing } from '@/services/follow';

export default function FollowingScreen() {
  const { uid } = useLocalSearchParams<{ uid: string }>();
  const fetcher = useCallback(() => (uid ? fetchFollowing(uid) : Promise.resolve([])), [uid]);
  return (
    <FollowList
      title="Following"
      emptyTitle="Not following anyone yet"
      emptyDescription="Collectors this profile follows will show up here."
      fetcher={fetcher}
    />
  );
}
