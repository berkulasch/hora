import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radius, spacing, typography } from '@/theme';
import { Review } from '@/types';

const LONG_REVIEW_THRESHOLD = 220;
const COLLAPSED_LINES = 4;

function initialsOf(name: string): string {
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

function formatReviewDate(ms: number): string {
  return new Date(ms).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

type Props = {
  review: Review;
  currentUserId?: string;
  onEdit?: () => void;
  onDelete?: () => void;
};

export function ReviewCard({ review, currentUserId, onEdit, onDelete }: Props) {
  const router = useRouter();
  const [expanded, setExpanded] = useState(false);
  const isOwn = review.userId === currentUserId;
  const author = review.author;
  const displayName = author?.displayName || author?.username || 'WristShelf collector';
  const isLong = review.review.length > LONG_REVIEW_THRESHOLD;

  function openAuthorProfile() {
    router.push({ pathname: '/user/[id]', params: { id: review.userId } });
  }

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <Pressable onPress={openAuthorProfile} hitSlop={4}>
          <View style={styles.avatar}>
            {author?.photoURL ? (
              <Image source={{ uri: author.photoURL }} style={styles.avatarImage} />
            ) : (
              <Text style={styles.avatarText}>{initialsOf(displayName)}</Text>
            )}
          </View>
        </Pressable>

        <Pressable style={styles.identity} onPress={openAuthorProfile} hitSlop={4}>
          <Text style={styles.name} numberOfLines={1}>
            {displayName}
          </Text>
          <Text style={styles.date}>{formatReviewDate(review.updatedAt)}</Text>
        </Pressable>

        <View style={styles.headerRight}>
          <View style={styles.ratingBadge}>
            <Ionicons name="star" size={12} color={colors.gold} />
            <Text style={styles.ratingText}>{review.rating} / 10</Text>
          </View>
          {isOwn && (onEdit || onDelete) && (
            <View style={styles.ownerActions}>
              {onEdit && (
                <Pressable onPress={onEdit} hitSlop={8}>
                  <Ionicons name="create-outline" size={15} color={colors.textMuted} />
                </Pressable>
              )}
              {onDelete && (
                <Pressable onPress={onDelete} hitSlop={8}>
                  <Ionicons name="trash-outline" size={15} color={colors.danger} />
                </Pressable>
              )}
            </View>
          )}
        </View>
      </View>

      <Text
        style={styles.body}
        numberOfLines={isLong && !expanded ? COLLAPSED_LINES : undefined}
      >
        {review.review}
      </Text>
      {isLong && (
        <Pressable onPress={() => setExpanded((v) => !v)} hitSlop={4}>
          <Text style={styles.readMore}>{expanded ? 'Show less' : 'Read more'}</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.sm,
  },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.goldSubtle,
    borderWidth: 1,
    borderColor: colors.goldMuted,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarImage: { width: '100%', height: '100%' },
  avatarText: { ...typography.captionStrong, color: colors.gold },
  identity: { flex: 1, gap: 1 },
  name: { ...typography.bodyStrong, color: colors.textPrimary },
  date: { ...typography.micro, color: colors.textMuted },
  headerRight: { alignItems: 'flex-end', gap: 6 },
  ratingBadge: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  ratingText: { ...typography.caption, color: colors.gold, fontWeight: '700' },
  ownerActions: { flexDirection: 'row', gap: spacing.sm },
  body: { ...typography.body, color: colors.textSecondary, lineHeight: 20 },
  readMore: { ...typography.caption, color: colors.gold, fontWeight: '600' },
});
