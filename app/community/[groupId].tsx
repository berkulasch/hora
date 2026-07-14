import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import {
  FlatList,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { ConfirmSheet, MessageSheet } from '@/components/ConfirmSheet';
import { GroupPostCard } from '@/components/GroupPostCard';
import { PhotoPlaceholder } from '@/components/PhotoPlaceholder';
import { Screen } from '@/components/Screen';
import { Skeleton } from '@/components/Skeleton';
import { useAuth } from '@/hooks/useAuth';
import { useGroup } from '@/hooks/useGroup';
import { useGroupMembers } from '@/hooks/useGroupMembers';
import { useGroupMembership } from '@/hooks/useGroupMembership';
import { useGroupPosts } from '@/hooks/useGroupPosts';
import {
  createGroupPost,
  deleteGroupPost,
  joinGroup,
  leaveGroup,
  newGroupPostRef,
  pinGroupPost,
  unpinGroupPost,
} from '@/services/groups';
import { groupPostPhotoPath, uploadPhoto } from '@/services/storage';
import { getUserProfile } from '@/services/user';
import { colors, radius, spacing, typography } from '@/theme';
import { GroupPost } from '@/types';

export default function GroupDetailScreen() {
  const router = useRouter();
  const { groupId } = useLocalSearchParams<{ groupId: string }>();
  const { user } = useAuth();

  const { group, loading: groupLoading } = useGroup(groupId);
  const { posts, loading: postsLoading } = useGroupPosts(groupId);
  const { members, loading: membersLoading } = useGroupMembers(groupId);
  const {
    isMember,
    role,
    loading: membershipLoading,
    refresh: refreshMembership,
  } = useGroupMembership(groupId, user?.uid);

  const [joinLeaveBusy, setJoinLeaveBusy] = useState(false);
  const [membersOpen, setMembersOpen] = useState(false);
  const [composeOpen, setComposeOpen] = useState(false);
  const [content, setContent] = useState('');
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [posting, setPosting] = useState(false);
  const [postMenuTarget, setPostMenuTarget] = useState<GroupPost | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<GroupPost | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const isAdmin = role === 'admin';
  const pinnedPost = useMemo(
    () => posts.find((p) => p.id === group?.pinnedPostId) ?? null,
    [posts, group?.pinnedPostId],
  );

  async function handleJoin() {
    if (!user || !groupId) return;
    setJoinLeaveBusy(true);
    try {
      const profile = await getUserProfile(user.uid);
      if (!profile) throw new Error('Profile not found.');
      await joinGroup(groupId, { uid: user.uid, username: profile.username, displayName: profile.displayName });
      refreshMembership();
    } catch (e) {
      setErrorMessage(e instanceof Error ? e.message : 'Could not join group.');
    } finally {
      setJoinLeaveBusy(false);
    }
  }

  async function handleLeave() {
    if (!user || !groupId) return;
    setJoinLeaveBusy(true);
    try {
      await leaveGroup(groupId, user.uid);
      refreshMembership();
    } catch (e) {
      setErrorMessage(e instanceof Error ? e.message : 'Could not leave group.');
    } finally {
      setJoinLeaveBusy(false);
    }
  }

  async function handlePost() {
    if (!user || !groupId) return;
    setPosting(true);
    try {
      const profile = await getUserProfile(user.uid);
      if (!profile) throw new Error('Profile not found.');
      const ref = newGroupPostRef(groupId);
      const imageUrl = photoUri
        ? await uploadPhoto(photoUri, groupPostPhotoPath(user.uid, groupId, ref.id))
        : null;
      await createGroupPost(ref, groupId, {
        authorId: user.uid,
        authorUsername: profile.username,
        authorDisplayName: profile.displayName,
        content,
        imageUrl,
      });
      setContent('');
      setPhotoUri(null);
      setComposeOpen(false);
    } catch (e) {
      setErrorMessage(e instanceof Error ? e.message : 'Could not post.');
    } finally {
      setPosting(false);
    }
  }

  function openPostMenu(post: GroupPost) {
    setPostMenuTarget(post);
  }

  function closePostMenu() {
    setPostMenuTarget(null);
  }

  async function handleTogglePin(post: GroupPost) {
    if (!groupId) return;
    closePostMenu();
    try {
      if (group?.pinnedPostId === post.id) await unpinGroupPost(groupId);
      else await pinGroupPost(groupId, post.id);
    } catch (e) {
      setErrorMessage(e instanceof Error ? e.message : 'Could not update pinned post.');
    }
  }

  function handleDeletePrompt(post: GroupPost) {
    closePostMenu();
    setDeleteTarget(post);
  }

  async function handleDeleteConfirm() {
    if (!groupId || !deleteTarget) return;
    const post = deleteTarget;
    setDeleteTarget(null);
    try {
      await deleteGroupPost(groupId, post.id);
    } catch (e) {
      setErrorMessage(e instanceof Error ? e.message : 'Could not delete post.');
    }
  }

  const canManage = (post: GroupPost) => user?.uid === post.authorId || isAdmin;

  if (groupLoading) {
    return (
      <Screen padded>
        <Skeleton height={80} />
      </Screen>
    );
  }

  if (!group) {
    return (
      <Screen padded>
        <Text style={styles.notFound}>This group no longer exists.</Text>
      </Screen>
    );
  }

  return (
    <Screen padded={false}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={({ pressed }) => [styles.iconBtn, pressed && styles.pressed]} hitSlop={8}>
          <Ionicons name="chevron-back" size={22} color={colors.textPrimary} />
        </Pressable>
        <View style={styles.headerMeta}>
          <Text style={styles.headerTitle} numberOfLines={1}>{group.name}</Text>
          <Text style={styles.headerSubtitle}>
            {group.memberCount} member{group.memberCount !== 1 ? 's' : ''}
          </Text>
        </View>
        <Pressable
          onPress={() => setMembersOpen(true)}
          style={({ pressed }) => [styles.iconBtn, pressed && styles.pressed]}
          hitSlop={8}
        >
          <Ionicons name="people-outline" size={20} color={colors.textPrimary} />
        </Pressable>
      </View>

      {group.description ? <Text style={styles.description}>{group.description}</Text> : null}

      {!membershipLoading && (
        <Pressable
          onPress={isMember ? handleLeave : handleJoin}
          disabled={joinLeaveBusy}
          style={({ pressed }) => [
            styles.joinBtn,
            isMember && styles.leaveBtn,
            pressed && styles.pressed,
            joinLeaveBusy && styles.disabled,
          ]}
        >
          <Text style={[styles.joinBtnText, isMember && styles.leaveBtnText]}>
            {joinLeaveBusy ? 'Please wait…' : isMember ? 'Leave Group' : 'Join Group'}
          </Text>
        </Pressable>
      )}

      {postsLoading ? (
        <View style={styles.skeletonWrap}>
          <Skeleton height={120} />
          <Skeleton height={120} />
        </View>
      ) : (
        <FlatList<GroupPost>
          data={posts}
          keyExtractor={(p) => p.id}
          contentContainerStyle={styles.list}
          ListHeaderComponent={
            pinnedPost ? (
              <View style={styles.pinnedWrap}>
                <GroupPostCard
                  post={pinnedPost}
                  currentUserId={user?.uid ?? ''}
                  pinned
                  onOpenMenu={canManage(pinnedPost) ? () => openPostMenu(pinnedPost) : undefined}
                />
              </View>
            ) : null
          }
          renderItem={({ item }) =>
            item.id === group.pinnedPostId ? null : (
              <View style={styles.postWrap}>
                <GroupPostCard
                  post={item}
                  currentUserId={user?.uid ?? ''}
                  onOpenMenu={canManage(item) ? () => openPostMenu(item) : undefined}
                />
              </View>
            )
          }
          ListEmptyComponent={
            <Text style={styles.emptyText}>No posts yet — be the first to share something.</Text>
          }
        />
      )}

      {isMember ? (
        <Pressable
          onPress={() => setComposeOpen(true)}
          style={({ pressed }) => [styles.fab, pressed && styles.pressed]}
        >
          <Ionicons name="add" size={26} color={colors.textInverse} />
        </Pressable>
      ) : null}

      {/* ── Compose modal ── */}
      <Modal visible={composeOpen} animationType="slide" presentationStyle="pageSheet">
        <View style={styles.modal}>
          <View style={styles.modalHeader}>
            <Pressable onPress={() => setComposeOpen(false)} hitSlop={8}>
              <Text style={styles.cancel}>Cancel</Text>
            </Pressable>
            <Text style={styles.modalTitle}>New Post</Text>
            <View style={{ width: 52 }} />
          </View>
          <ScrollView contentContainerStyle={styles.modalBody} keyboardShouldPersistTaps="handled">
            <TextInput
              placeholder={`Share something with ${group.name}...`}
              placeholderTextColor={colors.textMuted}
              value={content}
              onChangeText={setContent}
              style={styles.composeInput}
              multiline
              maxLength={500}
              autoFocus
            />
            <Text style={styles.charCount}>{content.length}/500</Text>

            {photoUri ? (
              <View style={styles.photoPreviewWrap}>
                <Image source={{ uri: photoUri }} style={styles.photoPreview} />
                <Pressable
                  onPress={() => setPhotoUri(null)}
                  style={({ pressed }) => [styles.photoRemove, pressed && styles.pressed]}
                  hitSlop={8}
                >
                  <Ionicons name="close" size={16} color={colors.textPrimary} />
                </Pressable>
              </View>
            ) : (
              <View style={styles.photoPicker}>
                <PhotoPlaceholder onPhotoSelected={setPhotoUri} size="card" />
              </View>
            )}

            <Pressable
              onPress={handlePost}
              disabled={!content.trim() || posting}
              style={({ pressed }) => [
                styles.postBtn,
                (!content.trim() || posting) && styles.disabled,
                pressed && styles.pressed,
              ]}
            >
              <Text style={styles.postBtnText}>{posting ? 'Posting…' : 'Post'}</Text>
            </Pressable>
          </ScrollView>
        </View>
      </Modal>

      {/* ── Members sheet ── */}
      <Modal visible={membersOpen} transparent animationType="slide" onRequestClose={() => setMembersOpen(false)}>
        <View style={sheet.overlay}>
          <Pressable style={{ flex: 1 }} onPress={() => setMembersOpen(false)} />
          <View style={sheet.panel}>
            <View style={sheet.handle} />
            <Text style={sheet.sheetTitle}>Members</Text>
            <ScrollView style={{ maxHeight: 360 }}>
              {membersLoading ? (
                <Skeleton height={40} />
              ) : (
                members.map((m) => (
                  <View key={m.uid} style={sheet.memberRow}>
                    <Text style={sheet.memberName} numberOfLines={1}>{m.displayName}</Text>
                    {m.role === 'admin' && <Text style={sheet.memberRole}>Admin</Text>}
                  </View>
                ))
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* ── Post options sheet ── */}
      <Modal visible={postMenuTarget != null} transparent animationType="slide" onRequestClose={closePostMenu}>
        <View style={sheet.overlay}>
          <Pressable style={{ flex: 1 }} onPress={closePostMenu} />
          <View style={sheet.panel}>
            <View style={sheet.handle} />
            {postMenuTarget && (
              <>
                {isAdmin && (
                  <MenuAction
                    icon={group.pinnedPostId === postMenuTarget.id ? 'pin' : 'pin-outline'}
                    label={group.pinnedPostId === postMenuTarget.id ? 'Unpin Post' : 'Pin Post'}
                    onPress={() => handleTogglePin(postMenuTarget)}
                  />
                )}
                <MenuAction
                  icon="trash-outline"
                  label="Delete Post"
                  destructive
                  onPress={() => handleDeletePrompt(postMenuTarget)}
                />
              </>
            )}
          </View>
        </View>
      </Modal>

      <ConfirmSheet
        visible={deleteTarget != null}
        title="Delete post?"
        message="This can't be undone."
        confirmLabel="Delete"
        destructive
        onConfirm={handleDeleteConfirm}
        onCancel={() => setDeleteTarget(null)}
      />

      <MessageSheet
        visible={errorMessage != null}
        title="Something went wrong"
        message={errorMessage ?? undefined}
        onClose={() => setErrorMessage(null)}
      />
    </Screen>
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
      <Ionicons name="chevron-forward" size={16} color={colors.border} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
  },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerMeta: { flex: 1, gap: 1 },
  headerTitle: { ...typography.heading, color: colors.textPrimary },
  headerSubtitle: { ...typography.caption, color: colors.textMuted },
  description: {
    ...typography.body,
    color: colors.textSecondary,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.sm,
  },
  joinBtn: {
    marginHorizontal: spacing.lg,
    marginBottom: spacing.md,
    backgroundColor: colors.gold,
    borderRadius: radius.pill,
    paddingVertical: spacing.sm + 2,
    alignItems: 'center',
  },
  leaveBtn: { backgroundColor: colors.surfaceElevated, borderWidth: 1, borderColor: colors.border },
  joinBtnText: { ...typography.bodyStrong, color: colors.textInverse },
  leaveBtnText: { color: colors.textPrimary },
  disabled: { opacity: 0.6 },
  pressed: { opacity: 0.85 },
  skeletonWrap: { paddingHorizontal: spacing.lg, gap: spacing.md },
  list: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xxxl, gap: spacing.md },
  pinnedWrap: { marginBottom: spacing.sm },
  postWrap: {},
  emptyText: { ...typography.caption, color: colors.textMuted, textAlign: 'center', paddingTop: spacing.xl },
  notFound: { ...typography.body, color: colors.textMuted, textAlign: 'center', marginTop: spacing.xl },
  fab: {
    position: 'absolute',
    right: spacing.lg,
    bottom: spacing.xl,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.gold,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.3,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  modal: { flex: 1, backgroundColor: colors.bg },
  modalHeader: {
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
  modalTitle: { ...typography.heading, color: colors.textPrimary },
  modalBody: { padding: spacing.lg, gap: spacing.md, paddingBottom: spacing.xxxl },
  composeInput: {
    ...typography.body,
    color: colors.textPrimary,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    padding: spacing.lg,
    minHeight: 120,
    textAlignVertical: 'top',
  },
  charCount: { ...typography.caption, color: colors.textMuted, textAlign: 'right' },
  photoPicker: {
    width: 110,
    borderRadius: radius.md,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.border,
  },
  photoPreviewWrap: { width: 110, position: 'relative' },
  photoPreview: { width: 110, height: 110, borderRadius: radius.md, backgroundColor: colors.surfaceElevated },
  photoRemove: {
    position: 'absolute',
    top: spacing.xs,
    right: spacing.xs,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: colors.scrim,
    alignItems: 'center',
    justifyContent: 'center',
  },
  postBtn: {
    backgroundColor: colors.gold,
    borderRadius: radius.pill,
    paddingVertical: spacing.md,
    alignItems: 'center',
  },
  postBtnText: { ...typography.bodyStrong, color: colors.textInverse },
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
  sheetTitle: { ...typography.heading, color: colors.textPrimary, marginBottom: spacing.md },
  memberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.sm + 2,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  memberName: { ...typography.body, color: colors.textPrimary, flex: 1 },
  memberRole: { ...typography.micro, color: colors.gold, fontWeight: '700' },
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
