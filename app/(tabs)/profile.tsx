import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Image, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { ConfirmSheet, MessageSheet } from '@/components/ConfirmSheet';
import { EmptyState } from '@/components/EmptyState';
import { PostCard } from '@/components/PostCard';
import { PrimaryButton } from '@/components/PrimaryButton';
import { ReviewSheet } from '@/components/ReviewSheet';
import { Screen } from '@/components/Screen';
import { useAuth } from '@/hooks/useAuth';
import { useLikedPosts } from '@/hooks/useLikedPosts';
import { useUserCollections } from '@/hooks/useUserCollections';
import { useUserPosts } from '@/hooks/useUserPosts';
import { useWatches } from '@/hooks/useWatches';
import { deleteReview, fetchUserReviews, submitReview } from '@/services/reviews';
import { getUserProfile } from '@/services/user';
import { colors, radius, spacing, typography } from '@/theme';
import { Review, SocialPost, UserProfile } from '@/types';
import { getErrorMessage } from '@/utils/errorMessage';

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
  const { watches: catalogWatches } = useWatches();
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [activeTab, setActiveTab] = useState<ProfileTab>('posts');
  const [viewingPost, setViewingPost] = useState<SocialPost | null>(null);
  const [editingReview, setEditingReview] = useState<Review | null>(null);
  const [reviewBusy, setReviewBusy] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Review | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const watches = useMemo(
    () => new Map(catalogWatches.map((w) => [w.id, w])),
    [catalogWatches],
  );

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    getUserProfile(user.uid).then((p) => {
      if (!cancelled && p) setProfile(p);
    });
    return () => {
      cancelled = true;
    };
  }, [user]);

  const refreshReviews = useMemo(
    () => async () => {
      if (!user) return;
      const list = await fetchUserReviews(user.uid);
      setReviews(list);
    },
    [user],
  );

  useEffect(() => {
    refreshReviews();
  }, [refreshReviews]);

  const writtenReviews = useMemo(
    () => reviews.filter((r) => r.review.trim().length > 0),
    [reviews],
  );

  async function handleEditReviewSubmit(rating: number, text: string) {
    if (!user || !editingReview) return { ok: false, error: 'Sign in to edit this review.' };
    setReviewBusy(true);
    try {
      await submitReview(user.uid, editingReview.watchId, { rating, review: text });
      await refreshReviews();
      setEditingReview(null);
      return { ok: true };
    } catch (e) {
      return { ok: false, error: getErrorMessage(e, 'Could not save changes.') };
    } finally {
      setReviewBusy(false);
    }
  }

  async function handleDeleteConfirmed() {
    if (!deleteTarget) return;
    const target = deleteTarget;
    setDeleteTarget(null);
    try {
      await deleteReview(target.id);
      await refreshReviews();
    } catch (e) {
      setErrorMessage(getErrorMessage(e, 'Could not delete this review.'));
    }
  }

  const publicCollections = useMemo(
    () => userCollections.filter((c) => c.isPublic),
    [userCollections],
  );

  const initials =
    (profile?.displayName || user?.email || 'W')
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
        <Pressable
          onPress={() => router.push('/settings' as never)}
          style={({ pressed }) => [styles.settingsBtn, pressed && styles.pressed]}
          hitSlop={8}
        >
          <Ionicons name="settings-outline" size={20} color={colors.textPrimary} />
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.hero}>
          <View style={styles.avatar}>
            {profile?.photoURL ? (
              <Image source={{ uri: profile.photoURL }} style={styles.avatarImage} />
            ) : (
              <Text style={styles.avatarText}>{initials}</Text>
            )}
          </View>
          <Text style={styles.displayName} numberOfLines={1}>
            {profile?.displayName || 'New collector'}
          </Text>
          <Text style={styles.handle} numberOfLines={1}>
            @{profile?.username || 'username'}
          </Text>

          {profile?.location ? (
            <View style={styles.metaRow}>
              <Ionicons name="location-outline" size={14} color={colors.textMuted} />
              <Text style={styles.metaText}>{profile.location}</Text>
            </View>
          ) : null}

          {profile?.bio ? <Text style={styles.bio}>{profile.bio}</Text> : null}

          <View style={styles.metaRow}>
            <Ionicons name="calendar-outline" size={14} color={colors.textMuted} />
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
          <Stat value={profile?.followersCount ?? 0} label="Followers" />
          <View style={styles.statDivider} />
          <Stat value={profile?.followingCount ?? 0} label="Following" />
          <View style={styles.statDivider} />
          <Stat value={writtenReviews.length} label="Reviews" />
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
              <PhotoGrid posts={ownPosts} onPressPost={setViewingPost} />
            ) : (
              <EmptyState
                title="No posts yet"
                description="Share a watch photo or an idea from the Home tab."
              />
            ))}

          {activeTab === 'reviews' &&
            (writtenReviews.length > 0 ? (
              <View style={styles.list}>
                {writtenReviews.map((review) => {
                  const watch = watches.get(review.watchId);
                  return (
                    <Pressable
                      key={review.id}
                      onPress={() =>
                        router.push({ pathname: '/watch/[id]', params: { id: review.watchId } })
                      }
                      style={({ pressed }) => [styles.reviewRow, pressed && styles.pressed]}
                    >
                      <View style={styles.reviewRowTop}>
                        {watch?.community.communityPhotoUrl ? (
                          <Image source={{ uri: watch.community.communityPhotoUrl }} style={styles.reviewThumb} />
                        ) : (
                          <View style={styles.reviewThumb} />
                        )}
                        <View style={{ flex: 1, gap: 2 }}>
                          {watch && (
                            <Text style={styles.reviewWatch} numberOfLines={1}>
                              {watch.brand} {watch.model}
                            </Text>
                          )}
                          <View style={styles.reviewHeader}>
                            <View style={styles.reviewRating}>
                              <Ionicons name="star" size={12} color={colors.gold} />
                              <Text style={styles.reviewRatingText}>{review.rating} / 10</Text>
                            </View>
                            <Text style={styles.reviewDate}>{formatReviewDate(review.updatedAt)}</Text>
                          </View>
                        </View>
                        <Pressable
                          onPress={(e) => {
                            e.stopPropagation();
                            setEditingReview(review);
                          }}
                          hitSlop={8}
                        >
                          <Ionicons name="create-outline" size={16} color={colors.textMuted} />
                        </Pressable>
                        <Pressable
                          onPress={(e) => {
                            e.stopPropagation();
                            setDeleteTarget(review);
                          }}
                          hitSlop={8}
                        >
                          <Ionicons name="trash-outline" size={16} color={colors.danger} />
                        </Pressable>
                      </View>
                      <Text style={styles.reviewBody} numberOfLines={3}>{review.review}</Text>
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
                    <Ionicons name="folder-outline" size={18} color={colors.gold} />
                    <Text style={styles.rowText} numberOfLines={1}>{col.name}</Text>
                    <Ionicons name="globe-outline" size={14} color={colors.textMuted} />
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
              <PhotoGrid posts={likedPosts} onPressPost={setViewingPost} />
            ) : (
              <EmptyState
                title="No liked posts yet"
                description="Posts you like from Home or Community will show up here."
              />
            ))}
        </View>
      </ScrollView>

      <Modal
        visible={viewingPost != null}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setViewingPost(null)}
      >
        <View style={styles.postModal}>
          <View style={styles.postModalHeader}>
            <Pressable onPress={() => setViewingPost(null)} hitSlop={8}>
              <Text style={styles.postModalClose}>Close</Text>
            </Pressable>
            <Text style={styles.postModalTitle}>Post</Text>
            <View style={{ width: 52 }} />
          </View>
          <ScrollView contentContainerStyle={styles.postModalBody}>
            {viewingPost && (
              <PostCard
                post={viewingPost}
                currentUserId={user?.uid ?? ''}
                onDeleted={() => setViewingPost(null)}
              />
            )}
          </ScrollView>
        </View>
      </Modal>

      <ReviewSheet
        visible={editingReview != null}
        initialRating={editingReview?.rating ?? 0}
        initialText={editingReview?.review ?? ''}
        editing
        loading={reviewBusy}
        onCancel={() => setEditingReview(null)}
        onSubmit={handleEditReviewSubmit}
      />

      <ConfirmSheet
        visible={deleteTarget != null}
        title="Delete review?"
        message="This will remove your review from this watch. This action cannot be undone."
        confirmLabel="Delete"
        destructive
        onConfirm={handleDeleteConfirmed}
        onCancel={() => setDeleteTarget(null)}
      />

      <MessageSheet
        visible={errorMessage != null}
        title="Error"
        message={errorMessage ?? undefined}
        onClose={() => setErrorMessage(null)}
      />
    </Screen>
  );
}

function formatReviewDate(ms: number): string {
  return new Date(ms).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

function Stat({ value, label }: { value: number | string; label: string }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

function PhotoGrid({
  posts,
  onPressPost,
}: {
  posts: SocialPost[];
  onPressPost: (post: SocialPost) => void;
}) {
  return (
    <View style={styles.grid}>
      {posts.map((post) => (
        <Pressable
          key={post.id}
          onPress={() => onPressPost(post)}
          style={({ pressed }) => [styles.gridCell, pressed && styles.pressed]}
        >
          {post.imageUrl ? (
            <Image source={{ uri: post.imageUrl }} style={styles.gridImage} />
          ) : (
            <View style={styles.gridTextCell}>
              <Text style={styles.gridTextSnippet} numberOfLines={4}>
                {post.content}
              </Text>
            </View>
          )}
        </Pressable>
      ))}
    </View>
  );
}

function formatJoined(ms: number | undefined): string {
  if (!ms) return '—';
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
  handle: { ...typography.caption, color: colors.textMuted },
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
    gap: spacing.sm,
  },
  reviewRowTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  reviewThumb: {
    width: 40,
    height: 40,
    borderRadius: radius.sm,
    backgroundColor: colors.surfaceElevated,
  },
  reviewHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  reviewRating: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  reviewRatingText: { ...typography.caption, color: colors.gold, fontWeight: '700' },
  reviewDate: { ...typography.micro, color: colors.textMuted },
  reviewWatch: { ...typography.bodyStrong, color: colors.textPrimary },
  reviewBody: { ...typography.caption, color: colors.textSecondary },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  gridCell: {
    width: '32%',
    aspectRatio: 1,
    borderRadius: radius.sm,
    overflow: 'hidden',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  gridImage: { width: '100%', height: '100%' },
  gridTextCell: { flex: 1, padding: spacing.sm, justifyContent: 'center' },
  gridTextSnippet: { ...typography.micro, color: colors.textSecondary },
  postModal: { flex: 1, backgroundColor: colors.bg },
  postModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  postModalClose: { ...typography.body, color: colors.textMuted, width: 52 },
  postModalTitle: { ...typography.heading, color: colors.textPrimary },
  postModalBody: { padding: spacing.lg },
});
