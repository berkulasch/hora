import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
  ZoomIn,
} from 'react-native-reanimated';
import { CommentsModal } from '@/components/CommentsModal';
import { ConfirmSheet } from '@/components/ConfirmSheet';
import { Icon } from '@/components/Icon';
import { Avatar } from '@/components/ui/Avatar';
import { PressableScale } from '@/components/ui/PressableScale';
import { useToast } from '@/components/ui/Toast';
import { watchCardTitle } from '@/components/WatchCard';
import { useHiddenContent } from '@/hooks/useHiddenContent';
import { useLikes } from '@/hooks/useLikes';
import { haptics } from '@/lib/haptics';
import { reportContent } from '@/services/moderation';
import { deletePost } from '@/services/social';
import { fetchWatchesByIds } from '@/services/watches';
import { colors, fonts, gradients, radius, shadows, spacing, springs, typography } from '@/theme';
import { SocialPost, Watch } from '@/types';
import { formatPrice } from '@/utils/format';

type Props = {
  post: SocialPost;
  currentUserId: string;
  /** Pre-resolved catalog watch (batched by the feed). Fetched here if absent. */
  watch?: Watch;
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

function formatCount(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

/**
 * A watch shared from a collector's shelf: the owner's photograph with the
 * reference set over it like a catalogue plate. Double-tap the photo to like.
 */
export function WatchShareCard({ post, currentUserId, watch: watchProp }: Props) {
  const router = useRouter();
  const toast = useToast();
  const [fetched, setFetched] = useState<Watch | null>(null);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const { hiddenSet, hide } = useHiddenContent();
  const { liked, likesCount, toggle } = useLikes(post.id, currentUserId, post.likesCount ?? 0, 'post');

  const watchId = post.watchId;
  const watch = watchProp ?? (fetched?.id === watchId ? fetched : null);

  useEffect(() => {
    if (watchProp || !watchId) return;
    let cancelled = false;
    fetchWatchesByIds([watchId])
      .then((list) => {
        if (!cancelled && list[0]) setFetched(list[0]);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [watchProp, watchId]);

  // Double-tap heart burst.
  const burst = useSharedValue(0);
  const burstStyle = useAnimatedStyle(() => ({
    opacity: burst.get(),
    transform: [{ scale: 0.6 + burst.get() * 0.6 }],
  }));

  const isOwn = post.authorId === currentUserId;

  function openWatch() {
    if (watchId) router.push(`/watch/${watchId}`);
  }

  function likeFromDoubleTap() {
    haptics.press();
    if (!liked) toggle();
  }

  const doubleTap = Gesture.Tap()
    .numberOfTaps(2)
    .maxDelay(260)
    .onEnd(() => {
      burst.set(withSequence(withSpring(1, springs.bouncy), withDelay(380, withTiming(0, { duration: 260 }))));
      runOnJS(likeFromDoubleTap)();
    });
  const singleTap = Gesture.Tap()
    .requireExternalGestureToFail(doubleTap)
    .onEnd(() => {
      runOnJS(openWatch)();
    });
  const photoGesture = Gesture.Exclusive(doubleTap, singleTap);

  async function deleteOwnPost() {
    setConfirmDelete(false);
    try {
      await deletePost(post.id);
      toast.success('Removed from the feed');
    } catch (e) {
      toast.error('Could not remove', e instanceof Error ? e.message : 'Try again.');
    }
  }

  function openModerationMenu() {
    Alert.alert('This share', undefined, [
      { text: 'Hide', onPress: () => hide(post.id) },
      {
        text: 'Report',
        style: 'destructive',
        onPress: () => {
          Alert.alert(
            'Report this share?',
            'A reviewer will look at it. It stays hidden from you in the meantime.',
            [
              { text: 'Cancel', style: 'cancel' },
              {
                text: 'Report',
                style: 'destructive',
                onPress: async () => {
                  // Hide first so the reporter never has to see it again.
                  await hide(post.id);
                  try {
                    await reportContent({ reporterUid: currentUserId, targetKind: 'post', targetId: post.id });
                    toast.success('Thanks — we’ll review it');
                  } catch (e) {
                    toast.error('Could not send report', e instanceof Error ? e.message : 'Try again.');
                  }
                },
              },
            ],
          );
        },
      },
      { text: 'Cancel', style: 'cancel' },
    ]);
  }

  // After every hook, so the hook order never changes between renders.
  if (hiddenSet.has(post.id)) return null;

  const brand = watch?.brand ?? '';
  const title = watch ? watchCardTitle(watch) : '';
  const value = watch ? (watch.price.msrp ?? watch.price.marketPriceUsd) : 0;
  const commentsCount = post.commentsCount ?? 0;

  return (
    <View style={styles.card}>
      {/* Collector line */}
      <View style={styles.header}>
        <PressableScale
          onPress={() => router.push(`/users/${post.authorId}`)}
          scaleTo={0.96}
          style={styles.author}
          accessibilityRole="button"
          accessibilityLabel={`${post.authorDisplayName} profile`}
        >
          <Avatar name={post.authorDisplayName} size={36} />
          <View style={{ flex: 1 }}>
            <Text style={styles.name} numberOfLines={1}>
              {post.authorDisplayName}
            </Text>
            <Text style={styles.meta} numberOfLines={1}>
              @{post.authorUsername} · {formatRelative(post.createdAt)}
            </Text>
          </View>
        </PressableScale>
        <PressableScale
          onPress={isOwn ? () => setConfirmDelete(true) : openModerationMenu}
          hitSlop={10}
          scaleTo={0.85}
          style={styles.more}
          accessibilityRole="button"
          accessibilityLabel={isOwn ? 'Remove share' : 'More'}
        >
          <Icon name={isOwn ? 'trash-outline' : 'ellipsis-horizontal'} size={16} color={colors.textMuted} />
        </PressableScale>
      </View>

      {/* The photograph, with the reference set over it */}
      <GestureDetector gesture={photoGesture}>
        <View style={[styles.photo, shadows.lg]} accessibilityRole="imagebutton" accessibilityLabel={`${brand} ${title}`}>
          {post.imageUrl ? (
            <Image source={{ uri: post.imageUrl }} style={StyleSheet.absoluteFill} contentFit="cover" transition={350} />
          ) : null}
          <LinearGradient colors={gradients.vignette} locations={[0.5, 1]} style={StyleSheet.absoluteFill} />
          <View style={styles.plate}>
            {brand ? <Text style={styles.brand}>{brand}</Text> : null}
            {title ? (
              <Text style={styles.model} numberOfLines={2}>
                {title}
              </Text>
            ) : null}
            {watch?.reference ? <Text style={styles.reference}>Ref. {watch.reference}</Text> : null}
          </View>
          <Animated.View pointerEvents="none" style={[styles.burst, burstStyle]}>
            <Icon name="heart" size={84} color={colors.goldLight} />
          </Animated.View>
        </View>
      </GestureDetector>

      {/* Identity strip + actions */}
      <View style={styles.strip}>
        <PressableScale
          onPress={toggle}
          haptic={liked ? 'tap' : 'press'}
          scaleTo={0.85}
          hitSlop={8}
          style={styles.action}
          accessibilityRole="button"
          accessibilityLabel={liked ? 'Unlike' : 'Like'}
          accessibilityState={{ selected: liked }}
        >
          <Animated.View
            key={liked ? 'on' : 'off'}
            entering={liked ? ZoomIn.springify().damping(springs.bouncy.damping) : undefined}
          >
            <Icon name={liked ? 'heart' : 'heart-outline'} size={19} color={liked ? colors.gold : colors.textSecondary} />
          </Animated.View>
          {likesCount > 0 ? (
            <Text style={[styles.count, liked && styles.countOn]}>{formatCount(likesCount)}</Text>
          ) : null}
        </PressableScale>

        <PressableScale
          onPress={() => setCommentsOpen(true)}
          scaleTo={0.85}
          hitSlop={8}
          style={styles.action}
          accessibilityRole="button"
          accessibilityLabel="Comments"
        >
          <Icon name="chatbubble-outline" size={18} color={colors.textSecondary} />
          {commentsCount > 0 ? <Text style={styles.count}>{formatCount(commentsCount)}</Text> : null}
        </PressableScale>

        <View style={styles.facts}>
          {watch && watch.community.ratingAverage > 0 ? (
            <View style={styles.fact}>
              <Icon name="star" size={11} color={colors.gold} />
              <Text style={styles.factText}>{watch.community.ratingAverage.toFixed(1)}</Text>
            </View>
          ) : null}
          {value > 0 ? (
            <Text style={styles.value}>{formatPrice(value, watch?.price.currency)}</Text>
          ) : null}
        </View>

        <PressableScale onPress={openWatch} scaleTo={0.92} style={styles.view} accessibilityRole="button" accessibilityLabel="View watch">
          <Text style={styles.viewText}>View</Text>
          <Icon name="chevron-forward" size={12} color={colors.goldLight} />
        </PressableScale>
      </View>

      <CommentsModal
        visible={commentsOpen}
        postId={post.id}
        currentUserId={currentUserId}
        onClose={() => setCommentsOpen(false)}
        kind="post"
      />

      <ConfirmSheet
        visible={confirmDelete}
        title="Remove this share?"
        message="The watch stays on your shelf; only the feed post is removed."
        confirmLabel="Remove"
        destructive
        onConfirm={deleteOwnPost}
        onCancel={() => setConfirmDelete(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { paddingVertical: spacing.lg, gap: spacing.md },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  author: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  name: { fontFamily: fonts.displaySemiBold, fontSize: 18, lineHeight: 21, color: colors.textPrimary },
  meta: { ...typography.caption, fontSize: 12, color: colors.textMuted },
  more: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },

  photo: {
    width: '100%',
    aspectRatio: 4 / 5,
    borderRadius: radius.xl,
    overflow: 'hidden',
    backgroundColor: colors.surfaceElevated,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.hairlineGold,
  },
  plate: { position: 'absolute', left: spacing.xl, right: spacing.xl, bottom: spacing.xl },
  brand: { ...typography.eyebrow, marginBottom: 6 },
  model: { fontFamily: fonts.displaySemiBold, fontSize: 30, lineHeight: 33, color: colors.textPrimary },
  reference: { ...typography.caption, color: colors.textSecondary, marginTop: 4, fontVariant: ['tabular-nums'] },
  burst: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },

  strip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.lg,
    paddingTop: spacing.xs,
  },
  action: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  count: { ...typography.captionStrong, color: colors.textSecondary, fontVariant: ['tabular-nums'] },
  countOn: { color: colors.goldLight },
  facts: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: spacing.md },
  fact: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  factText: { ...typography.caption, color: colors.textSecondary },
  value: { fontFamily: fonts.displaySemiBold, fontSize: 18, color: colors.goldLight, fontVariant: ['tabular-nums'] },
  view: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    height: 30,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.goldBorder,
  },
  viewText: { ...typography.micro, fontSize: 10, color: colors.goldLight },
});
