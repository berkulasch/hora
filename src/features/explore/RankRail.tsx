import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Aperture } from '@/components/Aperture';
import { Icon, IconName } from '@/components/Icon';
import { FadeInView } from '@/components/ui/FadeInView';
import { PressableScale } from '@/components/ui/PressableScale';
import { watchCardTitle } from '@/components/WatchCard';
import { colors, radius, shadows, spacing, typography } from '@/theme';
import { Watch } from '@/types';
import { WatchName } from '@/components/watch/WatchName';
import { WatchStats } from '@/components/watch/WatchStats';

/** `rating` (e.g. "7.0") leads the stats row on the Top rated rail. */
export type RankItem = { watch: Watch; rating?: string };

const CARD_W = 148;
const PHOTO_H = 168;

/**
 * One "week's best" list: a titled horizontal rail of ranked watches, the
 * rank set large over each photo like a chart position. Each card shows how
 * many people want the watch (heart) and own it (watch icon).
 */
export function RankRail({
  title,
  icon,
  items,
  onOpen,
}: {
  title: string;
  icon: IconName;
  items: RankItem[];
  onOpen: (watch: Watch) => void;
}) {
  if (items.length === 0) return null;
  return (
    <View style={styles.section}>
      <View style={styles.head}>
        <Icon name={icon} size={16} color={colors.gold} />
        <Text style={styles.title}>{title}</Text>
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.rail}
        style={styles.railScroll}
      >
        {items.map((it, i) => (
          <FadeInView key={it.watch.id} index={i}>
            <RankCard rank={i + 1} item={it} onPress={() => onOpen(it.watch)} />
          </FadeInView>
        ))}
      </ScrollView>
    </View>
  );
}

function RankCard({ rank, item, onPress }: { rank: number; item: RankItem; onPress: () => void }) {
  const { watch } = item;
  const { wishlistCount, collectorsCount } = watch.community;
  const photo = watch.community.communityPhotoUrl;
  return (
    <PressableScale
      onPress={onPress}
      scaleTo={0.96}
      style={[styles.card, shadows.md]}
      accessibilityRole="button"
      accessibilityLabel={`Number ${rank}: ${watch.brand} ${watchCardTitle(watch)}${item.rating ? `, rated ${item.rating}` : ''}, ${wishlistCount} likes, ${collectorsCount} owners`}
    >
      <View style={styles.photo}>
        {photo ? (
          <Image source={photo} style={StyleSheet.absoluteFill} contentFit="cover" transition={250} />
        ) : (
          <Aperture size={30} tint={colors.goldBorder} />
        )}
        <LinearGradient
          pointerEvents="none"
          colors={['rgba(10,10,11,0)', 'rgba(10,10,11,0.75)']}
          locations={[0.5, 1]}
          style={StyleSheet.absoluteFill}
        />
        <Text style={[styles.rank, rank === 1 && styles.rankFirst]}>{rank}</Text>
      </View>
      <View style={styles.meta}>
        <WatchName brand={watch.brand} model={watchCardTitle(watch)} />
        <View style={styles.stats}>
          <WatchStats community={watch.community} rating={item.rating} />
        </View>
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  section: {},
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  title: { ...typography.heading, color: colors.textPrimary },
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
  photo: {
    height: PHOTO_H,
    backgroundColor: colors.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rank: {
    ...typography.money,
    position: 'absolute',
    left: spacing.md,
    bottom: spacing.xs,
    fontSize: 34,
    lineHeight: 40,
    letterSpacing: -1,
    color: colors.textPrimary,
  },
  rankFirst: { color: colors.goldLight },
  meta: { padding: spacing.md, paddingTop: spacing.sm, gap: 1 },
  stats: { marginTop: 4 },
});
