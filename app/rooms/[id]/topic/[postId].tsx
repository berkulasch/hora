import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Aperture } from '@/components/Aperture';
import { Icon } from '@/components/Icon';
import { Screen } from '@/components/Screen';
import { HeaderIconButton } from '@/components/ScreenHeader';
import { UserAvatar } from '@/components/ui/UserAvatar';
import { PressableScale } from '@/components/ui/PressableScale';
import { useAuth } from '@/hooks/useAuth';
import { useComments } from '@/hooks/useComments';
import { haptics } from '@/lib/haptics';
import { blockUser } from '@/services/blocks';
import { addComment, deleteComment } from '@/services/comments';
import { reportContent } from '@/services/moderation';
import { fetchRoom, fetchRoomPost } from '@/services/rooms';
import { getUserProfile } from '@/services/user';
import { colors, fonts, radius, spacing, typography } from '@/theme';
import { watchType } from '@/theme/watchType';
import { Comment, GroupPost } from '@/types';

/** Messages from one person within this window read as one run of bubbles. */
const RUN_GAP_MS = 5 * 60 * 1000;

function clock(ms: number): string {
  return new Date(ms).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
}

/**
 * A shared watch as a room topic: the picture opens the conversation, and
 * the room talks about it underneath in a group chat. Messages live in
 * group_post_comments, so they stay members-only and arrive in real time.
 */
export default function RoomTopicScreen() {
  const { id: roomId, postId } = useLocalSearchParams<{ id: string; postId: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const uid = user?.uid ?? '';

  const [post, setPost] = useState<GroupPost | null>(null);
  const [roomName, setRoomName] = useState('');
  const [missing, setMissing] = useState(false);
  const { comments, loading } = useComments(postId, 'room');
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set());
  const messages = hidden.size ? comments.filter((c) => !hidden.has(c.authorId)) : comments;

  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const list = useRef<FlatList<Comment>>(null);

  useEffect(() => {
    if (!postId || !roomId) return;
    let cancelled = false;
    Promise.all([fetchRoomPost(postId), fetchRoom(roomId)])
      .then(([p, room]) => {
        if (cancelled) return;
        if (!p) setMissing(true);
        setPost(p);
        setRoomName(room?.name ?? '');
      })
      .catch(() => !cancelled && setMissing(true));
    return () => {
      cancelled = true;
    };
  }, [postId, roomId]);

  async function send() {
    const text = draft.trim();
    if (!text || !uid || !postId || sending) return;
    setSending(true);
    try {
      const profile = await getUserProfile(uid);
      if (!profile) throw new Error('Profile not found.');
      await addComment(
        postId,
        { authorId: uid, authorUsername: profile.username, authorDisplayName: profile.displayName, content: text },
        'room',
      );
      haptics.tap();
      setDraft('');
      requestAnimationFrame(() => list.current?.scrollToEnd({ animated: true }));
    } catch (e) {
      Alert.alert('Could not send', e instanceof Error ? e.message : 'Try again.');
    } finally {
      setSending(false);
    }
  }

  function openMessageMenu(m: Comment) {
    if (!postId) return;
    if (m.authorId === uid) {
      Alert.alert('Delete this message?', undefined, [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () =>
            void deleteComment(postId, m.id, 'room').catch((e) =>
              Alert.alert('Could not delete', e instanceof Error ? e.message : 'Try again.'),
            ),
        },
      ]);
      return;
    }
    const name = m.authorUsername || m.authorDisplayName;
    Alert.alert(`@${name}`, undefined, [
      {
        text: 'Report message',
        style: 'destructive',
        onPress: async () => {
          try {
            await reportContent({ reporterUid: uid, targetKind: 'comment', targetId: m.id });
            Alert.alert('Thanks — we’ll review.');
          } catch (e) {
            Alert.alert('Could not send report', e instanceof Error ? e.message : 'Try again.');
          }
        },
      },
      {
        text: 'Block user',
        style: 'destructive',
        onPress: async () => {
          try {
            await blockUser(m.authorId);
            setHidden((prev) => new Set(prev).add(m.authorId));
          } catch (e) {
            Alert.alert('Could not block', e instanceof Error ? e.message : 'Try again.');
          }
        },
      },
      { text: 'Cancel', style: 'cancel' },
    ]);
  }

  const shared = post?.shared ?? null;
  const title = shared?.label || 'Topic';
  const canSend = !!draft.trim() && !sending;

  const opener = post ? (
    <View style={styles.opener}>
      {shared ? (
        <PressableScale
          onPress={() => router.push(`/watch/${shared.watchId}`)}
          scaleTo={0.99}
          style={styles.hero}
          accessibilityRole="button"
          accessibilityLabel={`Open ${shared.label}`}
        >
          <Image source={{ uri: shared.photoUrl }} style={styles.heroImage} contentFit="cover" transition={250} />
          <View style={styles.heroFoot}>
            <View style={styles.heroText}>
              <Text style={styles.heroTitle} numberOfLines={1}>
                {shared.label}
              </Text>
              <Text style={styles.heroCredit} numberOfLines={1}>
                {shared.ownerUsername ? `From @${shared.ownerUsername}’s shelf` : 'From the Hora catalog'}
              </Text>
            </View>
            <Text style={styles.heroView}>View watch</Text>
            <Icon name="chevron-forward" size={14} color={colors.goldMuted} />
          </View>
        </PressableScale>
      ) : null}
      <View style={styles.openerMeta}>
        <Icon name="send-outline" size={12} color={colors.goldMuted} />
        <Text style={styles.openerMetaText} numberOfLines={1}>
          {post.authorId === uid ? 'You' : `@${post.authorUsername}`} started this topic
        </Text>
      </View>
      {post.content ? <Text style={styles.openerNote}>{post.content}</Text> : null}
      <View style={styles.rule} />
    </View>
  ) : null;

  return (
    <Screen padded={false}>
      <View style={styles.header}>
        <HeaderIconButton icon="chevron-back" onPress={() => router.back()} size={40} accessibilityLabel="Back" />
        <View style={styles.headerText}>
          <Text style={styles.headerTitle} numberOfLines={1}>
            {title}
          </Text>
          <Text style={styles.headerSub} numberOfLines={1}>
            {roomName ? `Topic in ${roomName}` : 'Topic'}
            {messages.length > 0 ? ` · ${messages.length} ${messages.length === 1 ? 'message' : 'messages'}` : ''}
          </Text>
        </View>
      </View>

      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        {missing ? (
          <View style={styles.center}>
            <Text style={styles.emptyText}>This topic was removed.</Text>
          </View>
        ) : !post ? (
          <View style={styles.center}>
            <Aperture size={28} motion="loading" />
          </View>
        ) : (
          <FlatList<Comment>
            ref={list}
            data={messages}
            keyExtractor={(m) => m.id}
            ListHeaderComponent={opener ?? undefined}
            ListEmptyComponent={
              loading ? undefined : <Text style={styles.emptyText}>No messages yet. Say what you think of it.</Text>
            }
            contentContainerStyle={styles.list}
            keyboardDismissMode="interactive"
            keyboardShouldPersistTaps="handled"
            onContentSizeChange={() => {
              if (messages.length > 0) list.current?.scrollToEnd({ animated: false });
            }}
            renderItem={({ item, index }) => {
              const prev = messages[index - 1];
              const next = messages[index + 1];
              const startsRun =
                !prev || prev.authorId !== item.authorId || item.createdAt - prev.createdAt > RUN_GAP_MS;
              const endsRun =
                !next || next.authorId !== item.authorId || next.createdAt - item.createdAt > RUN_GAP_MS;
              const mine = item.authorId === uid;
              return (
                <View style={[styles.msgRow, mine && styles.msgRowMine, startsRun && styles.runStart]}>
                  {!mine ? (
                    <View style={styles.avatarSlot}>
                      {endsRun ? <UserAvatar uid={item.authorId} name={item.authorDisplayName || item.authorUsername} size={28} /> : null}
                    </View>
                  ) : null}
                  <View style={[styles.msgCol, mine && styles.msgColMine]}>
                    {startsRun && !mine ? (
                      <Text style={styles.msgName} numberOfLines={1}>
                        {item.authorDisplayName || `@${item.authorUsername}`}
                      </Text>
                    ) : null}
                    <PressableScale
                      onLongPress={() => openMessageMenu(item)}
                      scaleTo={0.98}
                      style={[styles.bubble, mine ? styles.bubbleMine : styles.bubbleTheirs]}
                      accessibilityLabel={`${mine ? 'You' : item.authorDisplayName}: ${item.content}`}
                      accessibilityHint="Long-press for options"
                    >
                      <Text style={styles.bubbleText}>{item.content}</Text>
                    </PressableScale>
                    {endsRun ? <Text style={[styles.time, mine && styles.timeMine]}>{clock(item.createdAt)}</Text> : null}
                  </View>
                </View>
              );
            }}
          />
        )}

        <View style={[styles.composer, { paddingBottom: Math.max(insets.bottom, spacing.md) }]}>
          <TextInput
            value={draft}
            onChangeText={setDraft}
            placeholder={roomName ? `Message ${roomName}` : 'Message'}
            placeholderTextColor={colors.textMuted}
            selectionColor={colors.gold}
            multiline
            maxLength={500}
            style={styles.input}
            editable={!missing}
            accessibilityLabel="Message"
          />
          <PressableScale
            onPress={() => void send()}
            disabled={!canSend}
            scaleTo={0.9}
            style={[styles.sendBtn, !canSend && styles.sendBtnOff]}
            accessibilityRole="button"
            accessibilityLabel="Send message"
          >
            {sending ? (
              <ActivityIndicator size="small" color={colors.textInverse} />
            ) : (
              <Icon name="send" size={18} color={canSend ? colors.textInverse : colors.textMuted} />
            )}
          </PressableScale>
        </View>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  headerText: { flex: 1 },
  headerTitle: { fontFamily: fonts.displaySemiBold, fontSize: 24, lineHeight: 28, color: colors.textPrimary },
  headerSub: { ...typography.caption, color: colors.textMuted },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  list: { paddingHorizontal: spacing.lg, paddingBottom: spacing.lg },

  opener: { paddingTop: spacing.lg },
  hero: {
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.goldBorder,
    backgroundColor: colors.surface,
    overflow: 'hidden',
  },
  heroImage: { width: '100%', aspectRatio: 4 / 3, backgroundColor: colors.surfaceElevated },
  heroFoot: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
  },
  heroText: { flex: 1 },
  heroTitle: { ...watchType.sm.model, fontSize: 17, lineHeight: 22 },
  heroCredit: { ...typography.caption, color: colors.goldLight },
  heroView: { ...typography.caption, color: colors.goldMuted },
  openerMeta: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: spacing.md },
  openerMetaText: { ...typography.caption, color: colors.goldMuted },
  openerNote: { ...typography.body, color: colors.textPrimary, marginTop: spacing.xs },
  rule: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.border,
    marginTop: spacing.lg,
    marginBottom: spacing.sm,
  },
  emptyText: { ...typography.body, color: colors.textMuted, textAlign: 'center', marginTop: spacing.lg },

  msgRow: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm, marginTop: 3 },
  msgRowMine: { justifyContent: 'flex-end' },
  runStart: { marginTop: spacing.md },
  avatarSlot: { width: 28 },
  msgCol: { maxWidth: '78%', alignItems: 'flex-start' },
  msgColMine: { alignItems: 'flex-end' },
  msgName: { ...typography.caption, color: colors.goldLight, marginBottom: 3, marginLeft: 4 },
  bubble: { paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: 18 },
  bubbleTheirs: {
    backgroundColor: colors.surfaceElevated,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    borderBottomLeftRadius: 6,
  },
  bubbleMine: {
    backgroundColor: colors.goldSubtle,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.goldBorder,
    borderBottomRightRadius: 6,
  },
  bubbleText: { ...typography.body, color: colors.textPrimary, lineHeight: 21 },
  time: { ...typography.caption, fontSize: 11, color: colors.textMuted, marginTop: 3, marginLeft: 4 },
  timeMine: { marginLeft: 0, marginRight: 4 },

  composer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    backgroundColor: colors.bg,
  },
  input: {
    ...typography.body,
    flex: 1,
    color: colors.textPrimary,
    minHeight: 44,
    maxHeight: 120,
    paddingHorizontal: spacing.md,
    paddingTop: 11,
    paddingBottom: 11,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  sendBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.gold,
  },
  sendBtnOff: { backgroundColor: colors.surfaceElevated },
});
