import { Image } from 'expo-image';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Avatar } from '@/components/ui/Avatar';
import { FadeInView } from '@/components/ui/FadeInView';
import { PressableScale } from '@/components/ui/PressableScale';
import { watchCardTitle } from '@/components/WatchCard';
import { WatchName } from '@/components/watch/WatchName';
import { ShelfArrival } from '@/services/recentShelves';
import { colors, radius, shadows, spacing, typography } from '@/theme';
import { Watch } from '@/types';

export type ArrivalItem = ShelfArrival & { watch: Watch };

const CARD_W = 220;
const PHOTO_H = 260;

function ago(ms: number): string {
  const mins = Math.max(0, Math.round((Date.now() - ms) / 60000));
  if (mins < 60) return mins <= 1 ? 'just now' : `${mins} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  if (days < 7) return days === 1 ? 'yesterday' : `${days} days ago`;
  return new Date(ms).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}

/**
 * Explore's lead: the newest watches on other collectors' shelves, each shown
 * in its owner's own photo with who shelved it. The watch opens the watch;
 * the owner line opens their profile.
 */
export function ShelfArrivals({
  items,
  onOpenWatch,
  onOpenOwner,
  onLongPressItem,
}: {
  items: ArrivalItem[];
  onOpenWatch: (watch: Watch) => void;
  onOpenOwner: (uid: string) => void;
  /** Long-press a card: e.g. send its picture to a room. */
  onLongPressItem?: (item: ArrivalItem) => void;
}) {
  if (items.length === 0) return null;
  return (
    <View>
      <Text style={styles.title}>New on shelves</Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.rail}
        style={styles.railScroll}
        decelerationRate="fast"
        snapToInterval={CARD_W + spacing.md}
        snapToAlignment="start"
      >
        {items.map((it, i) => (
          <FadeInView key={it.itemId} index={i}>
            <ArrivalCard
              item={it}
              onOpenWatch={onOpenWatch}
              onOpenOwner={onOpenOwner}
              onLongPress={onLongPressItem && it.photoUri ? () => onLongPressItem(it) : undefined}
            />
          </FadeInView>
        ))}
      </ScrollView>
    </View>
  );
}

function ArrivalCard({
  item,
  onOpenWatch,
  onOpenOwner,
  onLongPress,
}: {
  item: ArrivalItem;
  onOpenWatch: (watch: Watch) => void;
  onOpenOwner: (uid: string) => void;
  onLongPress?: () => void;
}) {
  const { watch, owner } = item;
  const ownerName = owner.username ? `@${owner.username}` : owner.displayName || 'A collector';
  const model = watchCardTitle(watch);
  return (
    <View style={[styles.card, shadows.md]}>
      <PressableScale
        onPress={() => onOpenWatch(watch)}
        onLongPress={onLongPress}
        scaleTo={0.98}
        accessibilityRole="button"
        accessibilityLabel={`${watch.brand} ${model}, on ${ownerName}'s shelf`}
      >
        <View style={styles.photo}>
          {item.photoUri ? (
            <Image source={item.photoUri} style={StyleSheet.absoluteFill} contentFit="cover" transition={250} />
          ) : null}
        </View>
        <View style={styles.name}>
          <WatchName brand={watch.brand} model={model} />
        </View>
      </PressableScale>
      <PressableScale
        onPress={() => onOpenOwner(owner.uid)}
        scaleTo={0.97}
        style={styles.owner}
        accessibilityRole="link"
        accessibilityLabel={`Open ${ownerName}'s profile`}
      >
        <Avatar uri={owner.photoURL} name={owner.displayName || owner.username} size={22} />
        <Text style={styles.ownerText} numberOfLines={1}>
          <Text style={styles.ownerName}>{ownerName}</Text> · {ago(item.addedAt)}
        </Text>
      </PressableScale>
    </View>
  );
}

const styles = StyleSheet.create({
  title: { ...typography.title, color: colors.textPrimary },
  railScroll: { marginHorizontal: -spacing.lg, marginTop: spacing.md },
  rail: { gap: spacing.md, paddingHorizontal: spacing.lg },
  card: {
    width: CARD_W,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  photo: { height: PHOTO_H, backgroundColor: colors.surfaceElevated },
  name: { paddingHorizontal: spacing.md, paddingTop: spacing.md },
  owner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
    paddingBottom: spacing.md,
    minHeight: 44,
  },
  ownerText: { ...typography.caption, color: colors.textMuted, flex: 1 },
  ownerName: { ...typography.captionStrong, color: colors.textSecondary },
});
