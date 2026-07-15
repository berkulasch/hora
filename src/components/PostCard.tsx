import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Image, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { CommentsModal } from '@/components/CommentsModal';
import { ConfirmSheet, MessageSheet } from '@/components/ConfirmSheet';
import { useLikes } from '@/hooks/useLikes';
import { deletePost } from '@/services/social';
import { deletePhoto, postPhotoPath } from '@/services/storage';
import { fetchWatchesByIds } from '@/services/watches';
import { colors, radius, shadows, spacing, typography } from '@/theme';
import { SocialPost, Watch } from '@/types';
import { formatUsd } from '@/utils/format';

type Props = {
  post: SocialPost;
  currentUserId: string;
  onDeleted?: () => void;
};

export function PostCard({ post, currentUserId, onDeleted }: Props) {
  const router = useRouter();
  const [watch, setWatch] = useState<Watch | null>(null);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const { liked, likesCount, toggle } = useLikes(post.id, currentUserId, post.likesCount ?? 0);
  const isOwner = post.authorId === currentUserId;

  async function handleDeleteConfirmed() {
    setDeleteConfirmOpen(false);
    setDeleting(true);
    try {
      await deletePost(post.id);
      if (post.imageUrl) {
        await deletePhoto(postPhotoPath(post.authorId, post.id));
      }
      onDeleted?.();
    } catch (e) {
      setErrorMessage(e instanceof Error ? e.message : 'Could not delete this post.');
    } finally {
      setDeleting(false);
    }
  }

  useEffect(() => {
    if (!post.watchId) return;
    let cancelled = false;
    fetchWatchesByIds([post.watchId]).then((list) => {
      if (!cancelled && list[0]) setWatch(list[0]);
    });
    return () => {
      cancelled = true;
    };
  }, [post.watchId]);

  const initials = post.authorDisplayName
    .split(/\s|@|_/)
    .map((p) => p[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase();

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{initials || 'W'}</Text>
        </View>
        <View style={styles.meta}>
          <Text style={styles.name} numberOfLines={1}>
            {post.authorDisplayName}
          </Text>
          <Text style={styles.handle} numberOfLines={1}>
            @{post.authorUsername} · {formatRelative(post.createdAt)}
          </Text>
        </View>
        {isOwner && (
          <Pressable
            onPress={() => setMenuOpen(true)}
            hitSlop={8}
            style={({ pressed }) => [styles.menuBtn, pressed && styles.pressed]}
          >
            <Ionicons name="ellipsis-horizontal" size={18} color={colors.textMuted} />
          </Pressable>
        )}
      </View>

      <Text style={styles.content}>{post.content}</Text>

      {post.imageUrl && (
        <Image source={{ uri: post.imageUrl }} style={styles.postImage} />
      )}

      {post.watchId && watch ? (
        <Pressable
          onPress={() => router.push(`/watch/${watch.id}`)}
          style={({ pressed }) => [styles.watchPreview, pressed && styles.pressed]}
        >
          {watch.community.communityPhotoUrl ? (
            <Image source={{ uri: watch.community.communityPhotoUrl }} style={styles.watchImage} />
          ) : (
            <View style={styles.watchImage} />
          )}
          <View style={styles.watchMeta}>
            <Text style={styles.watchBrand}>{watch.brand}</Text>
            <Text style={styles.watchModel} numberOfLines={1}>
              {watch.model}
            </Text>
            <Text style={styles.watchPrice}>{formatUsd(watch.price.marketPriceUsd)}</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
        </Pressable>
      ) : null}

      <View style={styles.actionsRow}>
        <Pressable
          onPress={toggle}
          style={({ pressed }) => [styles.actionBtn, liked && styles.actionBtnActive, pressed && styles.pressed]}
          hitSlop={8}
        >
          <Ionicons
            name={liked ? 'heart' : 'heart-outline'}
            size={18}
            color={liked ? colors.danger : colors.textMuted}
          />
          {likesCount > 0 && <Text style={[styles.actionCount, liked && styles.actionCountActive]}>{likesCount}</Text>}
        </Pressable>
        <Pressable
          onPress={() => setCommentsOpen(true)}
          style={({ pressed }) => [styles.actionBtn, pressed && styles.pressed]}
          hitSlop={8}
        >
          <Ionicons name="chatbubble-outline" size={17} color={colors.textMuted} />
          {(post.commentsCount ?? 0) > 0 && (
            <Text style={styles.actionCount}>{post.commentsCount}</Text>
          )}
        </Pressable>
      </View>

      <CommentsModal
        visible={commentsOpen}
        postId={post.id}
        currentUserId={currentUserId}
        onClose={() => setCommentsOpen(false)}
      />

      {isOwner && (
        <>
          <Modal
            visible={menuOpen}
            transparent
            animationType="slide"
            onRequestClose={() => setMenuOpen(false)}
          >
            <View style={sheet.overlay}>
              <Pressable style={{ flex: 1 }} onPress={() => setMenuOpen(false)} />
              <View style={sheet.panel}>
                <View style={sheet.handle} />
                <MenuAction
                  icon="trash-outline"
                  label="Delete Post"
                  destructive
                  onPress={() => {
                    setMenuOpen(false);
                    setDeleteConfirmOpen(true);
                  }}
                />
                <MenuAction icon="close-outline" label="Cancel" onPress={() => setMenuOpen(false)} />
              </View>
            </View>
          </Modal>

          <ConfirmSheet
            visible={deleteConfirmOpen}
            title="Delete post?"
            message="Are you sure you want to delete this post? This action cannot be undone."
            confirmLabel={deleting ? 'Deleting…' : 'Delete'}
            destructive
            onConfirm={handleDeleteConfirmed}
            onCancel={() => setDeleteConfirmOpen(false)}
          />

          <MessageSheet
            visible={errorMessage != null}
            title="Something went wrong"
            message={errorMessage ?? undefined}
            onClose={() => setErrorMessage(null)}
          />
        </>
      )}
    </View>
  );
}

function MenuAction({
  icon,
  label,
  destructive = false,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  destructive?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [sheet.menuAction, pressed && { opacity: 0.75 }]}>
      <Ionicons name={icon} size={20} color={destructive ? colors.danger : colors.textPrimary} />
      <Text style={[sheet.menuActionText, destructive && sheet.menuActionDestructive]}>{label}</Text>
    </Pressable>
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
  return new Date(ms).toLocaleDateString();
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    borderLeftWidth: 3,
    borderLeftColor: colors.goldMuted,
    padding: spacing.lg,
    gap: spacing.md,
    ...shadows.sm,
  },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: colors.goldSubtle,
    borderWidth: 1,
    borderColor: colors.goldMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { ...typography.captionStrong, color: colors.gold },
  meta: { flex: 1, gap: 2 },
  name: { ...typography.bodyStrong, color: colors.textPrimary },
  handle: { ...typography.caption, color: colors.textMuted },
  menuBtn: { padding: spacing.xs },
  content: { ...typography.body, color: colors.textSecondary, lineHeight: 23 },
  postImage: {
    width: '100%',
    aspectRatio: 4 / 3,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceElevated,
  },
  watchPreview: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.goldWash,
    borderRadius: radius.md,
    padding: spacing.sm + 2,
    borderWidth: 1,
    borderColor: colors.goldBorder,
  },
  pressed: { opacity: 0.85 },
  watchImage: { width: 56, height: 56, borderRadius: radius.sm, backgroundColor: colors.surfaceElevated },
  watchMeta: { flex: 1, gap: 2 },
  watchBrand: { ...typography.micro, color: colors.gold, textTransform: 'uppercase' },
  watchModel: { ...typography.bodyStrong, color: colors.textPrimary },
  watchPrice: { ...typography.caption, color: colors.goldMuted },
  actionsRow: {
    flexDirection: 'row',
    gap: spacing.md,
    paddingTop: spacing.xs,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.borderSubtle,
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radius.pill,
  },
  actionBtnActive: { backgroundColor: colors.dangerSubtle },
  actionCount: { ...typography.caption, color: colors.textMuted },
  actionCountActive: { color: colors.danger },
});

const sheet = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'flex-end' },
  panel: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    paddingTop: spacing.sm,
    paddingBottom: spacing.xxxl,
    paddingHorizontal: spacing.lg,
  },
  handle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.border,
    alignSelf: 'center',
    marginBottom: spacing.lg,
  },
  menuAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  menuActionText: { ...typography.body, color: colors.textPrimary, flex: 1 },
  menuActionDestructive: { color: colors.danger },
});
