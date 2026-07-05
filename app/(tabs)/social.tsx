import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import {
  Alert,
  FlatList,
  Modal,
  Pressable,
  ScrollView,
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
import { useSocialFeed } from '@/hooks/useSocialFeed';
import { useWatches } from '@/hooks/useWatches';
import { getUserProfile } from '@/services/user';
import { createPost } from '@/services/social';
import { colors, radius, spacing, typography } from '@/theme';

export default function SocialScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const { followingIds, loading: followingLoading } = useFollowing(user?.uid);
  const { posts, loading: feedLoading } = useSocialFeed(user?.uid, followingIds);
  const { watches } = useWatches();
  const [composeOpen, setComposeOpen] = useState(false);
  const [content, setContent] = useState('');
  const [selectedWatchId, setSelectedWatchId] = useState<string | null>(null);
  const [posting, setPosting] = useState(false);
  const [watchSearch, setWatchSearch] = useState('');

  const loading = followingLoading || feedLoading;

  const filteredWatches = watches
    .filter((w) => {
      const term = watchSearch.trim().toLowerCase();
      if (!term) return true;
      return (
        w.brand.toLowerCase().includes(term) ||
        w.model.toLowerCase().includes(term) ||
        w.reference.toLowerCase().includes(term)
      );
    })
    .slice(0, 12);

  async function handlePost() {
    if (!user) return;
    setPosting(true);
    try {
      const profile = await getUserProfile(user.uid);
      if (!profile) throw new Error('Profile not found.');
      await createPost({
        authorId: user.uid,
        authorUsername: profile.username,
        authorDisplayName: profile.displayName,
        content,
        watchId: selectedWatchId ?? undefined,
      });
      setContent('');
      setSelectedWatchId(null);
      setWatchSearch('');
      setComposeOpen(false);
    } catch (e) {
      Alert.alert('Could not post', e instanceof Error ? e.message : 'Try again.');
    } finally {
      setPosting(false);
    }
  }

  return (
    <Screen padded={false}>
      <ScreenHeader
        title="Social"
        subtitle="Share watch ideas with people you follow"
        actions={[
          { icon: 'people-outline', onPress: () => router.push('/social/discover') },
          { icon: 'add-circle-outline', onPress: () => setComposeOpen(true) },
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
          renderItem={({ item }) => <PostCard post={item} />}
          ListEmptyComponent={
            <View style={styles.empty}>
              <EmptyState
                title="Your feed is quiet"
                description={
                  followingIds.length === 0
                    ? 'Follow other collectors to see their watch ideas, or share your first thought.'
                    : 'Share a watch idea or wait for posts from people you follow.'
                }
              />
              <View style={styles.emptyActions}>
                <PrimaryButton
                  label="Find collectors"
                  onPress={() => router.push('/social/discover')}
                  variant="secondary"
                />
                <PrimaryButton label="Share an idea" onPress={() => setComposeOpen(true)} />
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
            <Text style={styles.modalTitle}>Share an idea</Text>
            <View style={{ width: 52 }} />
          </View>

          <ScrollView contentContainerStyle={styles.modalBody} keyboardShouldPersistTaps="handled">
            <TextInput
              placeholder="What's on your wrist radar? Hot takes, grail picks, buying advice..."
              placeholderTextColor={colors.textMuted}
              value={content}
              onChangeText={setContent}
              style={styles.composeInput}
              multiline
              maxLength={500}
              autoFocus
            />
            <Text style={styles.charCount}>{content.length}/500</Text>

            <Text style={styles.attachLabel}>Attach a watch (optional)</Text>
            <TextInput
              placeholder="Search catalog to attach"
              placeholderTextColor={colors.textMuted}
              value={watchSearch}
              onChangeText={setWatchSearch}
              style={styles.watchSearch}
              autoCapitalize="none"
            />
            <View style={styles.watchChips}>
              {filteredWatches.map((w) => {
                const active = selectedWatchId === w.id;
                return (
                  <Pressable
                    key={w.id}
                    onPress={() => setSelectedWatchId(active ? null : w.id)}
                    style={[styles.chip, active && styles.chipActive]}
                  >
                    <Text style={[styles.chipText, active && styles.chipTextActive]}>
                      {w.brand} {w.model}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <PrimaryButton
              label="Post"
              onPress={handlePost}
              loading={posting}
              disabled={!content.trim()}
            />
          </ScrollView>
        </View>
      </Modal>
    </Screen>
  );
}

const styles = StyleSheet.create({
  skeletonWrap: { paddingHorizontal: spacing.lg, gap: spacing.md },
  list: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xxl, gap: spacing.md },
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
    minHeight: 140,
    textAlignVertical: 'top',
  },
  charCount: { ...typography.caption, color: colors.textMuted, textAlign: 'right' },
  attachLabel: {
    ...typography.micro,
    color: colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  watchSearch: {
    ...typography.body,
    color: colors.textPrimary,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  watchChips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    backgroundColor: colors.surface,
  },
  chipActive: { borderColor: colors.gold, backgroundColor: colors.surfaceElevated },
  chipText: { ...typography.caption, color: colors.textMuted },
  chipTextActive: { color: colors.gold },
});
