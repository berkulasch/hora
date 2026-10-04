import { useRouter } from 'expo-router';
import { FlatList, StyleSheet, View } from 'react-native';
import { EmptyState } from '@/components/EmptyState';
import { PrimaryButton } from '@/components/PrimaryButton';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Skeleton } from '@/components/Skeleton';
import { FadeInView } from '@/components/ui/FadeInView';
import { WatchShareCard } from '@/components/WatchShareCard';
import { useAuth } from '@/hooks/useAuth';
import { useFollowing } from '@/hooks/useFollowing';
import { useUnreadNotificationCount } from '@/hooks/useNotifications';
import { useSocialFeed } from '@/hooks/useSocialFeed';
import { colors, spacing } from '@/theme';

function greeting(): string {
  const h = new Date().getHours();
  if (h < 5) return 'Late night';
  if (h < 12) return 'Good morning';
  if (h < 18) return 'Good afternoon';
  return 'Good evening';
}

/** Placeholder shaped like a share card: collector line, photo, strip. */
function ShareSkeleton() {
  return (
    <View style={styles.skeleton}>
      <View style={styles.skeletonHeader}>
        <Skeleton width={36} height={36} borderRadius={18} />
        <View style={{ flex: 1, gap: 6 }}>
          <Skeleton width="40%" height={12} />
          <Skeleton width="25%" height={10} />
        </View>
      </View>
      <View style={styles.skeletonPhoto}>
        <Skeleton height={420} borderRadius={20} />
      </View>
    </View>
  );
}

/**
 * The feed is a gallery of watches shared from collectors' shelves — no
 * free-text posting. New shares come from adding a watch ("Add & share") or
 * the Share action on a watch you own.
 */
export default function HomeScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const { followingIds, loading: followingLoading } = useFollowing(user?.uid);
  const { posts, loading: feedLoading, watches } = useSocialFeed(user?.uid, followingIds);
  const unreadCount = useUnreadNotificationCount(user?.uid);

  const loading = followingLoading || feedLoading;

  return (
    <Screen padded={false}>
      <ScreenHeader
        eyebrow={greeting()}
        title="The Feed"
        actions={[
          {
            icon: unreadCount > 0 ? 'notifications' : 'notifications-outline',
            badge: unreadCount,
            onPress: () => router.push('/notifications'),
            accessibilityLabel: 'Notifications',
          },
          {
            icon: 'scan-outline',
            variant: 'primary',
            onPress: () => router.push('/collection/add'),
            accessibilityLabel: 'Add a watch',
          },
        ]}
      />

      {loading ? (
        <View style={styles.list}>
          <ShareSkeleton />
          <ShareSkeleton />
        </View>
      ) : (
        <FlatList
          data={posts}
          keyExtractor={(p) => p.id}
          contentContainerStyle={styles.list}
          showsVerticalScrollIndicator={false}
          ItemSeparatorComponent={() => <View style={styles.separator} />}
          renderItem={({ item, index }) => (
            <FadeInView index={index}>
              <WatchShareCard
                post={item}
                currentUserId={user?.uid ?? ''}
                watch={item.watchId ? watches[item.watchId] : undefined}
              />
            </FadeInView>
          )}
          ListEmptyComponent={
            <EmptyState
              icon="watch-outline"
              title="Nothing shared yet"
              description={
                followingIds.length === 0
                  ? 'Follow collectors to see the watches they share, or share one of yours.'
                  : 'When the people you follow share a watch, it appears here.'
              }
              action={
                <View style={{ gap: spacing.sm }}>
                  <PrimaryButton label="Add a watch" onPress={() => router.push('/collection/add')} />
                  <PrimaryButton
                    label="Find collectors"
                    variant="secondary"
                    onPress={() => router.push({ pathname: '/(tabs)/explore', params: { mode: 'collectors' } })}
                  />
                </View>
              }
            />
          }
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xxl },
  separator: { height: StyleSheet.hairlineWidth, backgroundColor: colors.borderSubtle, marginVertical: spacing.sm },
  skeleton: { paddingVertical: spacing.lg, gap: spacing.md },
  skeletonHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  skeletonPhoto: { borderRadius: 20, overflow: 'hidden' },
});
