import { Image } from 'expo-image';
import { StyleSheet, Text, View } from 'react-native';
import { Icon, IconName } from '@/components/Icon';
import { PressableScale } from '@/components/ui/PressableScale';
import { watchCardTitle } from '@/components/WatchCard';
import { WatchName } from '@/components/watch/WatchName';
import { colors, radius, spacing, typography } from '@/theme';
import { Watch } from '@/types';

/**
 * `metric` is the number that earned the place ("14", "8.6"); `icon` says what
 * it counts, in the same icon-and-number language as the watch cards.
 * `label` spells it out for screen readers ("14 wishlists").
 */
export type RankItem = { watch: Watch; metric: string; icon?: IconName; label?: string };

/**
 * A short ranked list (Most wanted, Top rated): position, thumbnail, name,
 * and the number that earned the place. The rank is real information, so it
 * is set plainly in tabular figures.
 */
export function RankList({
  title,
  items,
  onOpen,
}: {
  title: string;
  items: RankItem[];
  onOpen: (watch: Watch) => void;
}) {
  if (items.length === 0) return null;
  return (
    <View>
      <Text style={styles.title}>{title}</Text>
      <View style={styles.list}>
        {items.map((it, i) => {
          const model = watchCardTitle(it.watch);
          const photo = it.watch.community.communityPhotoUrl;
          return (
            <PressableScale
              key={it.watch.id}
              onPress={() => onOpen(it.watch)}
              scaleTo={0.98}
              style={[styles.row, i > 0 && styles.rowDivider]}
              accessibilityRole="button"
              accessibilityLabel={`Number ${i + 1}: ${it.watch.brand} ${model}, ${it.label ?? it.metric}`}
            >
              <Text style={styles.rank}>{i + 1}</Text>
              <View style={styles.thumb}>
                {photo ? <Image source={photo} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} /> : null}
              </View>
              <WatchName brand={it.watch.brand} model={model} style={styles.name} />
              <View style={styles.metricWrap}>
                {it.icon ? <Icon name={it.icon} size={14} color={colors.gold} /> : null}
                <Text style={styles.metric} numberOfLines={1}>
                  {it.metric}
                </Text>
              </View>
            </PressableScale>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  title: { ...typography.title, color: colors.textPrimary },
  list: { marginTop: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 64, paddingVertical: spacing.sm },
  rowDivider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  rank: { ...typography.money, fontSize: 15, lineHeight: 20, width: 20, color: colors.textMuted },
  thumb: {
    width: 48,
    height: 48,
    borderRadius: radius.md,
    overflow: 'hidden',
    backgroundColor: colors.surfaceElevated,
  },
  name: { flex: 1 },
  metricWrap: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  metric: { ...typography.money, fontSize: 15, lineHeight: 20, color: colors.textPrimary },
});
