import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { EmptyState } from '@/components/EmptyState';
import { PostCard } from '@/components/PostCard';
import { Screen } from '@/components/Screen';
import { useAuth } from '@/hooks/useAuth';
import { useUserPosts } from '@/hooks/useUserPosts';
import { followUser, isFollowing, unfollowUser } from '@/services/follow';
import { fetchUserReviews } from '@/services/reviews';
import { getUserProfile } from '@/services/user';
import { colors, radius, shadows, spacing, typography } from '@/theme';
import { Review, UserProfile } from '@/types';

type Tab = 'posts' | 'reviews';

function formatCount(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

function initials(name: string): string {
  return (
    name
      .split(/\s|@|_/)
      .map((p) => p[0])
      .filter(Boolean)
      .slice(0, 2)
      .join('')
      .toUpperCase() || 'W'
  );
}

export default function UserProfileScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const { uid } = useLocalSearchParams<{ uid: string }>();

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [following, setFollowing] = useState<boolean | null>(null);
  const [followBusy, setFollowBusy] = useState(false);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [tab, setTab] = useState<Tab>('posts');
  const [followerDelta, setFollowerDelta] = useState(0);

  const { posts } = useUserPosts(uid);

  const isSelf = user?.uid === uid;

  useEffect(() => {
    if (!uid) return;
    let cancelled = false;
    setLoading(true);
    getUserProfile(uid)
      .then((p) => { if (!cancelled) setProfile(p); })
      .finally(() => { if (!cancelled) setLoading(false); });
    fetchUserReviews(uid).then((r) => { if (!cancelled) setReviews(r); });
    return () => { cancelled = true; };
  }, [uid]);

  useEffect(() => {
    if (!user?.uid || !uid || isSelf) {
      setFollowing(null);
      return;
    }
    let cancelled = false;
    isFollowing(user.uid, uid).then((v) => {
      if (!cancelled) setFollowing(v);
    });
    return () => { cancelled = true; };
  }, [user?.uid, uid, isSelf]);

  async function toggleFollow() {
    if (!user || !profile || followBusy || isSelf) return;
    setFollowBusy(true);
    try {
      if (following) {
        await unfollowUser(user.uid, profile.uid);
        setFollowing(false);
        setFollowerDelta((d) => d - 1);
      } else {
        await followUser(user.uid, {
          uid: profile.uid,
          username: profile.username,
          displayName: profile.displayName,
        });
        setFollowing(true);
        setFollowerDelta((d) => d + 1);
      }
    } catch {
      Alert.alert('Error', 'Could not update follow.');
    } finally {
      setFollowBusy(false);
    }
  }

  if (loading) {
    return (
      <Screen padded={false}>
        <View style={styles.center}>
          <ActivityIndicator color={colors.gold} />
        </View>
      </Screen>
    );
  }

  if (!profile) {
    return (
      <Screen padded={false}>
        <ProfileTopBar onBack={() => router.back()} />
        <View style={styles.center}>
          <EmptyState
            title="Profile not found"
            description="This collector does not exist or is no longer available."
          />
        </View>
      </Screen>
    );
  }

  const followers = Math.max(0, (profile.followersCount ?? 0) + followerDelta);
  const followingCount = profile.followingCount ?? 0;

  return (
    <Screen padded={false}>
      <ProfileTopBar onBack={() => router.back()} />

      {(() => {
        const header = (
          <View key="header">
            <View style={styles.headerCard}>
              <View style={styles.identityRow}>
                <View style={styles.avatar}>
                  <Text style={styles.avatarText}>{initials(profile.displayName)}</Text>
                </View>
                <View style={styles.identityMeta}>
                  <Text style={styles.displayName} numberOfLines={1}>
                    {profile.displayName}
                  </Text>
                  <Text style={styles.handle} numberOfLines={1}>
                    @{profile.username}
                  </Text>
                  {profile.location ? (
                    <View style={styles.locationRow}>
                      <Ionicons name="location-outline" size={11} color={colors.textMuted} />
                      <Text style={styles.locationText} numberOfLines={1}>
                        {profile.location}
                      </Text>
                    </View>
                  ) : null}
                </View>
              </View>

              {profile.bio ? (
                <Text style={styles.bio}>{profile.bio}</Text>
              ) : null}

              <View style={styles.statsRow}>
                <View style={styles.statBlock}>
                  <Text style={styles.statNum}>{formatCount(followers)}</Text>
                  <Text style={styles.statLabel}>Followers</Text>
                </View>
                <View style={styles.statDivider} />
                <View style={styles.statBlock}>
                  <Text style={styles.statNum}>{formatCount(followingCount)}</Text>
                  <Text style={styles.statLabel}>Following</Text>
                </View>
                <View style={styles.statDivider} />
                <View style={styles.statBlock}>
                  <Text style={styles.statNum}>{posts.length}</Text>
                  <Text style={styles.statLabel}>Posts</Text>
                </View>
              </View>

              {!isSelf && following != null ? (
                <Pressable
                  onPress={toggleFollow}
                  disabled={followBusy}
                  style={({ pressed }) => [
                    styles.followBtn,
                    following && styles.followingBtn,
                    pressed && styles.pressed,
                    followBusy && styles.disabled,
                  ]}
                >
                  {followBusy ? (
                    <ActivityIndicator
                      size="small"
                      color={following ? colors.textPrimary : colors.textInverse}
                    />
                  ) : (
                    <>
                      <Ionicons
                        name={following ? 'checkmark' : 'person-add-outline'}
                        size={14}
                        color={following ? colors.textPrimary : colors.textInverse}
                      />
                      <Text
                        style={[
                          styles.followText,
                          following && styles.followingText,
                        ]}
                      >
                        {following ? 'Following' : 'Follow'}
                      </Text>
                    </>
                  )}
                </Pressable>
              ) : null}
            </View>

            <View style={styles.tabsRow}>
              {(['posts', 'reviews'] as const).map((t) => {
                const active = tab === t;
                return (
                  <Pressable
                    key={t}
                    onPress={() => setTab(t)}
                    style={[styles.tabBtn, active && styles.tabBtnActive]}
                  >
                    <Text style={[styles.tabText, active && styles.tabTextActive]}>
                      {t === 'posts' ? 'Posts' : 'Reviews'}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        );

        if (tab === 'posts') {
          return (
            <FlatList
              data={posts}
              keyExtractor={(p) => p.id}
              contentContainerStyle={styles.list}
              ListHeaderComponent={header}
              renderItem={({ item }) => (
                <PostCard post={item} currentUserId={user?.uid ?? ''} />
              )}
              ListEmptyComponent={
                <EmptyState
                  title="No posts yet"
                  description="When this collector posts, it shows up here."
                />
              }
            />
          );
        }
        return (
          <FlatList
            data={reviews}
            keyExtractor={(r) => r.id}
            contentContainerStyle={styles.list}
            ListHeaderComponent={header}
            renderItem={({ item }) => <ReviewRow review={item} />}
            ListEmptyComponent={
              <EmptyState
                title="No reviews yet"
                description="Ratings and reviews will appear here as they add them."
              />
            }
          />
        );
      })()}
    </Screen>
  );
}

function ProfileTopBar({ onBack }: { onBack: () => void }) {
  return (
    <View style={styles.topBar}>
      <Pressable
        onPress={onBack}
        style={({ pressed }) => [styles.backBtn, pressed && styles.pressed]}
        hitSlop={8}
      >
        <Ionicons name="chevron-back" size={22} color={colors.textPrimary} />
      </Pressable>
      <Text style={styles.topBarTitle}>Profile</Text>
      <View style={{ width: 40 }} />
    </View>
  );
}

function ReviewRow({ review }: { review: Review }) {
  return (
    <View style={styles.reviewCard}>
      <View style={styles.reviewHead}>
        <View style={styles.ratingPill}>
          <Ionicons name="star" size={11} color={colors.goldMuted} />
          <Text style={styles.ratingPillText}>{review.rating}/10</Text>
        </View>
        <Text style={styles.reviewTitle} numberOfLines={1}>
          {review.title}
        </Text>
      </View>
      {review.review ? (
        <Text style={styles.reviewBody} numberOfLines={3}>
          {review.review}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xl },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topBarTitle: {
    ...typography.micro,
    color: colors.goldMuted,
    letterSpacing: 1.5,
    textTransform: 'uppercase',
  },
  list: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xxxl, gap: spacing.md },
  headerCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    padding: spacing.lg,
    gap: spacing.md,
    ...shadows.sm,
  },
  identityRow: { flexDirection: 'row', gap: spacing.md, alignItems: 'center' },
  avatar: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 2,
    borderColor: colors.gold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontFamily: 'Montserrat_700Bold',
    fontSize: 22,
    color: colors.gold,
    letterSpacing: 1,
  },
  identityMeta: { flex: 1, gap: 2 },
  displayName: { ...typography.heading, color: colors.textPrimary },
  handle: { ...typography.caption, color: colors.textMuted },
  locationRow: { flexDirection: 'row', alignItems: 'center', gap: 3, marginTop: 4 },
  locationText: { ...typography.micro, color: colors.textMuted },
  bio: { ...typography.body, color: colors.textSecondary, lineHeight: 22 },
  statsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSubtle,
  },
  statBlock: { flex: 1, alignItems: 'center', gap: 2 },
  statNum: {
    fontFamily: 'Cormorant_600SemiBold',
    fontSize: 22,
    color: colors.textPrimary,
  },
  statLabel: {
    ...typography.micro,
    color: colors.goldMuted,
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
  statDivider: {
    width: StyleSheet.hairlineWidth,
    alignSelf: 'stretch',
    backgroundColor: colors.borderSubtle,
  },
  followBtn: {
    height: 44,
    borderRadius: radius.pill,
    backgroundColor: colors.gold,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 6,
  },
  followingBtn: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
  },
  followText: {
    fontFamily: 'Montserrat_700Bold',
    fontSize: 13,
    color: colors.textInverse,
    letterSpacing: 0.5,
  },
  followingText: { color: colors.textPrimary },
  tabsRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    paddingVertical: spacing.md,
  },
  tabBtn: {
    flex: 1,
    height: 38,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabBtnActive: { backgroundColor: colors.goldWash, borderColor: colors.gold },
  tabText: {
    ...typography.caption,
    color: colors.textMuted,
    fontFamily: 'Montserrat_600SemiBold',
    letterSpacing: 0.4,
  },
  tabTextActive: { color: colors.goldMuted },
  reviewCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    padding: spacing.md,
    gap: spacing.xs,
  },
  reviewHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  ratingPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radius.pill,
    backgroundColor: colors.goldWash,
    borderWidth: 1,
    borderColor: colors.goldBorder,
  },
  ratingPillText: {
    fontFamily: 'Montserrat_700Bold',
    fontSize: 11,
    color: colors.goldMuted,
    letterSpacing: 0.4,
  },
  reviewTitle: { ...typography.bodyStrong, color: colors.textPrimary, flex: 1 },
  reviewBody: { ...typography.caption, color: colors.textSecondary, lineHeight: 20 },
  pressed: { opacity: 0.85 },
  disabled: { opacity: 0.6 },
});
