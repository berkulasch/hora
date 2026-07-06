import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Image, Pressable, Share, StyleSheet, Text, View } from 'react-native';
import { GroupCommentsModal } from '@/components/GroupCommentsModal';
import { useGroupLikes } from '@/hooks/useGroupLikes';
import { colors, radius, spacing, typography } from '@/theme';
import { GroupPost } from '@/types';

type Props = {
  post: GroupPost;
  currentUserId: string;
  pinned?: boolean;
  groupName?: string;
  onOpenMenu?: () => void;
  onPressGroup?: () => void;
};

function initialsFor(name: string): string {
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

export function GroupPostCard({ post, currentUserId, pinned, groupName, onOpenMenu, onPressGroup }: Props) {
  const [commentsOpen, setCommentsOpen] = useState(false);
  const { liked, likesCount, toggle } = useGroupLikes(
    post.groupId,
    post.id,
    currentUserId,
    post.likesCount ?? 0,
  );

  return (
    <View style={[styles.card, pinned && styles.pinnedCard]}>
      {pinned && (
        <View style={styles.pinnedBadge}>
          <Ionicons name="pin" size={12} color={colors.gold} />
          <Text style={styles.pinnedText}>Pinned</Text>
        </View>
      )}
      {groupName ? (
        <Pressable onPress={onPressGroup} disabled={!onPressGroup} hitSlop={4}>
          <Text style={styles.groupName} numberOfLines={1}>
            {groupName}
          </Text>
        </Pressable>
      ) : null}
      <View style={styles.header}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{initialsFor(post.authorDisplayName)}</Text>
        </View>
        <View style={styles.meta}>
          <Text style={styles.name} numberOfLines={1}>
            {post.authorDisplayName}
          </Text>
          <Text style={styles.handle} numberOfLines={1}>
            @{post.authorUsername} · {formatRelative(post.createdAt)}
          </Text>
        </View>
        {onOpenMenu && (
          <Pressable onPress={onOpenMenu} hitSlop={8} style={styles.menuBtn}>
            <Ionicons name="ellipsis-horizontal" size={18} color={colors.textMuted} />
          </Pressable>
        )}
      </View>

      <Text style={styles.content}>{post.content}</Text>

      {post.imageUrl && <Image source={{ uri: post.imageUrl }} style={styles.image} />}

      <View style={styles.actionsRow}>
        <Pressable
          onPress={toggle}
          style={({ pressed }) => [styles.actionBtn, pressed && styles.pressed]}
          hitSlop={8}
        >
          <Ionicons
            name={liked ? 'heart' : 'heart-outline'}
            size={20}
            color={liked ? colors.danger : colors.textMuted}
          />
          {likesCount > 0 && <Text style={styles.actionCount}>{likesCount}</Text>}
        </Pressable>
        <Pressable
          onPress={() => setCommentsOpen(true)}
          style={({ pressed }) => [styles.actionBtn, pressed && styles.pressed]}
          hitSlop={8}
        >
          <Ionicons name="chatbubble-outline" size={19} color={colors.textMuted} />
          {(post.commentsCount ?? 0) > 0 && (
            <Text style={styles.actionCount}>{post.commentsCount}</Text>
          )}
        </Pressable>
        <Pressable
          onPress={() => Share.share({ message: post.content })}
          style={({ pressed }) => [styles.actionBtn, pressed && styles.pressed]}
          hitSlop={8}
        >
          <Ionicons name="share-outline" size={19} color={colors.textMuted} />
        </Pressable>
      </View>

      <GroupCommentsModal
        visible={commentsOpen}
        groupId={post.groupId}
        postId={post.id}
        currentUserId={currentUserId}
        onClose={() => setCommentsOpen(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.md,
  },
  pinnedCard: { borderColor: colors.gold },
  pinnedBadge: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  pinnedText: { ...typography.micro, color: colors.gold, fontWeight: '700' },
  groupName: {
    ...typography.micro,
    color: colors.gold,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.gold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { ...typography.caption, color: colors.gold, fontWeight: '700' },
  meta: { flex: 1, gap: 2 },
  name: { ...typography.bodyStrong, color: colors.textPrimary },
  handle: { ...typography.caption, color: colors.textMuted },
  menuBtn: { padding: spacing.xs },
  content: { ...typography.body, color: colors.textSecondary, lineHeight: 22 },
  image: {
    width: '100%',
    aspectRatio: 4 / 3,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceElevated,
  },
  pressed: { opacity: 0.85 },
  actionsRow: { flexDirection: 'row', gap: spacing.lg },
  actionBtn: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  actionCount: { ...typography.caption, color: colors.textMuted },
});
