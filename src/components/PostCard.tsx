import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { ConfirmSheet } from '@/components/ConfirmSheet';
import { Icon } from '@/components/Icon';
import { CommentsModal } from '@/components/CommentsModal';
import { useHiddenContent } from '@/hooks/useHiddenContent';
import { useLikes } from '@/hooks/useLikes';
import { PostKind } from '@/services/likes';
import { reportContent } from '@/services/moderation';
import { deletePost } from '@/services/social';
import { fetchWatchesByIds } from '@/services/watches';
import { colors, radius, spacing, typography } from '@/theme';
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

  // Hidden by this viewer — collapse to nothing rather than a placeholder.
  // The list is still stable across renders because keys don't change.
  if (hiddenSet.has(post.id)) return null;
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

  const initials =
    post.authorDisplayName
      .split(/\s|@|_/)
      .map((p) => p[0])
      .filter(Boolean)
      .slice(0, 2)
      .join('')
      .toUpperCase() || 'W';

  const commentsCount = post.commentsCount ?? 0;

  return (
    <View style={styles.row}>
      <Pressable
        onPress={() => router.push(`/users/${post.authorId}`)}
        style={styles.avatar}
        hitSlop={4}
      >
        <Text style={styles.avatarText}>{initials}</Text>
      </Pressable>

      <View style={styles.body}>
        <View style={styles.headline}>
          <Text style={styles.name} numberOfLines={1}>
            {post.authorDisplayName}
          </Text>
          <Text style={styles.subtle} numberOfLines={1}>
            {' '}@{post.authorUsername} · {formatRelative(post.createdAt)}
          </Text>
        </View>

        {post.content ? (
          <Text style={styles.content}>{post.content}</Text>
        ) : null}

        {post.imageUrl ? (
          <Image source={{ uri: post.imageUrl }} style={styles.postImage} />
        ) : null}

        {watchId && watch ? (
          <Pressable
            onPress={() => router.push(`/watch/${watch.id}`)}
            style={({ pressed }) => [styles.watchChip, pressed && styles.pressed]}
          >
            {watch.community.communityPhotoUrl ? (
              <Image
                source={{ uri: watch.community.communityPhotoUrl }}
                style={styles.watchThumb}
              />
            ) : (
              <View style={styles.watchThumb} />
            )}
            <View style={styles.watchMeta}>
              <Text style={styles.watchBrand} numberOfLines={1}>
                {watch.brand}
              </Text>
              <Text style={styles.watchModel} numberOfLines={1}>
                {watch.model}
              </Text>
            </View>
            <Icon name="chevron-forward" size={14} color={colors.textMuted} />
          </Pressable>
        ) : null}

        <View style={styles.actions}>
          <Pressable
            onPress={toggle}
            style={({ pressed }) => [styles.actionBtn, pressed && styles.pressed]}
            hitSlop={8}
          >
            <Icon
              name={liked ? 'heart' : 'heart-outline'}
              size={15}
              color={liked ? colors.danger : colors.textMuted}
            />
            {likesCount > 0 ? (
              <Text style={[styles.actionCount, liked && styles.actionCountActive]}>
                {formatCount(likesCount)}
              </Text>
            ) : null}
          </Pressable>

          <Pressable
            onPress={() => setCommentsOpen(true)}
            style={({ pressed }) => [styles.actionBtn, pressed && styles.pressed]}
            hitSlop={8}
          >
            <Icon name="chatbubble-outline" size={14} color={colors.textMuted} />
            {commentsCount > 0 ? (
              <Text style={styles.actionCount}>{formatCount(commentsCount)}</Text>
            ) : null}
          </Pressable>

          {handleDelete ? (
            <Pressable
              onPress={handleDelete}
              style={({ pressed }) => [styles.actionBtn, styles.actionBtnEnd, pressed && styles.pressed]}
              hitSlop={8}
            >
              <Icon name="trash-outline" size={14} color={colors.textMuted} />
            </Pressable>
          ) : null}

          {canModerate ? (
            <Pressable
              onPress={openModerationMenu}
              style={({ pressed }) => [styles.actionBtn, styles.actionBtnEnd, pressed && styles.pressed]}
              hitSlop={8}
              accessibilityLabel="More"
            >
              <Icon name="ellipsis-horizontal" size={16} color={colors.textMuted} />
            </Pressable>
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

const AVATAR_SIZE = 36;

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: spacing.sm,
    paddingHorizontal: spacing.xs,
    paddingVertical: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.borderSubtle,
  },
  avatar: {
    width: AVATAR_SIZE,
    height: AVATAR_SIZE,
    borderRadius: AVATAR_SIZE / 2,
    backgroundColor: colors.goldSubtle,
    borderWidth: 1,
    borderColor: colors.goldBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontFamily: 'Geist_700Bold',
    fontSize: 12,
    color: colors.goldMuted,
    letterSpacing: 0.4,
  },
  body: { flex: 1, gap: 4 },
  headline: { flexDirection: 'row', alignItems: 'center' },
  name: {
    ...typography.bodyStrong,
    fontSize: 14,
    color: colors.textPrimary,
    maxWidth: '55%',
  },
  subtle: {
    ...typography.caption,
    color: colors.textMuted,
    flexShrink: 1,
  },
  content: {
    ...typography.body,
    fontSize: 14,
    color: colors.textPrimary,
    lineHeight: 20,
    marginTop: 2,
  },
  postImage: {
    width: '100%',
    aspectRatio: 16 / 10,
    maxHeight: 260,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceElevated,
    marginTop: spacing.xs,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSubtle,
  },
  watchChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: 'transparent',
    borderRadius: radius.md,
    paddingVertical: 6,
    paddingHorizontal: 8,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.goldBorder,
    marginTop: spacing.xs,
  },
  watchThumb: {
    width: 32,
    height: 32,
    borderRadius: radius.sm,
    backgroundColor: colors.surfaceElevated,
  },
  watchMeta: { flex: 1, gap: 0 },
  watchBrand: {
    fontFamily: 'Geist_600SemiBold',
    fontSize: 9,
    color: colors.goldMuted,
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
  watchModel: {
    fontFamily: 'Geist_600SemiBold',
    fontSize: 14,
    color: colors.textPrimary,
    lineHeight: 18,
  },
  actions: {
    flexDirection: 'row',
    gap: spacing.lg,
    marginTop: spacing.xs,
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  actionBtnEnd: { marginLeft: 'auto' },
  actionCount: {
    ...typography.caption,
    fontSize: 11,
    color: colors.textMuted,
  },
  actionCountActive: { color: colors.danger },
  pressed: { opacity: 0.75 },
});
