import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import Animated, { ZoomIn } from 'react-native-reanimated';
import { ConfirmSheet } from '@/components/ConfirmSheet';
import { Icon } from '@/components/Icon';
import { CommentsModal } from '@/components/CommentsModal';
import { Avatar } from '@/components/ui/Avatar';
import { PressableScale } from '@/components/ui/PressableScale';
import { useHiddenContent } from '@/hooks/useHiddenContent';
import { useLikes } from '@/hooks/useLikes';
import { PostKind } from '@/services/likes';
import { reportContent } from '@/services/moderation';
import { deletePost } from '@/services/social';
import { fetchWatchesByIds } from '@/services/watches';
import { colors, fonts, radius, spacing, springs, typography } from '@/theme';
import { GroupPost, SocialPost, Watch } from '@/types';

type Props = {
  post: SocialPost | GroupPost;
  currentUserId: string;
  /** 'room' renders a private-room post (likes/comments hit the room tables). */
  kind?: PostKind;
  /**
   * Room posts: the caller decides who may delete (author or room creator).
   * Feed posts: omitted; the author's own posts get a built-in delete.
   */
  onDelete?: () => void;
};

export function PostCard({ post, currentUserId, kind = 'post', onDelete }: Props) {
  const router = useRouter();
  const [watch, setWatch] = useState<Watch | null>(null);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const { hiddenSet, hide } = useHiddenContent();
  const canDeleteOwn = kind === 'post' && post.authorId === currentUserId;
  const handleDelete = onDelete ?? (canDeleteOwn ? () => setConfirmDelete(true) : undefined);
  const canModerate = kind === 'post' && post.authorId !== currentUserId;

  async function deleteOwnPost() {
    setConfirmDelete(false);
    try {
      await deletePost(post.id);
    } catch (e) {
      Alert.alert('Could not delete post', e instanceof Error ? e.message : 'Try again.');
    }
  }

  function openModerationMenu() {
    Alert.alert(
      'This post',
      undefined,
      [
        {
          text: 'Hide this post',
          onPress: () => hide(post.id),
        },
        {
          text: 'Report',
          style: 'destructive',
          onPress: () => {
            Alert.alert(
              'Report this post?',
              'A reviewer will look at it. This post stays hidden from you in the meantime.',
              [
                { text: 'Cancel', style: 'cancel' },
                {
                  text: 'Report',
                  style: 'destructive',
                  onPress: async () => {
                    // Hide first so the reporter never has to see the post
                    // again, then submit — the two states are independent.
                    await hide(post.id);
                    try {
                      await reportContent({
                        reporterUid: currentUserId,
                        targetKind: 'post',
                        targetId: post.id,
                      });
                      Alert.alert('Thanks — we’ll review.');
                    } catch (e) {
                      Alert.alert(
                        'Could not send report',
                        e instanceof Error ? e.message : 'Try again.',
                      );
                    }
                  },
                },
              ],
            );
          },
        },
        { text: 'Cancel', style: 'cancel' },
      ],
    );
  }

  const { liked, likesCount, toggle } = useLikes(post.id, currentUserId, post.likesCount ?? 0, kind);
  const watchId = 'watchId' in post ? post.watchId : undefined;

  useEffect(() => {
    if (!watchId) return;
    let cancelled = false;
    fetchWatchesByIds([watchId]).then((list) => {
      if (!cancelled && list[0]) setWatch(list[0]);
    });
    return () => {
      cancelled = true;
    };
  }, [watchId]);

  // Hidden by this viewer — collapse to nothing rather than a placeholder.
  // Must come after every hook so the hook order never changes between renders.
  if (hiddenSet.has(post.id)) return null;

  const commentsCount = post.commentsCount ?? 0;

  return (
    <View style={styles.row}>
      <PressableScale
        onPress={() => router.push(`/users/${post.authorId}`)}
        hitSlop={4}
        scaleTo={0.92}
        accessibilityRole="button"
        accessibilityLabel={`${post.authorDisplayName} profile`}
      >
        <Avatar name={post.authorDisplayName} size={AVATAR_SIZE} />
      </PressableScale>

      <View style={styles.body}>
        <View style={styles.headline}>
          <Text style={styles.name} numberOfLines={1}>
            {post.authorDisplayName}
          </Text>
          <Text style={styles.subtle} numberOfLines={1}>
            {' '}@{post.authorUsername} · {formatRelative(post.createdAt)}
          </Text>
        </View>

        {post.content ? <Text style={styles.content}>{post.content}</Text> : null}

        {post.imageUrl ? (
          <Image
            source={{ uri: post.imageUrl }}
            style={styles.postImage}
            contentFit="cover"
            transition={300}
          />
        ) : null}

        {watchId && watch ? (
          <PressableScale
            onPress={() => router.push(`/watch/${watch.id}`)}
            scaleTo={0.98}
            style={styles.watchChip}
            accessibilityRole="button"
            accessibilityLabel={`${watch.brand} ${watch.model}`}
          >
            <View style={styles.watchThumb}>
              {watch.community.communityPhotoUrl ? (
                <Image
                  source={{ uri: watch.community.communityPhotoUrl }}
                  style={StyleSheet.absoluteFill}
                  contentFit="cover"
                  transition={200}
                />
              ) : null}
            </View>
            <View style={styles.watchMeta}>
              <Text style={styles.watchBrand} numberOfLines={1}>
                {watch.brand}
              </Text>
              <Text style={styles.watchModel} numberOfLines={1}>
                {watch.model}
              </Text>
            </View>
            <Icon name="chevron-forward" size={14} color={colors.goldMuted} />
          </PressableScale>
        ) : null}

        <View style={styles.actions}>
          <PressableScale
            onPress={toggle}
            haptic={liked ? 'tap' : 'press'}
            scaleTo={0.85}
            style={styles.actionBtn}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={liked ? 'Unlike' : 'Like'}
            accessibilityState={{ selected: liked }}
          >
            {/* Remount on toggle so a new like pops in. */}
            <Animated.View
              key={liked ? 'on' : 'off'}
              entering={liked ? ZoomIn.springify().damping(springs.bouncy.damping) : undefined}
            >
              <Icon
                name={liked ? 'heart' : 'heart-outline'}
                size={16}
                color={liked ? colors.gold : colors.textMuted}
              />
            </Animated.View>
            {likesCount > 0 ? (
              <Text style={[styles.actionCount, liked && styles.actionCountActive]}>
                {formatCount(likesCount)}
              </Text>
            ) : null}
          </PressableScale>

          <PressableScale
            onPress={() => setCommentsOpen(true)}
            scaleTo={0.85}
            style={styles.actionBtn}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Comments"
          >
            <Icon name="chatbubble-outline" size={15} color={colors.textMuted} />
            {commentsCount > 0 ? (
              <Text style={styles.actionCount}>{formatCount(commentsCount)}</Text>
            ) : null}
          </PressableScale>

          {handleDelete ? (
            <PressableScale
              onPress={handleDelete}
              scaleTo={0.85}
              style={[styles.actionBtn, styles.actionBtnEnd]}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Delete post"
            >
              <Icon name="trash-outline" size={15} color={colors.textMuted} />
            </PressableScale>
          ) : null}

          {canModerate ? (
            <PressableScale
              onPress={openModerationMenu}
              scaleTo={0.85}
              style={[styles.actionBtn, styles.actionBtnEnd]}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="More"
            >
              <Icon name="ellipsis-horizontal" size={16} color={colors.textMuted} />
            </PressableScale>
          ) : null}
        </View>
      </View>

      <CommentsModal
        visible={commentsOpen}
        postId={post.id}
        currentUserId={currentUserId}
        onClose={() => setCommentsOpen(false)}
        kind={kind}
      />

      <ConfirmSheet
        visible={confirmDelete}
        title="Delete this post?"
        confirmLabel="Delete"
        destructive
        onConfirm={deleteOwnPost}
        onCancel={() => setConfirmDelete(false)}
      />
    </View>
  );
}

function formatRelative(ms: number): string {
  const diff = Date.now() - ms;
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'now';
  if (mins < 60) return `${mins}m`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d`;
  return new Date(ms).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function formatCount(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

const AVATAR_SIZE = 40;

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: spacing.md,
    paddingHorizontal: spacing.xs,
    paddingVertical: spacing.lg,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.borderSubtle,
  },
  body: { flex: 1, gap: 6 },
  headline: { flexDirection: 'row', alignItems: 'baseline' },
  name: { ...typography.bodyStrong, fontSize: 15, color: colors.textPrimary, maxWidth: '55%' },
  subtle: { ...typography.caption, color: colors.textMuted, flexShrink: 1 },
  content: { ...typography.body, color: colors.textPrimary, lineHeight: 22 },
  postImage: {
    width: '100%',
    aspectRatio: 4 / 3,
    maxHeight: 320,
    borderRadius: radius.lg,
    backgroundColor: colors.surfaceElevated,
    marginTop: spacing.xs,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  watchChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: spacing.sm,
    paddingRight: spacing.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.goldBorder,
    marginTop: spacing.xs,
  },
  watchThumb: {
    width: 44,
    height: 44,
    borderRadius: radius.sm,
    overflow: 'hidden',
    backgroundColor: colors.surfaceElevated,
  },
  watchMeta: { flex: 1 },
  watchBrand: { ...typography.eyebrow, fontSize: 9, letterSpacing: 1.6 },
  watchModel: { fontFamily: fonts.displaySemiBold, fontSize: 18, lineHeight: 21, color: colors.textPrimary },
  actions: { flexDirection: 'row', gap: spacing.xl, marginTop: spacing.xs },
  actionBtn: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  actionBtnEnd: { marginLeft: 'auto' },
  actionCount: { ...typography.caption, fontSize: 12, color: colors.textMuted, fontVariant: ['tabular-nums'] },
  actionCountActive: { color: colors.goldLight },
});
