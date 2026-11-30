import * as Clipboard from 'expo-clipboard';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { FlatList, Share, StyleSheet, Text, TextInput, View } from 'react-native';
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
import { colors, durations, fonts, radius, spacing, typography } from '@/theme';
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
  const [imageUri, setImageUri] = useState<string | null>(null);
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
    setTimeout(next, durations.base + 60);
  }

  async function handlePost() {
    if (!user || !id) return;
    const trimmed = content.trim();
    if (!trimmed && !imageUri) return;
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
        imageUri,
      });
      setContent('');
      setImageUri(null);
      setComposeOpen(false);
    } catch (e) {
      setPostError(`Could not post. ${e instanceof Error ? e.message : 'Try again.'}`);
    } finally {
      setPosting(false);
    }
  }

  async function pickPhoto() {
    setPostError(null);
    // Camera only — photos posted to a room are taken here, not uploaded.
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== 'granted') {
      setPostError('Camera access is needed to attach a photo.');
      return;
    }
    const result = await ImagePicker.launchCameraAsync({ mediaTypes: 'images', quality: 0.8 });
    if (!result.canceled && result.assets[0]) setImageUri(result.assets[0].uri);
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

  async function handleCopyCode() {
    if (!room) return;
    await Clipboard.setStringAsync(room.inviteCode);
    setMenuOpen(false);
    toast.success('Copied', `Invite code ${room.inviteCode} copied to clipboard.`);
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
      toast.error('Something went wrong', e instanceof Error ? e.message : 'Try again.');
    }
  }

  if (!roomLoading && !room) {
    return (
      <Screen padded={false}>
        <ScreenHeader eyebrow="Private room" title="Room" onBack={() => router.back()} />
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
        eyebrow="Private room"
        title={room?.name ?? 'Room'}
        subtitle={
          room ? `${room.memberCount} member${room.memberCount === 1 ? '' : 's'} · invite only` : undefined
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
            posts.length > 0 ? (
              <FadeInView>
                <PressableScale
                  onPress={() => setComposeOpen(true)}
                  scaleTo={0.98}
                  style={styles.prompt}
                  accessibilityRole="button"
                  accessibilityLabel="Write a post"
                >
                  <Icon name="create-outline" size={16} color={colors.gold} />
                  <Text style={styles.promptText} numberOfLines={1}>
                    Say something to the room…
                  </Text>
                </PressableScale>
              </FadeInView>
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
              title="Quiet in here"
              description={
                isCreator
                  ? 'Share the invite code to bring people in, then start the conversation.'
                  : 'Be the first to say something.'
              }
              action={
                <View style={styles.emptyActions}>
                  <PrimaryButton label="Write a post" onPress={() => setComposeOpen(true)} />
                  {isCreator ? (
                    <PrimaryButton label="Share invite code" onPress={handleShareCode} variant="secondary" />
                  ) : null}
                </View>
              }
            />
          }
        />
      )}

      {/* Room menu */}
      <Sheet visible={menuOpen} onClose={() => setMenuOpen(false)} eyebrow="Room" title={room?.name ?? 'Room'}>
        {room ? (
          <View style={styles.codeCard}>
            <View style={styles.codeText}>
              <Text style={styles.codeLabel}>Invite code</Text>
              <Text style={styles.codeValue} selectable>
                {room.inviteCode}
              </Text>
            </View>
            <PressableScale
              onPress={handleCopyCode}
              scaleTo={0.9}
              hitSlop={8}
              style={styles.copyBtn}
              accessibilityRole="button"
              accessibilityLabel="Copy invite code"
            >
              <Icon name="copy-outline" size={18} color={colors.goldLight} />
            </PressableScale>
          </View>
        ) : null}
        <View style={styles.menuList}>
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
        eyebrow={room?.name ?? 'Room'}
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
        {imageUri ? (
          <View style={styles.attachment}>
            <Image source={{ uri: imageUri }} style={styles.attachmentImage} contentFit="cover" />
            {posting ? null : (
              <PressableScale
                onPress={() => setImageUri(null)}
                scaleTo={0.9}
                hitSlop={8}
                style={styles.attachmentRemove}
                accessibilityRole="button"
                accessibilityLabel="Remove photo"
              >
                <Icon name="close" size={14} color={colors.textPrimary} />
              </PressableScale>
            )}
          </View>
        ) : null}
        {postError ? (
          <Animated.View entering={FadeInDown.duration(200)} style={styles.errorRow}>
            <Icon name="alert-circle-outline" size={16} color={colors.danger} />
            <Text style={styles.errorText}>{postError}</Text>
          </Animated.View>
        ) : null}
        <View style={styles.composeFooter}>
          <View style={styles.composeTools}>
            <PressableScale
              onPress={pickPhoto}
              disabled={posting}
              scaleTo={0.9}
              hitSlop={8}
              style={styles.photoBtn}
              accessibilityRole="button"
              accessibilityLabel={imageUri ? 'Change photo' : 'Add photo'}
            >
              <Icon name="image-outline" size={18} color={colors.goldLight} />
            </PressableScale>
            <Text style={[styles.charCount, remaining <= 20 && styles.charCountWarn]}>{remaining}</Text>
          </View>
          <PrimaryButton
            label="Post"
            size="sm"
            onPress={handlePost}
            loading={posting}
            disabled={!content.trim() && !imageUri}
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
  emptyActions: { gap: spacing.md },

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
    marginBottom: spacing.sm,
  },
  promptText: { flex: 1, fontFamily: fonts.displayItalic, fontSize: 18, color: colors.textSecondary },

  codeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radius.lg,
    backgroundColor: colors.goldWash,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.goldBorder,
    marginBottom: spacing.md,
  },
  codeText: { flex: 1, gap: spacing.xs },
  codeLabel: { ...typography.eyebrow },
  codeValue: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 24,
    letterSpacing: 5,
    color: colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  copyBtn: {
    width: 42,
    height: 42,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.goldBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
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
    fontFamily: fonts.display,
    fontSize: 21,
    lineHeight: 28,
    color: colors.textPrimary,
    minHeight: 100,
    maxHeight: 280,
    textAlignVertical: 'top',
    paddingVertical: 0,
  },
  attachment: { marginTop: spacing.md, alignSelf: 'flex-start' },
  attachmentImage: {
    width: 120,
    height: 120,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceElevated,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  attachmentRemove: {
    position: 'absolute',
    top: spacing.xs,
    right: spacing.xs,
    width: 26,
    height: 26,
    borderRadius: radius.pill,
    backgroundColor: 'rgba(0,0,0,0.6)',
    alignItems: 'center',
    justifyContent: 'center',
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
  composeTools: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  photoBtn: {
    width: 38,
    height: 38,
    borderRadius: radius.pill,
    backgroundColor: colors.goldWash,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.hairlineGold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  charCount: { ...typography.caption, ...typography.number, color: colors.textMuted },
  charCountWarn: { color: colors.gold },
  postBtn: { minWidth: 110 },
});
