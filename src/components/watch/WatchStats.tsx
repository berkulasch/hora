import { StyleSheet, Text, View } from 'react-native';
import { Icon, IconName } from '@/components/Icon';
import { colors, spacing, typography } from '@/theme';
import { Watch } from '@/types';
import { formatRating } from '@/utils/format';

/** The icon that stands for each community number, everywhere in the app. */
export const STAT_ICONS = {
  rating: 'star',
  wishlists: 'heart',
  owners: 'watch-outline',
  reviews: 'chatbubble-outline',
} as const satisfies Record<string, IconName>;

const SIZES = {
  sm: { icon: 11, font: 12, line: 16, gap: spacing.md },
  lg: { icon: 13, font: 15, line: 20, gap: spacing.lg },
} as const;

/**
 * Rating (0 until someone rates it), wishlists and owners as gold icons
 * with numbers in the money face. Shared by every watch card and the
 * Explore hero so every card shows the same three numbers in the same place.
 */
export function WatchStats({
  community,
  size = 'sm',
  rating,
}: {
  community: Watch['community'];
  size?: keyof typeof SIZES;
  /** Override the rating shown, e.g. this week's average on a rank rail. */
  rating?: string;
}) {
  const s = SIZES[size];
  const shownRating = rating ?? (community.ratingCount > 0 ? formatRating(community.ratingAverage) : null);
  const items: { key: string; icon: IconName; value: string; label: string }[] = [
    {
      key: 'r',
      icon: STAT_ICONS.rating,
      value: shownRating ?? '0',
      label: shownRating ? `Rated ${shownRating}` : 'Not rated yet',
    },
    {
      key: 'w',
      icon: STAT_ICONS.wishlists,
      value: String(community.wishlistCount),
      label: `${community.wishlistCount} on wishlists`,
    },
    {
      key: 'o',
      icon: STAT_ICONS.owners,
      value: String(community.collectorsCount),
      label: `${community.collectorsCount} on shelves`,
    },
  ];
  return (
    <View style={[styles.row, { gap: s.gap }]}>
      {items.map((it) => (
        <View key={it.key} style={styles.stat} accessible accessibilityLabel={it.label}>
          <Icon name={it.icon} size={s.icon} color={colors.gold} />
          <Text style={[styles.value, { fontSize: s.font, lineHeight: s.line }]}>{it.value}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  stat: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  value: { ...typography.money },
});
