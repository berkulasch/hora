import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Icon } from '@/components/Icon';
import { EmptyState } from '@/components/EmptyState';
import { PostCard } from '@/components/PostCard';
import { PrimaryButton } from '@/components/PrimaryButton';
import { Screen } from '@/components/Screen';
import { useAuth } from '@/hooks/useAuth';
import { useLikedPosts } from '@/hooks/useLikedPosts';
import { useUserCollections } from '@/hooks/useUserCollections';
import { useUserPosts } from '@/hooks/useUserPosts';
import { fetchUserReviews } from '@/services/reviews';
import { getUserProfile } from '@/services/user';
import { fetchWatchesByIds } from '@/services/watches';
import { colors, radius, spacing, typography } from '@/theme';
import { Review, UserProfile, Watch } from '@/types';

type ProfileTab = 'posts' | 'reviews' | 'collections' | 'likes';

const TABS: { key: ProfileTab; label: string }[] = [
  { key: 'posts', label: 'Posts' },
  { key: 'reviews', label: 'Reviews' },
  { key: 'collections', label: 'Collections' },
  { key: 'likes', label: 'Likes' },
];

export default function ProfileScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const { items: userCollections } = useUserCollections();
  const { posts: ownPosts } = useUserPosts(user?.uid);
  const { posts: likedPosts } = useLikedPosts(user?.uid);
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

  const initials =
    (profile?.username || user?.email || 'W')
      .split(/\s|@|_/)
      .map((p) => p[0])
      .filter(Boolean)
      .slice(0, 2)
      .join('')
      .toUpperCase() || 'W';

  return (
    <Screen padded={false}>
      <View style={styles.topBar}>
        <Text style={styles.topBarTitle}>Profile</Text>
        <View style={styles.topBarActions}>
          <Pressable
            onPress={() => router.push('/settings' as never)}
            style={({ pressed }) => [styles.settingsBtn, pressed && styles.pressed]}
            hitSlop={8}
          >
            <Icon name="settings-outline" size={20} color={colors.textPrimary} />
          </Pressable>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.hero}>
          <Pressable
            onPress={() => router.push('/settings')}
            style={({ pressed }) => [styles.avatar, pressed && styles.pressed]}
          >
            {profile?.photoURL ? (
              <Image source={{ uri: profile.photoURL }} style={styles.avatarImage} />
            ) : (
              <Text style={styles.avatarText}>{initials}</Text>
            )}
          </Pressable>
          <Text style={styles.displayName} numberOfLines={1}>
            @{profile?.username || 'username'}
          </Text>

          {profile?.location ? (
            <View style={styles.metaRow}>
              <Icon name="location-outline" size={14} color={colors.textMuted} />
              <Text style={styles.metaText}>{profile.location}</Text>
            </View>
          ) : null}

          {profile?.bio ? <Text style={styles.bio}>{profile.bio}</Text> : null}

          <View style={styles.metaRow}>
            <Icon name="calendar-outline" size={14} color={colors.textMuted} />
            <Text style={styles.metaText}>Joined {formatJoined(profile?.createdAt)}</Text>
          </View>

          <PrimaryButton
            label="Edit Profile"
            variant="secondary"
            onPress={() => router.push('/settings' as never)}
            style={styles.editBtn}
          />
        </View>

        <View style={styles.statsRow}>
          <Pressable
            onPress={() =>
              user?.uid &&
              router.push({ pathname: '/users/[uid]/followers', params: { uid: user.uid } })
            }
            style={({ pressed }) => [styles.statPressable, pressed && styles.pressed]}
          >
            <Stat value={profile?.followersCount ?? 0} label="Followers" />
          </Pressable>
          <View style={styles.statDivider} />
          <Pressable
            onPress={() =>
              user?.uid &&
              router.push({ pathname: '/users/[uid]/following', params: { uid: user.uid } })
            }
            style={({ pressed }) => [styles.statPressable, pressed && styles.pressed]}
          >
            <Stat value={profile?.followingCount ?? 0} label="Following" />
          </Pressable>
          <View style={styles.statDivider} />
          <View style={styles.statPressable}>
            <Stat value={reviews.length} label="Reviews" />
          </View>
        </View>

        <View style={styles.tabBar}>
          {TABS.map((tab) => (
            <Pressable
              key={tab.key}
              onPress={() => setActiveTab(tab.key)}
              style={styles.tabBtn}
            >
              <Text style={[styles.tabLabel, activeTab === tab.key && styles.tabLabelActive]}>
                {tab.label}
              </Text>
              <View style={[styles.tabIndicator, activeTab === tab.key && styles.tabIndicatorActive]} />
            </Pressable>
          ))}
        </View>

        <View style={styles.tabContent}>
          {activeTab === 'posts' &&
            (ownPosts.length > 0 ? (
              <View style={styles.postsList}>
                {ownPosts.map((post) => (
                  <PostCard key={post.id} post={post} currentUserId={user?.uid ?? ''} />
                ))}
              </View>
            ) : (
              <EmptyState
                title="No posts yet"
                description="Share a watch photo or an idea from the Home tab."
              />
            ))}

          {activeTab === 'reviews' &&
            (reviews.length > 0 ? (
              <View style={styles.list}>
                {reviews.map((review) => {
                  const watch = watches[review.watchId];
                  return (
                    <Pressable
                      key={review.id}
                      onPress={() =>
                        router.push({ pathname: '/watch/[id]', params: { id: review.watchId } })
                      }
                      style={({ pressed }) => [styles.reviewRow, pressed && styles.pressed]}
                    >
                      <View style={styles.reviewHeader}>
                        <Text style={styles.reviewTitle} numberOfLines={1}>{review.title}</Text>
                        <View style={styles.reviewRating}>
                          <Icon name="star" size={12} color={colors.gold} />
                          <Text style={styles.reviewRatingText}>{review.rating}</Text>
                        </View>
                      </View>
                      {watch && (
                        <Text style={styles.reviewWatch} numberOfLines={1}>
                          {watch.brand} {watch.model}
                        </Text>
                      )}
                      <Text style={styles.reviewBody} numberOfLines={2}>{review.review}</Text>
                    </Pressable>
                  );
                })}
              </View>
            ) : (
              <EmptyState
                title="No reviews yet"
                description="Reviews you write for watches will show up here."
              />
            ))}

          {activeTab === 'collections' &&
            (publicCollections.length > 0 ? (
              <View style={styles.list}>
                {publicCollections.map((col) => (
                  <View key={col.id} style={styles.row}>
                    <Icon name="folder-outline" size={18} color={colors.gold} />
                    <Text style={styles.rowText} numberOfLines={1}>{col.name}</Text>
                    <Icon name="globe-outline" size={14} color={colors.textMuted} />
                  </View>
                ))}
              </View>
            ) : (
              <EmptyState
                title="No public collections yet"
                description="Make a collection public in Manage Collections to show it here."
              />
            ))}

          {activeTab === 'likes' &&
            (likedPosts.length > 0 ? (
              <View style={styles.postsList}>
                {likedPosts.map((post) => (
                  <PostCard key={post.id} post={post} currentUserId={user?.uid ?? ''} />
                ))}
              </View>
            ) : (
              <EmptyState
                title="No liked posts yet"
                description="Posts you like from Home will show up here."
              />
            ))}
        </View>
      </ScrollView>

    </Screen>
  );
}

function Stat({ value, label }: { value: number | string; label: string }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

function formatJoined(ms: number | undefined): string {
  if (!ms) return '-';
  return new Date(ms).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
}

const styles = StyleSheet.create({
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.sm,
  },
  topBarTitle: { ...typography.title, color: colors.textPrimary },
  topBarActions: { flexDirection: 'row', gap: spacing.sm, alignItems: 'center' },
  statPressable: { flex: 1 },
  settingsBtn: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.85 },
  content: { paddingBottom: spacing.xxxl },
  hero: { alignItems: 'center', gap: spacing.xs, paddingHorizontal: spacing.lg },
  avatar: {
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 2,
    borderColor: colors.gold,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    marginBottom: spacing.sm,
  },
  avatarImage: { width: '100%', height: '100%' },
  avatarText: { ...typography.display, color: colors.gold, fontWeight: '700' },
  displayName: { ...typography.title, color: colors.textPrimary },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: spacing.xs },
  metaText: { ...typography.caption, color: colors.textMuted },
  bio: {
    ...typography.body,
    color: colors.textSecondary,
    textAlign: 'center',
    marginTop: spacing.sm,
    paddingHorizontal: spacing.lg,
  },
  editBtn: { marginTop: spacing.lg, alignSelf: 'stretch', height: 44 },
  statsRow: {
    flexDirection: 'row',
    marginHorizontal: spacing.lg,
    marginTop: spacing.xl,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: spacing.lg,
  },
  stat: { flex: 1, alignItems: 'center', gap: 2 },
  statValue: { ...typography.heading, color: colors.textPrimary },
  statLabel: { ...typography.micro, color: colors.textMuted, textTransform: 'uppercase' },
  statDivider: { width: 1, backgroundColor: colors.border, marginVertical: spacing.sm },
  tabBar: {
    flexDirection: 'row',
    marginTop: spacing.xl,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  tabBtn: { flex: 1, alignItems: 'center', gap: spacing.sm, paddingBottom: spacing.sm },
  tabLabel: { ...typography.caption, color: colors.textMuted, fontWeight: '600' },
  tabLabelActive: { color: colors.textPrimary },
  tabIndicator: { height: 2, width: '60%', borderRadius: 1, backgroundColor: 'transparent' },
  tabIndicatorActive: { backgroundColor: colors.gold },
  tabContent: { paddingHorizontal: spacing.lg, paddingTop: spacing.lg },
  list: { gap: spacing.sm },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
  },
  rowText: { ...typography.body, color: colors.textPrimary, flex: 1 },
  reviewRow: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: 4,
  },
  reviewHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  reviewTitle: { ...typography.bodyStrong, color: colors.textPrimary, flex: 1 },
  reviewRating: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  reviewRatingText: { ...typography.caption, color: colors.gold, fontWeight: '700' },
  reviewWatch: { ...typography.micro, color: colors.gold, textTransform: 'uppercase' },
  reviewBody: { ...typography.caption, color: colors.textSecondary },
  postsList: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.borderSubtle,
  },
});
