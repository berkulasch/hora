import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { EmptyState } from '@/components/EmptyState';
import { Icon } from '@/components/Icon';
import { PrimaryButton } from '@/components/PrimaryButton';
import { Screen } from '@/components/Screen';
import { HeaderIconButton } from '@/components/ScreenHeader';
import { Card } from '@/components/ui/Card';
import { WatchShareCard } from '@/components/WatchShareCard';
import { FadeInView } from '@/components/ui/FadeInView';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { ProfileHeader } from '@/features/profile/ProfileHeader';
import { useAuth } from '@/hooks/useAuth';
import { useLikedPosts } from '@/hooks/useLikedPosts';
import { useUserCollections } from '@/hooks/useUserCollections';
import { useUserPosts } from '@/hooks/useUserPosts';
import { fetchUserReviews } from '@/services/reviews';
import { getUserProfile } from '@/services/user';
import { fetchWatchesByIds } from '@/services/watches';
import { colors, fonts, radius, spacing, typography } from '@/theme';
import { Review, UserProfile, Watch } from '@/types';

type ProfileTab = 'posts' | 'reviews' | 'collections' | 'likes';

const TABS: { value: ProfileTab; label: string }[] = [
  { value: 'posts', label: 'Shared' },
  { value: 'reviews', label: 'Reviews' },
  { value: 'collections', label: 'Groups' },
  { value: 'likes', label: 'Likes' },
];

export default function ProfileScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const { items: userCollections } = useUserCollections();
  const { posts: ownPosts, watches: ownWatches } = useUserPosts(user?.uid);
  const { posts: likedPosts, watches: likedWatches } = useLikedPosts(user?.uid);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [watches, setWatches] = useState<Record<string, Watch>>({});
  const [reviews, setReviews] = useState<Review[]>([]);
  const [activeTab, setActiveTab] = useState<ProfileTab>('posts');

  // Refetch on focus so edits made in Settings (photo, username) show on return.
  useFocusEffect(
    useCallback(() => {
      if (!user) return;
      let cancelled = false;
      getUserProfile(user.uid).then((p) => {
        if (!cancelled && p) setProfile(p);
      });
      return () => {
        cancelled = true;
      };
    }, [user]),
  );

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    fetchUserReviews(user.uid).then((list) => {
      if (!cancelled) setReviews(list);
    });
    return () => {
      cancelled = true;
    };
  }, [user]);

  const neededWatchIds = useMemo(
    () => [...new Set(reviews.map((r) => r.watchId))],
    [reviews],
  );

  useEffect(() => {
    const missing = neededWatchIds.filter((id) => !watches[id]);
    if (missing.length === 0) return;
    let cancelled = false;
    fetchWatchesByIds(missing)
      .then((list) => {
        if (cancelled) return;
        setWatches((prev) => {
          const next = { ...prev };
          for (const w of list) next[w.id] = w;
          return next;
        });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [neededWatchIds, watches]);

  const publicCollections = useMemo(
    () => userCollections.filter((c) => c.isPublic),
    [userCollections],
  );

  return (
    <Screen padded={false}>
      <View style={styles.topBar}>
        <Text style={styles.topBarEyebrow}>Profile</Text>
        <HeaderIconButton
          icon="settings-outline"
          onPress={() => router.push('/settings' as never)}
          size={40}
          accessibilityLabel="Settings"
        />
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <ProfileHeader
          photoURL={profile?.photoURL}
          displayName={profile?.displayName}
          username={profile?.username}
          location={profile?.location}
          bio={profile?.bio}
          joinedAt={profile?.createdAt}
          onAvatarPress={() => router.push('/settings')}
          stats={[
            {
              label: 'Followers',
              value: profile?.followersCount ?? 0,
              onPress: () =>
                user?.uid && router.push({ pathname: '/users/[uid]/followers', params: { uid: user.uid } }),
            },
            {
              label: 'Following',
              value: profile?.followingCount ?? 0,
              onPress: () =>
                user?.uid && router.push({ pathname: '/users/[uid]/following', params: { uid: user.uid } }),
            },
            { label: 'Reviews', value: reviews.length },
          ]}
          actions={
            <PrimaryButton
              label="Edit"
              variant="secondary"
              size="sm"
              icon={<Icon name="create-outline" size={14} color={colors.textPrimary} />}
              onPress={() => router.push('/settings' as never)}
              style={{ flex: 1 }}
            />
          }
        />

        <SegmentedControl
          options={TABS}
          value={activeTab}
          onChange={setActiveTab}
          variant="underline"
          style={styles.tabs}
        />

        <Animated.View key={activeTab} entering={FadeIn.duration(280)} style={styles.tabContent}>
          {activeTab === 'posts' &&
            (ownPosts.length > 0 ? (
              <View style={styles.postsList}>
                {ownPosts.map((post, i) => (
                  <FadeInView key={post.id} index={i}>
                    <WatchShareCard
                      post={post}
                      currentUserId={user?.uid ?? ''}
                      watch={post.watchId ? ownWatches[post.watchId] : undefined}
                    />
                  </FadeInView>
                ))}
              </View>
            ) : (
              <EmptyState
                icon="share-outline"
                title="Nothing shared yet"
                description="Open a watch on your shelf and tap Share to show it to your followers."
              />
            ))}

          {activeTab === 'reviews' &&
            (reviews.length > 0 ? (
              <View style={styles.list}>
                {reviews.map((review, i) => {
                  const watch = watches[review.watchId];
                  return (
                    <FadeInView key={review.id} index={i}>
                      <Card onPress={() => router.push({ pathname: '/watch/[id]', params: { id: review.watchId } })}>
                        {watch ? (
                          <Text style={styles.reviewWatch} numberOfLines={1}>
                            {watch.brand} · {watch.model}
                          </Text>
                        ) : null}
                        <View style={styles.reviewHeader}>
                          <Text style={styles.reviewTitle} numberOfLines={2}>
                            {review.title}
                          </Text>
                          <Text style={styles.reviewScore}>
                            {review.rating}
                            <Text style={styles.reviewScoreOf}>/10</Text>
                          </Text>
                        </View>
                        <Text style={styles.reviewBody} numberOfLines={3}>
                          {review.review}
                        </Text>
                      </Card>
                    </FadeInView>
                  );
                })}
              </View>
            ) : (
              <EmptyState
                icon="star-outline"
                title="No reviews yet"
                description="Reviews you write for watches you own will appear here."
              />
            ))}

          {activeTab === 'collections' &&
            (publicCollections.length > 0 ? (
              <View style={styles.list}>
                {publicCollections.map((col, i) => (
                  <FadeInView key={col.id} index={i}>
                    <View style={styles.row}>
                      <View style={[styles.rowDot, { backgroundColor: col.color }]} />
                      <Text style={styles.rowText} numberOfLines={1}>
                        {col.name}
                      </Text>
                      <Icon name="globe-outline" size={14} color={colors.textMuted} />
                    </View>
                  </FadeInView>
                ))}
              </View>
            ) : (
              <EmptyState
                icon="folder-outline"
                title="No public collections"
                description="Make a collection public in Manage Collections to show it here."
              />
            ))}

          {activeTab === 'likes' &&
            (likedPosts.length > 0 ? (
              <View style={styles.postsList}>
                {likedPosts.map((post, i) => (
                  <FadeInView key={post.id} index={i}>
                    <WatchShareCard
                      post={post}
                      currentUserId={user?.uid ?? ''}
                      watch={post.watchId ? likedWatches[post.watchId] : undefined}
                    />
                  </FadeInView>
                ))}
              </View>
            ) : (
              <EmptyState
                icon="heart-outline"
                title="Nothing liked yet"
                description="Watches you like in the feed will gather here."
              />
            ))}
        </Animated.View>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
  },
  topBarEyebrow: { ...typography.eyebrow },
  content: { paddingBottom: spacing.xxxl },
  tabs: { marginTop: spacing.xl, marginHorizontal: spacing.lg },
  tabContent: { paddingHorizontal: spacing.lg, paddingTop: spacing.lg },
  list: { gap: spacing.md },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md + 2,
  },
  rowDot: { width: 8, height: 8, borderRadius: 4 },
  rowText: { fontFamily: fonts.displaySemiBold, fontSize: 19, color: colors.textPrimary, flex: 1 },
  reviewWatch: { ...typography.eyebrow, fontSize: 10, marginBottom: 6 },
  reviewHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md, marginBottom: 6 },
  reviewTitle: { fontFamily: fonts.displaySemiBold, fontSize: 20, lineHeight: 24, color: colors.textPrimary, flex: 1 },
  reviewScore: { fontFamily: fonts.displaySemiBold, fontSize: 24, color: colors.gold },
  reviewScoreOf: { ...typography.caption, color: colors.textMuted },
  reviewBody: { ...typography.body, color: colors.textSecondary },
  postsList: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.borderSubtle },
});
