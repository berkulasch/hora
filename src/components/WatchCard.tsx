import { BlurView } from 'expo-blur';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Platform, StyleSheet, Text, View } from 'react-native';
import Animated, { ZoomIn } from 'react-native-reanimated';
import { Aperture } from '@/components/Aperture';
import { Icon } from '@/components/Icon';
import { PressableScale } from '@/components/ui/PressableScale';
import { colors, fonts, radius, shadows, spacing, springs, typography } from '@/theme';
import { Watch, WatchPhoto } from '@/types';
import { formatPrice } from '@/utils/format';
import { resolveWatchCoverUri } from '@/utils/watchCover';
import { cleanModelName } from '@/utils/watchName';

// Grid card photo height. The card itself sizes to its text, and cards in the
// same grid row stretch to match, so one-line names don't leave a gap.
export const WATCH_CARD_IMAGE_HEIGHT = 172;

export type WatchCardProps = {
  watch: Watch;
  onPress: () => void;
  // Grid layout
  variant?: 'grid' | 'row';
  cardWidth?: number;
  // User photos (collection only — takes precedence over community photo)
  userPhotos?: WatchPhoto[];
  coverPhotoId?: string;
  // A community_photos.imageUrl this owner explicitly picked as their
  // collection cover — takes priority over userPhotos/coverPhotoId. Resolved
  // by the caller (the collection_item only stores the photo's id) via the
  // same helper Watch Detail's hero uses, so the two can never disagree.
  selectedCommunityPhotoUrl?: string | null;
  // Explore-only actions
  wishlisted?: boolean;
  collected?: boolean;
  pending?: boolean;
  onToggleWishlist?: () => void;
  onAddToCollection?: () => void;
  // Collection-only price
  showPrice?: boolean;
};

export function watchCardTitle(watch: Watch): string {
  // Older AI identifications stored asides like "(two-tone, rectangular)" in
  // the name; cards show only the name itself.
  const model = cleanModelName(watch.model);
  const collection = watch.collection ? cleanModelName(watch.collection) : '';
  if (!collection) return model;
  const lastWord = model.split(' ').at(-1);
  if (!lastWord || lastWord === model) return model;
  // When the model name already contains the collection (e.g. "Seamaster Diver 300M" ⊇ "Diver 300M"),
  // return the model directly instead of producing a redundant "Diver 300M 300M".
  if (model.includes(collection)) return model;
  return `${collection} ${lastWord}`;
}

function resolveImageUri(
  watch: Watch,
  userPhotos?: WatchPhoto[],
  coverPhotoId?: string,
  selectedCommunityPhotoUrl?: string | null,
): string | null {
  return resolveWatchCoverUri({
    communityPhotoUrl: watch.community.communityPhotoUrl,
    userPhotos,
    coverPhotoId,
    selectedCommunityPhotoUrl,
  });
}

/** Shown when no one has photographed this reference yet. */
function AwaitingPhoto({ compact = false }: { compact?: boolean }) {
  return (
    <View style={styles.awaiting}>
      <Aperture size={compact ? 22 : 34} tint={colors.goldBorder} />
      {!compact && <Text style={styles.awaitingText}>Awaiting photography</Text>}
    </View>
  );
}

export function WatchCard({
  watch,
  onPress,
  variant = 'grid',
  cardWidth,
  userPhotos,
  coverPhotoId,
  selectedCommunityPhotoUrl,
  wishlisted = false,
  collected = false,
  pending = false,
  onToggleWishlist,
  onAddToCollection,
  showPrice = false,
}: WatchCardProps) {
  const imageUri = resolveImageUri(watch, userPhotos, coverPhotoId, selectedCommunityPhotoUrl);
  const estimatedValue = watch.price.msrp ?? watch.price.marketPriceUsd;
  const hasValue = showPrice && estimatedValue != null && estimatedValue > 0;

  // ── Row variant (Wishlist section, Collection list view) ────────────────────
  if (variant === 'row') {
    return (
      <PressableScale
        onPress={onPress}
        scaleTo={0.98}
        style={styles.row}
        accessibilityRole="button"
        accessibilityLabel={`${watch.brand} ${watchCardTitle(watch)}`}
      >
        <View style={styles.rowImageWrap}>
          {imageUri ? (
            <Image source={imageUri} style={StyleSheet.absoluteFill} contentFit="cover" transition={250} />
          ) : (
            <AwaitingPhoto compact />
          )}
        </View>
        <View style={styles.rowText}>
          <Text style={styles.brand} numberOfLines={1}>
            {watch.brand}
          </Text>
          <Text style={styles.rowModel} numberOfLines={1}>
            {watchCardTitle(watch)}
          </Text>
        </View>
        {hasValue ? (
          <Text style={styles.rowPrice} numberOfLines={1}>
            {formatPrice(estimatedValue, watch.price.currency)}
          </Text>
        ) : (
          <Icon name="chevron-forward" size={16} color={colors.textMuted} />
        )}
      </PressableScale>
    );
  }

  // ── Grid variant (Explore + Collection) ─────────────────────────────────────
  return (
    <PressableScale
      onPress={onPress}
      scaleTo={0.97}
      style={[styles.card, shadows.md, { width: cardWidth }]}
      accessibilityRole="button"
      accessibilityLabel={`${watch.brand} ${watchCardTitle(watch)}`}
    >
      <View style={styles.imageWrap}>
        {imageUri ? (
          <Image source={imageUri} style={StyleSheet.absoluteFill} contentFit="cover" transition={300} />
        ) : (
          <AwaitingPhoto />
        )}
        <LinearGradient
          pointerEvents="none"
          colors={['rgba(21,21,23,0)', colors.surface]}
          locations={[0.55, 1]}
          style={StyleSheet.absoluteFill}
        />

        {onToggleWishlist != null && (
          <PressableScale
            onPress={onToggleWishlist}
            disabled={pending}
            hitSlop={10}
            scaleTo={0.85}
            haptic="select"
            accessibilityRole="button"
            accessibilityLabel={wishlisted ? 'Remove from wishlist' : 'Add to wishlist'}
            style={[styles.wishlistBtn, wishlisted && styles.wishlistBtnActive]}
          >
            {Platform.OS === 'ios' ? (
              <BlurView intensity={30} tint="dark" style={[StyleSheet.absoluteFill, styles.round]} />
            ) : null}
            {/* Remount on toggle so the heart pops. */}
            <Animated.View key={wishlisted ? 'on' : 'off'} entering={ZoomIn.springify().damping(springs.bouncy.damping)}>
              <Icon
                name={wishlisted ? 'heart' : 'heart-outline'}
                size={16}
                color={wishlisted ? colors.gold : colors.textPrimary}
              />
            </Animated.View>
          </PressableScale>
        )}
      </View>

      <View style={styles.info}>
        <Text numberOfLines={1} style={styles.brand}>
          {watch.brand}
        </Text>
        <Text numberOfLines={2} style={styles.model}>
          {watchCardTitle(watch)}
        </Text>

        <View style={styles.footer}>
          <View style={styles.meta}>
            {watch.community.ratingAverage > 0 && (
              <>
                <Icon name="star" size={11} color={colors.gold} />
                <Text style={styles.metaStrong}>{watch.community.ratingAverage.toFixed(1)}</Text>
                <View style={styles.metaDot} />
              </>
            )}
            {/* On shelves · on wishlists */}
            <View
              style={styles.metaStat}
              accessible
              accessibilityLabel={`${watch.community.collectorsCount} on shelves`}
            >
              <Icon name="people-outline" size={12} color={colors.textMuted} />
              <Text style={styles.metaText}>{watch.community.collectorsCount}</Text>
            </View>
            <View style={styles.metaDot} />
            <View
              style={styles.metaStat}
              accessible
              accessibilityLabel={`${watch.community.wishlistCount} on wishlists`}
            >
              <Icon name="heart-outline" size={12} color={colors.textMuted} />
              <Text style={styles.metaText}>{watch.community.wishlistCount}</Text>
            </View>
          </View>

          {onAddToCollection != null ? (
            <PressableScale
              onPress={onAddToCollection}
              disabled={pending}
              hitSlop={8}
              scaleTo={0.85}
              haptic="press"
              accessibilityRole="button"
              accessibilityLabel={collected ? 'In your shelf' : 'Add to shelf'}
              style={[styles.plusBtn, collected && styles.plusBtnActive]}
            >
              <Animated.View key={collected ? 'on' : 'off'} entering={ZoomIn.springify().damping(springs.bouncy.damping)}>
                <Icon
                  name={collected ? 'checkmark' : 'add'}
                  size={collected ? 13 : 15}
                  color={collected ? colors.textInverse : colors.goldLight}
                />
              </Animated.View>
            </PressableScale>
          ) : hasValue ? (
            <Text style={styles.price} numberOfLines={1}>
              {formatPrice(estimatedValue, watch.price.currency)}
            </Text>
          ) : null}
        </View>
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  // Grid variant
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  imageWrap: {
    height: WATCH_CARD_IMAGE_HEIGHT,
    backgroundColor: colors.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  awaiting: { flex: 1, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center', gap: spacing.sm },
  awaitingText: { ...typography.micro, color: colors.textMuted, fontSize: 9 },
  info: { flex: 1, paddingHorizontal: spacing.md, paddingBottom: spacing.md, marginTop: -spacing.sm },
  brand: { ...typography.eyebrow, fontSize: 15, letterSpacing: 1.4, lineHeight: 18, marginBottom: 2 },
  model: {
    fontFamily: fonts.displaySemiBold,
    fontSize: 23,
    lineHeight: 25,
    color: colors.textPrimary,
    marginBottom: spacing.sm,
  },
  footer: { flexDirection: 'row', alignItems: 'center', marginTop: 'auto' },
  meta: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 4 },
  metaStrong: { ...typography.caption, fontSize: 12, fontFamily: fonts.bodySemiBold, color: colors.goldLight },
  metaText: { ...typography.caption, fontSize: 12, color: colors.textMuted },
  metaStat: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  metaDot: { width: 2, height: 2, borderRadius: 1, backgroundColor: colors.textMuted, marginHorizontal: 3 },
  price: { ...typography.captionStrong, color: colors.goldLight, fontVariant: ['tabular-nums'] },
  round: { borderRadius: radius.pill },
  wishlistBtn: {
    position: 'absolute',
    top: spacing.sm,
    right: spacing.sm,
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: Platform.OS === 'ios' ? 'rgba(10,10,11,0.25)' : 'rgba(10,10,11,0.6)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(242,238,230,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  wishlistBtnActive: { borderColor: colors.goldBorder },
  plusBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.goldBorder,
    backgroundColor: colors.goldWash,
    alignItems: 'center',
    justifyContent: 'center',
  },
  plusBtnActive: { backgroundColor: colors.gold, borderColor: colors.goldLight },

  // Row variant
  row: {
    flexDirection: 'row',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    padding: spacing.md,
    alignItems: 'center',
  },
  rowImageWrap: {
    width: 68,
    height: 68,
    borderRadius: radius.md,
    overflow: 'hidden',
    backgroundColor: colors.surfaceElevated,
  },
  rowText: { flex: 1, gap: 1 },
  rowModel: { fontFamily: fonts.displaySemiBold, fontSize: 19, lineHeight: 22, color: colors.textPrimary },
  rowPrice: { ...typography.captionStrong, color: colors.goldLight, fontVariant: ['tabular-nums'] },
});
