import { useEffect, useState } from 'react';
import {
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useComments } from '@/hooks/useComments';
import { Icon } from '@/components/Icon';
import { addComment, deleteComment } from '@/services/comments';
import { PostKind } from '@/services/likes';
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

export function CommentsModal({ visible, postId, currentUserId, onClose, kind = 'post' }: Props) {
  const { comments, loading } = useComments(visible ? postId : undefined, kind);
  const [content, setContent] = useState('');
  const [posting, setPosting] = useState(false);

  useEffect(() => {
    if (!visible) setContent('');
  }, [visible]);

  async function handleSend() {
    const trimmed = content.trim();
    if (!trimmed) return;
    setPosting(true);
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
      Alert.alert('Could not comment', e instanceof Error ? e.message : 'Try again.');
    } finally {
      setPosting(false);
    }
  }

  async function handleDelete(commentId: string) {
    try {
      await deleteComment(postId, commentId, kind);
    } catch (e) {
      Alert.alert('Could not delete comment', e instanceof Error ? e.message : 'Try again.');
    }
  }

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet">
      <KeyboardAvoidingView
        style={styles.wrap}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.header}>
          <Pressable onPress={onClose} hitSlop={8}>
            <Text style={styles.cancel}>Close</Text>
          </Pressable>
          <Text style={styles.title}>Comments</Text>
          <View style={{ width: 52 }} />
        </View>

        <FlatList<Comment>
          data={comments}
          keyExtractor={(c) => c.id}
          contentContainerStyle={styles.list}
          renderItem={({ item }) => (
            <View style={styles.row}>
              <View style={styles.avatar}>
                <Text style={styles.avatarText}>{initialsFor(item.authorDisplayName)}</Text>
              </View>
              <View style={styles.meta}>
                <Text style={styles.name} numberOfLines={1}>
                  {item.authorDisplayName}{' '}
                  <Text style={styles.time}>{formatRelative(item.createdAt)}</Text>
                </Text>
                <Text style={styles.content}>{item.content}</Text>
              </View>
              {item.authorId === currentUserId ? (
                <Pressable
                  onPress={() => handleDelete(item.id)}
                  hitSlop={8}
                  style={({ pressed }) => [styles.deleteBtn, pressed && { opacity: 0.6 }]}
                >
                  <Icon name="trash-outline" size={14} color={colors.textMuted} />
                </Pressable>
              ) : null}
            </View>
          )}
          ListEmptyComponent={
            !loading ? (
              <View style={styles.empty}>
                <Text style={styles.emptyText}>No comments yet. Be the first.</Text>
              </View>
            ) : null
          }
        />

        <View style={styles.inputRow}>
          <TextInput
            placeholder="Add a comment..."
            placeholderTextColor={colors.textMuted}
            value={content}
            onChangeText={setContent}
            style={styles.input}
            multiline
            maxLength={500}
          />
          <Pressable
            onPress={handleSend}
            disabled={!content.trim() || posting}
            style={({ pressed }) => [
              styles.sendBtn,
              (!content.trim() || posting) && styles.sendBtnDisabled,
              pressed && styles.pressed,
            ]}
          >
            <Text style={styles.sendText}>Post</Text>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: colors.bg },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  cancel: { ...typography.body, color: colors.textMuted, width: 52 },
  title: { ...typography.heading, color: colors.textPrimary },
  list: { padding: spacing.lg, gap: spacing.md, flexGrow: 1 },
  row: { flexDirection: 'row', gap: spacing.md },
  avatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.gold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { ...typography.micro, color: colors.gold, fontWeight: '700' },
  deleteBtn: { padding: 4, alignSelf: 'flex-start' },
  meta: { flex: 1, gap: 2 },
  name: { ...typography.bodyStrong, color: colors.textPrimary },
  time: { ...typography.caption, color: colors.textMuted, fontWeight: '400' },
  content: { ...typography.body, color: colors.textSecondary },
  empty: { alignItems: 'center', paddingTop: spacing.xxl },
  emptyText: { ...typography.caption, color: colors.textMuted },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: spacing.sm,
    padding: spacing.lg,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  input: {
    flex: 1,
    ...typography.body,
    color: colors.textPrimary,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    maxHeight: 100,
  },
  sendBtn: {
    backgroundColor: colors.gold,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm + 2,
  },
  sendBtnDisabled: { opacity: 0.5 },
  sendText: { ...typography.bodyStrong, color: colors.textInverse },
  pressed: { opacity: 0.85 },
});
