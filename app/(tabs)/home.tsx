import { useRouter } from 'expo-router';
import { useState } from 'react';
import {
  Alert,
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { EmptyState } from '@/components/EmptyState';
import { PostCard } from '@/components/PostCard';
import { PrimaryButton } from '@/components/PrimaryButton';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Skeleton } from '@/components/Skeleton';
import { useAuth } from '@/hooks/useAuth';
import { useFollowing } from '@/hooks/useFollowing';
import { useUnreadNotificationCount } from '@/hooks/useNotifications';
import { useSocialFeed } from '@/hooks/useSocialFeed';
import { getUserProfile } from '@/services/user';
import { createPost, newPostRef } from '@/services/social';
import { colors, radius, spacing, typography } from '@/theme';

const POST_LIMIT = 100;

export default function HomeScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const { followingIds, loading: followingLoading } = useFollowing(user?.uid);
  const { posts, loading: feedLoading } = useSocialFeed(user?.uid, followingIds);
  const unreadCount = useUnreadNotificationCount(user?.uid);
  const [composeOpen, setComposeOpen] = useState(false);
  const [content, setContent] = useState('');
  const [posting, setPosting] = useState(false);

  const loading = followingLoading || feedLoading;

  async function handlePost() {
    if (!user) return;
    const trimmed = content.trim();
    if (!trimmed) return;
    setPosting(true);
    try {
      const profile = await getUserProfile(user.uid);
      if (!profile) throw new Error('Profile not found.');
      const ref = newPostRef();
      await createPost(ref, {
        authorId: user.uid,
        authorUsername: profile.username,
        authorDisplayName: profile.displayName,
        content: trimmed,
        imageUrl: null,
      });
      setContent('');
      setComposeOpen(false);
    } catch (e) {
      Alert.alert('Could not post', e instanceof Error ? e.message : 'Try again.');
    } finally {
      setPosting(false);
    }
  }

  const remaining = POST_LIMIT - content.length;

  return (
    <Screen padded={false}>
      <ScreenHeader
        title="Home"
        actions={[
          {
            icon: unreadCount > 0 ? 'notifications' : 'notifications-outline',
            badge: unreadCount,
            onPress: () => router.push('/notifications'),
          },
          { icon: 'create-outline', onPress: () => setComposeOpen(true) },
        ]}
      />

      {loading ? (
        <View style={styles.skeletonWrap}>
          <Skeleton height={120} />
          <Skeleton height={120} />
        </View>
      ) : (
        <FlatList
          data={posts}
          keyExtractor={(p) => p.id}
          contentContainerStyle={styles.list}
          renderItem={({ item }) => <PostCard post={item} currentUserId={user?.uid ?? ''} />}
          ListEmptyComponent={
            <View style={styles.empty}>
              <EmptyState
                title="Nothing on the feed"
                description={
                  followingIds.length === 0
                    ? 'Follow other collectors, or say something to kick things off.'
                    : 'Post a thought or wait for the people you follow to say something.'
                }
              />
              <View style={styles.emptyActions}>
                <PrimaryButton
                  label="Find collectors"
                  onPress={() =>
                    router.push({ pathname: '/(tabs)/explore', params: { mode: 'collectors' } })
                  }
                  variant="secondary"
                />
                <PrimaryButton label="Write a post" onPress={() => setComposeOpen(true)} />
              </View>
            </View>
          }
        />
      )}

      <Modal visible={composeOpen} animationType="slide" presentationStyle="pageSheet">
        <View style={styles.modal}>
          <View style={styles.modalHeader}>
            <Pressable onPress={() => setComposeOpen(false)} hitSlop={8}>
              <Text style={styles.cancel}>Cancel</Text>
            </Pressable>
            <Text style={styles.modalTitle}>New post</Text>
            <Pressable
              onPress={handlePost}
              disabled={!content.trim() || posting}
              hitSlop={8}
            >
              <Text
                style={[
                  styles.postAction,
                  (!content.trim() || posting) && styles.postActionDisabled,
                ]}
              >
                {posting ? 'Posting…' : 'Post'}
              </Text>
            </Pressable>
          </View>

          <View style={styles.modalBody}>
            <TextInput
              placeholder="Say something (100 characters)"
              placeholderTextColor={colors.textMuted}
              value={content}
              onChangeText={(v) => setContent(v.slice(0, POST_LIMIT))}
              style={styles.composeInput}
              multiline
              maxLength={POST_LIMIT}
              autoFocus
            />
            <Text
              style={[
                styles.charCount,
                remaining <= 10 && styles.charCountWarn,
              ]}
            >
              {remaining}
            </Text>
          </View>
        </View>
      </Modal>
    </Screen>
  );
}

const styles = StyleSheet.create({
  skeletonWrap: { paddingHorizontal: spacing.lg, gap: spacing.md },
  list: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xxl },
  empty: { alignItems: 'center', gap: spacing.lg, paddingTop: spacing.xl },
  emptyActions: { width: '100%', gap: spacing.md, paddingHorizontal: spacing.lg },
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
    minHeight: 140,
    textAlignVertical: 'top',
  },
  charCount: { ...typography.caption, color: colors.textMuted, textAlign: 'right' },
  charCountWarn: { color: colors.gold },
});
