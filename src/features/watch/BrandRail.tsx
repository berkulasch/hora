import { ReactNode, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { FadeInView } from '@/components/ui/FadeInView';
import { WatchCard } from '@/components/WatchCard';
import { fetchWatchesByBrand } from '@/services/watches';
import { fetchWatchOwners, WatchOwner } from '@/services/watchOwners';
import { colors, spacing, typography } from '@/theme';
import { Watch } from '@/types';

const CARD_W = 168;
const MAX = 12;

/**
 * Other pieces from the same maison already in the catalog, each with the
 * collector who has it (same rules as Explore). Renders nothing when the
 * brand has no other watches yet.
 */
export function BrandRail({
  brand,
  excludeId,
  onOpenWatch,
  onOpenOwner,
  fallback = null,
}: {
  brand: string;
  excludeId: string;
  onOpenWatch: (id: string) => void;
  onOpenOwner: (uid: string) => void;
  /** Shown once loaded when the brand has nothing else to show. */
  fallback?: ReactNode;
}) {
  const [state, setState] = useState<{ key: string; watches: Watch[]; owners: Record<string, WatchOwner> } | null>(
    null,
  );
  const key = `${brand}:${excludeId}`;

  useEffect(() => {
    let cancelled = false;
    fetchWatchesByBrand(brand)
      .then(async (list) => {
        // Pieces with a photo first; the rest still show their placeholder.
        const others = list
          .filter((w) => String(w.id) !== excludeId)
          .sort((a, b) => Number(!!b.community.communityPhotoUrl) - Number(!!a.community.communityPhotoUrl))
          .slice(0, MAX);
        const owners = await fetchWatchOwners(others.map((w) => String(w.id)));
        if (!cancelled) setState({ key: `${brand}:${excludeId}`, watches: others, owners });
      })
      .catch(() => {
        if (!cancelled) setState({ key: `${brand}:${excludeId}`, watches: [], owners: {} });
      });
    return () => {
      cancelled = true;
    };
  }, [brand, excludeId]);

  const loaded = state?.key === key;
  const watches = loaded ? state.watches : [];
  if (watches.length === 0) return loaded ? <>{fallback}</> : null;

  return (
    <View>
      <Text style={styles.label}>More from {brand}</Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.rail}
        style={styles.bleed}
        decelerationRate="fast"
        snapToInterval={CARD_W + spacing.md}
      >
        {watches.map((w, i) => (
          <FadeInView key={w.id} index={i} variant="fade">
            <WatchCard
              watch={w}
              cardWidth={CARD_W}
              onPress={() => onOpenWatch(String(w.id))}
              owner={state?.owners[String(w.id)]}
              onOpenOwner={onOpenOwner}
            />
          </FadeInView>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  label: { ...typography.captionStrong, color: colors.textSecondary, marginBottom: spacing.sm },
  bleed: { marginHorizontal: -spacing.xl },
  rail: { paddingHorizontal: spacing.xl, gap: spacing.md, alignItems: 'stretch' },
});
