import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { useCallback, useEffect, useState } from 'react';
import { Alert, FlatList, Share, StyleSheet, Text, TextInput, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { Icon, IconName } from '@/components/Icon';
import { ConfirmSheet } from '@/components/ConfirmSheet';
import { EmptyState } from '@/components/EmptyState';
import { PostCard } from '@/components/PostCard';
import { PrimaryButton } from '@/components/PrimaryButton';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Skeleton } from '@/components/Skeleton';
import { FadeInView } from '@/components/ui/FadeInView';
import { PressableScale } from '@/components/ui/PressableScale';
import { Sheet } from '@/components/ui/Sheet';
import { useToast } from '@/components/ui/Toast';
import { InvitePlate } from '@/features/rooms/InvitePlate';
import { RoomCrest } from '@/features/rooms/RoomCrest';
import { useAuth } from '@/hooks/useAuth';
import { useRoomPosts } from '@/hooks/useRoomPosts';
import {
  createRoomPost,
  deleteRoom,
  deleteRoomPost,
  fetchRoom,
  regenerateRoomCode,
  removeRoomMember,
  setRoomPhoto,
} from '@/services/rooms';
import { getUserProfile } from '@/services/user';
import { listenTable } from '@/lib/supabaseRealtime';
import { colors, durations, radius, spacing, typography } from '@/theme';
import { Group, GroupPost } from '@/types';

const POST_LIMIT = 500;

export default function RoomScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { user } = useAuth();
  const toast = useToast();
  const [room, setRoom] = useState<Group | null>(null);
  const [roomLoading, setRoomLoading] = useState(true);
  const { posts, loading: postsLoading } = useRoomPosts(id);
  const [composeOpen, setComposeOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [content, setContent] = useState('');
  const [posting, setPosting] = useState(false);
  // Shown inside the composer: a toast would render beneath the sheet's modal.
  const [postError, setPostError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<'leave' | 'delete' | { post: GroupPost } | null>(null);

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
      ownsDeleted: (old) => old.id === id,
      fallback: null,
    });
  }, [id, epoch]);

  const isCreator = room != null && room.creatorId === user?.uid;

  // The menu is a modal sheet; anything else that presents natively (share
  // sheet, confirm sheet) waits for it to finish sliding away so the two
  // modals never overlap.
  function closeMenuThen(next: () => void) {
    setMenuOpen(false);
    // The sheet unmounts its Modal at base + 60 ms, and iOS needs a beat more
    // to finish dismissing it; presenting earlier is silently dropped.
    setTimeout(next, durations.base + 420);
  }

  async function handlePost() {
    if (!user || !id) return;
    const trimmed = content.trim();
    if (!trimmed) return;
    setPosting(true);
    setPostError(null);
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
      setPostError(`Could not post. ${e instanceof Error ? e.message : 'Try again.'}`);
    } finally {
      setPosting(false);
    }
  }

  async function shareCode() {
    if (!room) return;
    try {
      await Share.share({
        message: `Join my room "${room.name}" on Hora with code ${room.inviteCode}`,
      });
    } catch {
      // User dismissed the share sheet.
    }
  }

  function handleShareCode() {
    if (menuOpen) closeMenuThen(shareCode);
    else shareCode();
  }

  const [photoBusy, setPhotoBusy] = useState(false);

  async function applyRoomPhoto(localUri: string | null) {
    if (!room || !user) return;
    setPhotoBusy(true);
    try {
      const url = await setRoomPhoto(room.id, user.uid, localUri);
      setRoom((r) => (r ? { ...r, photoURL: url } : r));
      toast.success(localUri ? 'Room picture updated' : 'Room picture removed');
    } catch (e) {
      toast.error('Could not update the picture', e instanceof Error ? e.message : 'Try again.');
    } finally {
      setPhotoBusy(false);
    }
  }

  // Only the host sets the room's picture. Like a profile photo it may come
  // from the library; the system picker needs no photo-library permission.
  function chooseRoomPhoto() {
    const options: ImagePicker.ImagePickerOptions = { mediaTypes: 'images', quality: 0.8, allowsEditing: true, aspect: [1, 1] };
    const pick = async (camera: boolean) => {
      if (camera) {
        const { status } = await ImagePicker.requestCameraPermissionsAsync();
        if (status !== 'granted') {
          toast.error('Permission needed', 'Allow camera access in Settings to take a photo.');
          return;
        }
      }
      const result = camera ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
      if (!result.canceled && result.assets[0]) await applyRoomPhoto(result.assets[0].uri);
    };
    Alert.alert('Room picture', undefined, [
      { text: 'Take photo', onPress: () => void pick(true) },
      { text: 'Choose from library', onPress: () => void pick(false) },
      ...(room?.photoURL ? [{ text: 'Remove picture', style: 'destructive' as const, onPress: () => void applyRoomPhoto(null) }] : []),
      { text: 'Cancel', style: 'cancel' as const },
    ]);
  }

  async function handleRegenerate() {
    if (!room) return;
    setMenuOpen(false);
    try {
      const code = await regenerateRoomCode(room.id);
      setRoom({ ...room, inviteCode: code });
      toast.success('New code', `The old code no longer works. New code: ${code}`);
    } catch (e) {
      toast.error('Could not regenerate', e instanceof Error ? e.message : 'Try again.');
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
        await deleteRoomPost(action.post);
      }
    } catch (e) {
      toast.error(
        action === 'leave' ? 'Couldn’t leave the room' : action === 'delete' ? 'Couldn’t delete the room' : 'Couldn’t delete the post',
        e instanceof Error ? e.message : 'Try again.',
      );
    }
  }

  if (!roomLoading && !room) {
    return (
      <Screen padded={false}>
        <ScreenHeader title="Room" onBack={() => router.back()} />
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
      <ScreenHeader
        title={room?.name ?? 'Room'}
        subtitle={
          room ? (isCreator ? 'You host this room' : 'Private room, by invite only') : undefined
        }
        onBack={() => router.back()}
        actions={[
          { icon: 'create-outline', onPress: () => setComposeOpen(true), accessibilityLabel: 'New post' },
          { icon: 'ellipsis-horizontal', onPress: () => setMenuOpen(true), accessibilityLabel: 'Room options' },
        ]}
      />

      {roomLoading || postsLoading ? (
        <View style={styles.skeletonWrap}>
          <Skeleton height={120} borderRadius={radius.lg} />
          <Skeleton height={120} borderRadius={radius.lg} />
        </View>
      ) : (
        <FlatList
          data={posts}
          keyExtractor={(p) => p.id}
          contentContainerStyle={styles.list}
          showsVerticalScrollIndicator={false}
          ListHeaderComponent={
            room ? (
              <View style={styles.lobby}>
                {/* The room's door: its crest, what it is for, who is inside. */}
                <FadeInView style={styles.lobbyTop}>
                  {isCreator ? (
                    <PressableScale
                      onPress={chooseRoomPhoto}
                      disabled={photoBusy}
                      scaleTo={0.94}
                      accessibilityRole="button"
                      accessibilityLabel={room.photoURL ? 'Change room picture' : 'Add room picture'}
                      accessibilityState={{ busy: photoBusy }}
                    >
                      <RoomCrest name={room.name} photoURL={room.photoURL} size={60} host />
                      <View style={styles.crestBadge}>
                        <Icon name="camera-outline" size={12} color={colors.textInverse} />
                      </View>
                    </PressableScale>
                  ) : (
                    <RoomCrest name={room.name} photoURL={room.photoURL} size={60} />
                  )}
                  <View style={styles.lobbyText}>
                    <Text style={styles.lobbyDesc} numberOfLines={3}>
                      {room.description || 'A private room. Only people with the invite code can find it.'}
                    </Text>
                    <PressableScale
                      onPress={() => router.push({ pathname: '/rooms/[id]/members', params: { id: id ?? '' } })}
                      scaleTo={0.97}
                      hitSlop={6}
                      style={styles.membersLink}
                      accessibilityRole="button"
                      accessibilityLabel="Members"
                    >
                      <Icon name="people-outline" size={15} color={colors.goldLight} />
                      <Text style={styles.membersText}>
                        {room.memberCount} member{room.memberCount === 1 ? '' : 's'}
                      </Text>
                      <Icon name="chevron-forward" size={13} color={colors.goldMuted} />
                    </PressableScale>
                  </View>
                </FadeInView>

                {isCreator && room.memberCount < 4 ? (
                  <FadeInView index={1}>
                    <InvitePlate code={room.inviteCode} onShare={handleShareCode} />
                  </FadeInView>
                ) : null}

                <FadeInView index={2}>
                  <PressableScale
                    onPress={() => setComposeOpen(true)}
                    scaleTo={0.98}
                    style={styles.prompt}
                    accessibilityRole="button"
                    accessibilityLabel="Write a post"
                  >
                    <Icon name="create-outline" size={16} color={colors.gold} />
                    <Text style={styles.promptText} numberOfLines={1}>
                      Say something to {room.name}…
                    </Text>
                  </PressableScale>
                </FadeInView>
              </View>
            ) : undefined
          }
          renderItem={({ item, index }) => (
            <FadeInView index={index}>
              <PostCard
                post={item}
                currentUserId={user?.uid ?? ''}
                kind="room"
                onDelete={
                  item.authorId === user?.uid || isCreator
                    ? () => setConfirm({ post: item })
                    : undefined
                }
              />
            </FadeInView>
          )}
          ListEmptyComponent={
            <EmptyState
              icon="chatbubbles-outline"
              title="No posts yet"
              description={
                isCreator
                  ? 'Share the invite code to bring people in. To talk about a watch, long-press its picture anywhere in Hora and send it here.'
                  : 'To talk about a watch, long-press its picture anywhere in Hora and send it here.'
              }
            />
          }
        />
      )}

      {/* Room menu */}
      <Sheet visible={menuOpen} onClose={() => setMenuOpen(false)} title={room?.name ?? 'Room'}>
        {room ? (
          <View style={styles.menuPlate}>
            <InvitePlate code={room.inviteCode} onShare={handleShareCode} />
          </View>
        ) : null}
        <View style={styles.menuList}>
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
              onPress={() => closeMenuThen(() => setConfirm('delete'))}
            />
          ) : (
            <MenuItem
              icon="exit-outline"
              label="Leave room"
              destructive
              onPress={() => closeMenuThen(() => setConfirm('leave'))}
            />
          )}
        </View>
      </Sheet>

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
      <Sheet
        visible={composeOpen}
        onClose={() => setComposeOpen(false)}
        dismissible={!posting}
        title="New post"
      >
        <TextInput
          placeholder={`Say something to ${room?.name ?? 'the room'}`}
          placeholderTextColor={colors.textMuted}
          value={content}
          onChangeText={(v) => setContent(v.slice(0, POST_LIMIT))}
          style={styles.composeInput}
          multiline
          maxLength={POST_LIMIT}
          autoFocus
          selectionColor={colors.gold}
        />
        {postError ? (
          <Animated.View entering={FadeInDown.duration(200)} style={styles.errorRow}>
            <Icon name="alert-circle-outline" size={16} color={colors.danger} />
            <Text style={styles.errorText}>{postError}</Text>
          </Animated.View>
        ) : null}
        <View style={styles.composeFooter}>
          <View style={styles.composeTools}>
            <Icon name="send-outline" size={14} color={colors.goldMuted} />
            <Text style={styles.composeHint} numberOfLines={2}>
              To show a watch, long-press its picture anywhere in Hora.
            </Text>
            <Text style={[styles.charCount, remaining <= 20 && styles.charCountWarn]}>{remaining}</Text>
          </View>
          <PrimaryButton
            label="Post"
            size="sm"
            onPress={handlePost}
            loading={posting}
            disabled={!content.trim()}
            style={styles.postBtn}
          />
        </View>
      </Sheet>
    </Screen>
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
    <PressableScale
      onPress={onPress}
      scaleTo={0.98}
      haptic={destructive ? 'warning' : 'tap'}
      // The destructive action always closes the list — no trailing divider.
      style={[styles.menuItem, destructive && styles.menuItemLast]}
      accessibilityRole="button"
    >
      <View style={[styles.menuIcon, destructive && styles.menuIconDanger]}>
        <Icon name={icon} size={18} color={destructive ? colors.danger : colors.goldLight} />
      </View>
      <Text style={[styles.menuLabel, { color }]}>{label}</Text>
      {destructive ? null : <Icon name="chevron-forward" size={14} color={colors.textMuted} />}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  skeletonWrap: { paddingHorizontal: spacing.lg, gap: spacing.md },
  list: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xxxl, flexGrow: 1 },

  lobby: { gap: spacing.lg, marginBottom: spacing.lg },
  lobbyTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  crestBadge: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 24,
    height: 24,
    borderRadius: radius.pill,
    backgroundColor: colors.gold,
    borderWidth: 2,
    borderColor: colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lobbyText: { flex: 1, gap: spacing.sm },
  lobbyDesc: { ...typography.body, color: colors.textSecondary },
  membersLink: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start' },
  membersText: { ...typography.captionStrong, color: colors.goldLight },
  menuPlate: { marginBottom: spacing.md },

  prompt: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    height: 52,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.goldBorder,
  },
  promptText: { ...typography.body, flex: 1, color: colors.textMuted },

  menuList: {
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.borderSubtle,
  },
  menuItemLast: { borderBottomWidth: 0 },
  menuIcon: {
    width: 34,
    height: 34,
    borderRadius: radius.pill,
    backgroundColor: colors.goldWash,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.hairlineGold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuIconDanger: { backgroundColor: colors.dangerSubtle, borderColor: colors.dangerSubtle },
  menuLabel: { ...typography.body, flex: 1 },

  composeInput: {
    ...typography.body,
    fontSize: 17,
    lineHeight: 24,
    color: colors.textPrimary,
    minHeight: 100,
    maxHeight: 280,
    textAlignVertical: 'top',
    paddingVertical: 0,
  },
  errorRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm, marginTop: spacing.md },
  errorText: { ...typography.caption, color: colors.danger, flex: 1 },
  composeFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.lg,
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  composeTools: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginRight: spacing.md },
  composeHint: { ...typography.caption, color: colors.textMuted, flex: 1 },
  charCount: { ...typography.caption, ...typography.number, color: colors.textMuted },
  charCountWarn: { color: colors.gold },
  postBtn: { minWidth: 110 },
});
