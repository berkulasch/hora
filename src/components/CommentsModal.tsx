import { useState } from 'react';
import {
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useComments } from '@/hooks/useComments';
import { Aperture } from '@/components/Aperture';
import { EmptyState } from '@/components/EmptyState';
import { Icon } from '@/components/Icon';
import { HeaderIconButton } from '@/components/ScreenHeader';
import { UserAvatar } from '@/components/ui/UserAvatar';
import { FadeInView } from '@/components/ui/FadeInView';
import { PressableScale } from '@/components/ui/PressableScale';
import { blockUser } from '@/services/blocks';
import { addComment, deleteComment } from '@/services/comments';
import { PostKind } from '@/services/likes';
import { reportContent } from '@/services/moderation';
import { getUserProfile } from '@/services/user';
import { colors, radius, spacing, typography } from '@/theme';
import { Comment } from '@/types';

type Props = {
  visible: boolean;
  postId: string;
  currentUserId: string;
  onClose: () => void;
  /** 'room' targets private room posts; defaults to home-feed posts. */
  kind?: PostKind;
};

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

export function CommentsModal({ visible, postId, currentUserId, onClose, kind = 'post' }: Props) {
  const { comments, loading } = useComments(visible ? postId : undefined, kind);
  const [content, setContent] = useState('');
  const [posting, setPosting] = useState(false);
  // Errors render inline: a toast would sit beneath this modal.
  const [error, setError] = useState<string | null>(null);
  const [focused, setFocused] = useState(false);
  // The database hides a blocked user's comments on the next fetch; drop them
  // from this open sheet right away.
  const [blockedAuthors, setBlockedAuthors] = useState<ReadonlySet<string>>(new Set());
  const visibleComments = blockedAuthors.size
    ? comments.filter((c) => !blockedAuthors.has(c.authorId))
    : comments;

  // Clear the draft when the modal closes (adjusted during render rather than
  // in an effect).
  const [wasVisible, setWasVisible] = useState(visible);
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (!visible) {
      setContent('');
      setError(null);
    }
  }

  async function handleSend() {
    const trimmed = content.trim();
    if (!trimmed) return;
    setPosting(true);
    setError(null);
    try {
      const profile = await getUserProfile(currentUserId);
      if (!profile) throw new Error('Profile not found.');
      await addComment(postId, {
        authorId: currentUserId,
        authorUsername: profile.username,
        authorDisplayName: profile.displayName,
        content: trimmed,
      }, kind);
      setContent('');
    } catch (e) {
      setError(`Could not comment. ${e instanceof Error ? e.message : 'Try again.'}`);
    } finally {
      setPosting(false);
    }
  }

  async function handleDelete(commentId: string) {
    setError(null);
    try {
      await deleteComment(postId, commentId, kind);
    } catch (e) {
      setError(`Could not delete comment. ${e instanceof Error ? e.message : 'Try again.'}`);
    }
  }

  function report(comment: Comment) {
    Alert.alert('Report this comment?', 'A reviewer will look at it within 24 hours.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Report',
        style: 'destructive',
        onPress: async () => {
          try {
            await reportContent({ reporterUid: currentUserId, targetKind: 'comment', targetId: comment.id });
            Alert.alert('Thanks — we’ll review.');
          } catch (e) {
            Alert.alert('Could not send report', e instanceof Error ? e.message : 'Try again.');
          }
        },
      },
    ]);
  }

  function block(comment: Comment) {
    const name = comment.authorUsername || comment.authorDisplayName;
    Alert.alert(
      `Block @${name}?`,
      'You won’t see each other’s posts, comments, reviews or photos, and you’ll unfollow each other. They won’t be notified.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Block',
          style: 'destructive',
          onPress: async () => {
            try {
              await blockUser(comment.authorId);
              setBlockedAuthors((prev) => new Set(prev).add(comment.authorId));
              Alert.alert('Blocked', `You can unblock @${name} from their profile or in Settings.`);
            } catch (e) {
              Alert.alert('Could not block', e instanceof Error ? e.message : 'Try again.');
            }
          },
        },
      ],
    );
  }

  function openMenu(comment: Comment) {
    Alert.alert('Comment', undefined, [
      { text: 'Report comment', style: 'destructive', onPress: () => report(comment) },
      { text: 'Block user', style: 'destructive', onPress: () => block(comment) },
      { text: 'Cancel', style: 'cancel' },
    ]);
  }

  const canSend = !!content.trim() && !posting;

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={styles.wrap}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.header}>
          <View style={styles.headerText}>
            <Text style={styles.title}>Comments</Text>
            {visibleComments.length > 0 ? (
              <Text style={styles.count}>
                {visibleComments.length} {visibleComments.length === 1 ? 'reply' : 'replies'}
              </Text>
            ) : null}
          </View>
          <HeaderIconButton icon="close" onPress={onClose} size={38} accessibilityLabel="Close comments" />
        </View>

        <FlatList<Comment>
          data={visibleComments}
          keyExtractor={(c) => c.id}
          contentContainerStyle={styles.list}
          keyboardDismissMode="interactive"
          keyboardShouldPersistTaps="handled"
          renderItem={({ item, index }) => (
            <FadeInView index={index} style={styles.row}>
              <UserAvatar uid={item.authorId} name={item.authorDisplayName} size={36} />
              <View style={styles.meta}>
                <View style={styles.nameLine}>
                  <Text style={styles.name} numberOfLines={1}>
                    {item.authorDisplayName}
                  </Text>
                  <Text style={styles.time}>{formatRelative(item.createdAt)}</Text>
                </View>
                <Text style={styles.content}>{item.content}</Text>
              </View>
              {item.authorId === currentUserId ? (
                <PressableScale
                  onPress={() => handleDelete(item.id)}
                  hitSlop={8}
                  scaleTo={0.9}
                  style={styles.deleteBtn}
                  accessibilityRole="button"
                  accessibilityLabel="Delete comment"
                >
                  <Icon name="trash-outline" size={14} color={colors.textMuted} />
                </PressableScale>
              ) : (
                <PressableScale
                  onPress={() => openMenu(item)}
                  hitSlop={8}
                  scaleTo={0.9}
                  style={styles.deleteBtn}
                  accessibilityRole="button"
                  accessibilityLabel="Comment options"
                >
                  <Icon name="ellipsis-horizontal" size={14} color={colors.textMuted} />
                </PressableScale>
              )}
            </FadeInView>
          )}
          ListEmptyComponent={
            loading ? (
              <View style={styles.loading}>
                <Aperture size={32} motion="loading" />
              </View>
            ) : (
              <EmptyState
                icon="chatbubble-outline"
                title="No comments yet"
                description="Write the first one."
              />
            )
          }
        />

        {error ? (
          <Animated.View entering={FadeInDown.duration(200)} style={styles.errorRow}>
            <Icon name="alert-circle-outline" size={15} color={colors.danger} />
            <Text style={styles.errorText}>{error}</Text>
          </Animated.View>
        ) : null}

        <View style={styles.inputRow}>
          <TextInput
            placeholder="Add a comment…"
            placeholderTextColor={colors.textMuted}
            selectionColor={colors.gold}
            value={content}
            onChangeText={setContent}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            style={[styles.input, focused && styles.inputFocused]}
            multiline
            maxLength={500}
          />
          <PressableScale
            onPress={handleSend}
            disabled={!canSend}
            scaleTo={0.9}
            haptic="press"
            style={[styles.sendBtn, !canSend && styles.sendBtnDisabled]}
            accessibilityRole="button"
            accessibilityLabel="Post comment"
            accessibilityState={{ disabled: !canSend, busy: posting }}
          >
            {posting ? (
              <Aperture size={18} motion="loading" />
            ) : (
              <Icon name="send" size={18} color={canSend ? colors.textInverse : colors.textMuted} />
            )}
          </PressableScale>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: colors.bgElevated },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.xl,
    paddingBottom: spacing.lg,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.hairlineGold,
  },
  headerText: { flex: 1, gap: 2 },
  count: { ...typography.caption, color: colors.textMuted },
  title: { ...typography.title, color: colors.textPrimary },
  list: { paddingHorizontal: spacing.xl, paddingVertical: spacing.lg, gap: spacing.lg, flexGrow: 1 },
  row: { flexDirection: 'row', gap: spacing.md },
  meta: { flex: 1, gap: 2 },
  nameLine: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm },
  name: { ...typography.bodyStrong, flexShrink: 1, color: colors.textPrimary },
  time: { ...typography.caption, fontSize: 12, color: colors.textMuted },
  content: { ...typography.body, color: colors.textSecondary },
  deleteBtn: {
    width: 28,
    height: 28,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'flex-start',
  },
  loading: { paddingTop: spacing.xxl, alignItems: 'center' },
  errorRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    paddingHorizontal: spacing.xl,
    paddingBottom: spacing.sm,
  },
  errorText: { ...typography.caption, color: colors.danger, flex: 1 },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    backgroundColor: colors.bgElevated,
  },
  input: {
    flex: 1,
    ...typography.body,
    color: colors.textPrimary,
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    borderRadius: radius.xl,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm + 2,
    paddingBottom: spacing.sm + 2,
    minHeight: 44,
    maxHeight: 110,
  },
  inputFocused: { borderColor: colors.goldBorder },
  sendBtn: {
    width: 44,
    height: 44,
    borderRadius: radius.pill,
    backgroundColor: colors.gold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendBtnDisabled: {
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
});
