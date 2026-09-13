import { useLocalSearchParams } from 'expo-router';
import { useCallback } from 'react';
import { FollowList } from '@/components/FollowList';
import { fetchFollowers } from '@/services/follow';

export default function FollowersScreen() {
  const { uid } = useLocalSearchParams<{ uid: string }>();
  const fetcher = useCallback(() => (uid ? fetchFollowers(uid) : Promise.resolve([])), [uid]);
  return (
    <FollowList
      title="Followers"
      emptyTitle="No followers yet"
      emptyDescription="When collectors follow this profile, they will show up here."
      fetcher={fetcher}
    />
  );
}
