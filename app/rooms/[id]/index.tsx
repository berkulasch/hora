import * as Clipboard from 'expo-clipboard';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  FlatList,
  Modal,
  Pressable,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Icon, IconName } from '@/components/Icon';
import { ConfirmSheet } from '@/components/ConfirmSheet';
import { EmptyState } from '@/components/EmptyState';
import { PostCard } from '@/components/PostCard';
import { PrimaryButton } from '@/components/PrimaryButton';
import { Screen } from '@/components/Screen';
import { Skeleton } from '@/components/Skeleton';
import { useAuth } from '@/hooks/useAuth';
import { useRoomPosts } from '@/hooks/useRoomPosts';
import {
  createRoomPost,
  deleteRoom,
  deleteRoomPost,
  fetchRoom,
  regenerateRoomCode,
  removeRoomMember,
} from '@/services/rooms';
import { getUserProfile } from '@/services/user';
import { listenTable } from '@/lib/supabaseRealtime';
import { colors, radius, spacing, typography } from '@/theme';
import { Group } from '@/types';

const POST_LIMIT = 500;

export default function RoomScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { user } = useAuth();
  const [room, setRoom] = useState<Group | null>(null);
  const [roomLoading, setRoomLoading] = useState(true);
  const { posts, loading: postsLoading } = useRoomPosts(id);
  const [composeOpen, setComposeOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [content, setContent] = useState('');
  const [posting, setPosting] = useState(false);
  const [confirm, setConfirm] = useState<'leave' | 'delete' | { postId: string } | null>(null);

  // Re-fetch the room whenever its row changes (counts, regenerated code,
  // deletion). Also on focus: a member who was removed can no longer read the
  // row, so realtime never tells them; the refetch returns null instead.
  const [epoch, setEpoch] = useState(0);
  useFocusEffect(
    useCallback(() => {
      setEpoch((n) => n + 1);
    }, []),
  );
  useEffect(() => {
    if (!id) return;
    return listenTable({
      table: 'groups',
      filter: `id=eq.${id}`,
      fetch: () => fetchRoom(id),
      onData: setRoom,
      onLoading: setRoomLoading,
      fallback: null,
    });
  }, [id, epoch]);

  const isCreator = room != null && room.creatorId === user?.uid;

  async function handlePost() {
    if (!user || !id) return;
    const trimmed = content.trim();
    if (!trimmed) return;
    setPosting(true);
    try {
      const profile = await getUserProfile(user.uid);
      if (!profile) throw new Error('Profile not found.');
      await createRoomPost(id, {
        authorId: user.uid,
        authorUsername: profile.username,
        authorDisplayName: profile.displayName,
        content: trimmed,
      });
      setContent('');
      setComposeOpen(false);
    } catch (e) {
      Alert.alert('Could not post', e instanceof Error ? e.message : 'Try again.');
    } finally {
      setPosting(false);
    }
  }

  async function handleShareCode() {
    if (!room) return;
    setMenuOpen(false);
    try {
      await Share.share({
        message: `Join my room "${room.name}" on WristShelf with code ${room.inviteCode}`,
      });
    } catch {
      // User dismissed the share sheet.
    }
  }

  async function handleCopyCode() {
    if (!room) return;
    await Clipboard.setStringAsync(room.inviteCode);
    setMenuOpen(false);
    Alert.alert('Copied', `Invite code ${room.inviteCode} copied to clipboard.`);
  }

  async function handleRegenerate() {
    if (!room) return;
    setMenuOpen(false);
    try {
      const code = await regenerateRoomCode(room.id);
      setRoom({ ...room, inviteCode: code });
      Alert.alert('New code', `The old code no longer works. New code: ${code}`);
    } catch (e) {
      Alert.alert('Could not regenerate', e instanceof Error ? e.message : 'Try again.');
    }
  }

  async function handleConfirm() {
    const action = confirm;
    setConfirm(null);
    if (!action || !room || !user) return;
    try {
      if (action === 'leave') {
        await removeRoomMember(room.id, user.uid);
        router.back();
      } else if (action === 'delete') {
        await deleteRoom(room.id);
        router.back();
      } else {
        await deleteRoomPost(action.postId);
      }
    } catch (e) {
      Alert.alert('Something went wrong', e instanceof Error ? e.message : 'Try again.');
    }
  }

  if (!roomLoading && !room) {
    return (
      <Screen>
        <Header title="Room" onBack={() => router.back()} />
        <EmptyState
          icon="lock-closed-outline"
          title="This room isn't available"
          description="It may have been deleted, or you're no longer a member."
        />
      </Screen>
    );
  }

  const remaining = POST_LIMIT - content.length;

  return (
    <Screen padded={false}>
      <Header
        title={room?.name ?? 'Room'}
        subtitle={
          room ? `${room.memberCount} member${room.memberCount === 1 ? '' : 's'} · invite only` : undefined
        }
        onBack={() => router.back()}
        onMenu={() => setMenuOpen(true)}
        onCompose={() => setComposeOpen(true)}
      />

      {roomLoading || postsLoading ? (
        <View style={styles.skeletonWrap}>
          <Skeleton height={100} />
          <Skeleton height={100} />
        </View>
      ) : (
        <FlatList
          data={posts}
          keyExtractor={(p) => p.id}
          contentContainerStyle={styles.list}
          renderItem={({ item }) => (
            <PostCard
              post={item}
              currentUserId={user?.uid ?? ''}
              kind="room"
              onDelete={
                item.authorId === user?.uid || isCreator
                  ? () => setConfirm({ postId: item.id })
                  : undefined
              }
            />
          )}
          ListEmptyComponent={
            <View style={styles.empty}>
              <EmptyState
                icon="chatbubbles-outline"
                title="Quiet in here"
                description={
                  isCreator
                    ? 'Share the invite code to bring people in, then start the conversation.'
                    : 'Be the first to say something.'
                }
              />
              <View style={styles.emptyActions}>
                {isCreator ? (
                  <PrimaryButton label="Share invite code" onPress={handleShareCode} variant="secondary" />
                ) : null}
                <PrimaryButton label="Write a post" onPress={() => setComposeOpen(true)} />
              </View>
            </View>
          }
        />
      )}

      {/* Room menu */}
      <Modal visible={menuOpen} transparent animationType="fade" onRequestClose={() => setMenuOpen(false)}>
        <Pressable style={styles.overlay} onPress={() => setMenuOpen(false)}>
          <View style={styles.menu}>
            {room ? (
              <View style={styles.codeBlock}>
                <Text style={styles.codeLabel}>INVITE CODE</Text>
                <Text style={styles.codeValue}>{room.inviteCode}</Text>
              </View>
            ) : null}
            <MenuItem icon="copy-outline" label="Copy code" onPress={handleCopyCode} />
            <MenuItem icon="share-outline" label="Share invite" onPress={handleShareCode} />
            <MenuItem
              icon="people-outline"
              label="Members"
              onPress={() => {
                setMenuOpen(false);
                router.push({ pathname: '/rooms/[id]/members', params: { id: id ?? '' } });
              }}
            />
            {isCreator ? (
              <MenuItem icon="refresh-outline" label="Regenerate code" onPress={handleRegenerate} />
            ) : null}
            {isCreator ? (
              <MenuItem
                icon="trash-outline"
                label="Delete room"
                destructive
                onPress={() => {
                  setMenuOpen(false);
                  setConfirm('delete');
                }}
              />
            ) : (
              <MenuItem
                icon="exit-outline"
                label="Leave room"
                destructive
                onPress={() => {
                  setMenuOpen(false);
                  setConfirm('leave');
                }}
              />
            )}
          </View>
        </Pressable>
      </Modal>

      <ConfirmSheet
        visible={confirm != null}
        title={
          confirm === 'delete'
            ? 'Delete this room?'
            : confirm === 'leave'
              ? 'Leave this room?'
              : 'Delete this post?'
        }
        message={
          confirm === 'delete'
            ? 'Every post in it is removed for all members. This cannot be undone.'
            : confirm === 'leave'
              ? "You'll need the invite code to get back in."
              : undefined
        }
        confirmLabel={confirm === 'leave' ? 'Leave' : 'Delete'}
        destructive
        onConfirm={handleConfirm}
        onCancel={() => setConfirm(null)}
      />

      {/* Composer */}
      <Modal visible={composeOpen} animationType="slide" presentationStyle="pageSheet">
        <View style={styles.modal}>
          <View style={styles.modalHeader}>
            <Pressable onPress={() => setComposeOpen(false)} hitSlop={8}>
              <Text style={styles.cancel}>Cancel</Text>
            </Pressable>
            <Text style={styles.modalTitle}>New post</Text>
            <Pressable onPress={handlePost} disabled={!content.trim() || posting} hitSlop={8}>
              <Text style={[styles.postAction, (!content.trim() || posting) && styles.postActionDisabled]}>
                {posting ? 'Posting…' : 'Post'}
              </Text>
            </Pressable>
          </View>
          <View style={styles.modalBody}>
            <TextInput
              placeholder={`Say something to ${room?.name ?? 'the room'}`}
              placeholderTextColor={colors.textMuted}
              value={content}
              onChangeText={(v) => setContent(v.slice(0, POST_LIMIT))}
              style={styles.composeInput}
              multiline
              maxLength={POST_LIMIT}
              autoFocus
            />
            <Text style={[styles.charCount, remaining <= 20 && styles.charCountWarn]}>{remaining}</Text>
          </View>
        </View>
      </Modal>
    </Screen>
  );
}

function Header({
  title,
  subtitle,
  onBack,
  onMenu,
  onCompose,
}: {
  title: string;
  subtitle?: string;
  onBack: () => void;
  onMenu?: () => void;
  onCompose?: () => void;
}) {
  return (
    <View style={styles.header}>
      <Pressable onPress={onBack} hitSlop={8} style={styles.headerBtn}>
        <Icon name="chevron-back" size={22} color={colors.textPrimary} />
      </Pressable>
      <View style={styles.headerText}>
        <Text style={styles.headerTitle} numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={styles.headerSubtitle} numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {onCompose ? (
        <Pressable onPress={onCompose} hitSlop={8} style={styles.headerBtn}>
          <Icon name="create-outline" size={20} color={colors.goldMuted} />
        </Pressable>
      ) : null}
      {onMenu ? (
        <Pressable onPress={onMenu} hitSlop={8} style={styles.headerBtn}>
          <Icon name="ellipsis-horizontal" size={20} color={colors.goldMuted} />
        </Pressable>
      ) : null}
    </View>
  );
}

function MenuItem({
  icon,
  label,
  onPress,
  destructive,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  destructive?: boolean;
}) {
  const color = destructive ? colors.danger : colors.textPrimary;
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.menuItem, pressed && styles.pressed]}>
      <Icon name={icon} size={18} color={color} />
      <Text style={[styles.menuLabel, { color }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  headerBtn: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  headerText: { flex: 1 },
  headerTitle: { ...typography.heading, color: colors.textPrimary },
  headerSubtitle: { ...typography.caption, color: colors.textMuted },
  skeletonWrap: { paddingHorizontal: spacing.lg, gap: spacing.md },
  list: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xxl },
  empty: { alignItems: 'center', gap: spacing.lg, paddingTop: spacing.xl },
  emptyActions: { width: '100%', gap: spacing.md, paddingHorizontal: spacing.lg },
  overlay: {
    flex: 1,
    backgroundColor: colors.overlay,
    justifyContent: 'flex-start',
    alignItems: 'flex-end',
    paddingTop: 96,
    paddingRight: spacing.md,
  },
  menu: {
    width: 240,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    paddingVertical: spacing.xs,
    overflow: 'hidden',
  },
  codeBlock: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.borderSubtle,
    gap: 2,
  },
  codeLabel: {
    fontFamily: 'Geist_600SemiBold',
    fontSize: 9,
    letterSpacing: 1.2,
    color: colors.goldMuted,
  },
  codeValue: {
    fontFamily: 'Geist_700Bold',
    fontSize: 18,
    letterSpacing: 3,
    color: colors.textPrimary,
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
  },
  menuLabel: { ...typography.body, fontSize: 14 },
  pressed: { opacity: 0.7 },
  modal: { flex: 1, backgroundColor: colors.bg },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.borderSubtle,
  },
  cancel: { ...typography.body, color: colors.textMuted },
  modalTitle: { ...typography.heading, color: colors.textPrimary },
  postAction: { ...typography.bodyStrong, color: colors.gold },
  postActionDisabled: { color: colors.textMuted },
  modalBody: { padding: spacing.lg, gap: spacing.sm },
  composeInput: {
    ...typography.body,
    color: colors.textPrimary,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    borderRadius: radius.lg,
    padding: spacing.lg,
    minHeight: 160,
    textAlignVertical: 'top',
  },
  charCount: { ...typography.caption, color: colors.textMuted, textAlign: 'right' },
  charCountWarn: { color: colors.gold },
});
