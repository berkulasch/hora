import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radius, spacing, typography } from '@/theme';
import { Watch, WatchPhoto } from '@/types';
import { formatPrice, formatUsd } from '@/utils/format';

// Grid card dimensions — shared constants so callers can size skeleton/placeholders
export const WATCH_CARD_IMAGE_HEIGHT = 130;
export const WATCH_CARD_HEIGHT = 248;

export type WatchCardProps = {
  watch: Watch;
  onPress: () => void;
  // Grid layout
  variant?: 'grid' | 'row';
  cardWidth?: number;
  // User photos (collection only — takes precedence over community photo)
  userPhotos?: WatchPhoto[];
  coverPhotoId?: string;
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
  if (!watch.collection) return watch.model;
  const lastWord = watch.model.split(' ').at(-1);
  if (!lastWord || lastWord === watch.model) return watch.model;
  // When the model name already contains the collection (e.g. "Seamaster Diver 300M" ⊇ "Diver 300M"),
  // return the model directly instead of producing a redundant "Diver 300M 300M".
  if (watch.model.includes(watch.collection)) return watch.model;
  return `${watch.collection} ${lastWord}`;
}

function resolveImageUri(
  watch: Watch,
  userPhotos?: WatchPhoto[],
  coverPhotoId?: string,
): string | null {
  if (userPhotos && userPhotos.length > 0) {
    const cover = coverPhotoId ? userPhotos.find((p) => p.id === coverPhotoId) : null;
    return (cover ?? userPhotos[0]).uri;
  }
  return watch.community.communityPhotoUrl;
}

export function WatchCard({
  watch,
  onPress,
  variant = 'grid',
  cardWidth,
  userPhotos,
  coverPhotoId,
  wishlisted = false,
  collected = false,
  pending = false,
  onToggleWishlist,
  onAddToCollection,
  showPrice = false,
}: WatchCardProps) {
  // ── Row variant (Wishlist section, Collection list view) ────────────────────
  if (variant === 'row') {
    const imageUri = resolveImageUri(watch, userPhotos, coverPhotoId);
    const estimatedValue = watch.price.msrp ?? watch.price.marketPriceUsd;
    return (
      <Pressable
        onPress={onPress}
        style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      >
        <View style={styles.rowImageWrap}>
          {imageUri ? (
            <Image source={imageUri} style={styles.rowImage} contentFit="cover" transition={150} />
          ) : (
            <View style={styles.rowImage} />
          )}
        </View>
        <View style={styles.rowText}>
          <Text style={styles.rowBrand}>{watch.brand}</Text>
          <Text style={styles.rowModel} numberOfLines={1}>
            {watchCardTitle(watch)}
          </Text>
          <View style={styles.rowMetaRow}>
            <Text style={styles.rowRef} numberOfLines={1}>
              {watch.reference}
            </Text>
            {showPrice && estimatedValue != null && estimatedValue > 0 && (
              <Text style={styles.rowPrice} numberOfLines={1}>
                {formatPrice(estimatedValue, watch.price.currency)}
              </Text>
            )}
          </View>
        </View>
      </Pressable>
    );
  }

  // ── Grid variant (Explore + Collection) ─────────────────────────────────────
  const imageUri = resolveImageUri(watch, userPhotos, coverPhotoId);
  const estimatedValue = watch.price.msrp ?? watch.price.marketPriceUsd;

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => ({
        width: cardWidth,
        height: WATCH_CARD_HEIGHT,
        backgroundColor: colors.surface,
        borderRadius: radius.lg,
        borderWidth: 1,
        borderColor: colors.border,
        overflow: 'hidden',
        opacity: pressed ? 0.85 : 1,
      })}
    >
      {/* ── Photo / placeholder ── */}
      <View
        style={{
          width: cardWidth,
          height: WATCH_CARD_IMAGE_HEIGHT,
          backgroundColor: colors.surfaceElevated,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {imageUri ? (
          <Image
            source={imageUri}
            style={{ width: cardWidth, height: WATCH_CARD_IMAGE_HEIGHT }}
            contentFit="cover"
            transition={150}
          />
        ) : (
          <View style={{ alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.lg }}>
            <Ionicons name="camera-outline" size={38} color="#8A8A8A" />
            <View style={{ alignItems: 'center', gap: spacing.xs }}>
              <Text
                style={{
                  ...typography.caption,
                  color: colors.textPrimary,
                  fontWeight: '600',
                  textAlign: 'center',
                }}
              >
                No Community Photo Yet
              </Text>
              <Text
                style={{
                  ...typography.micro,
                  color: '#B0B0B0',
                  textAlign: 'center',
                  letterSpacing: 0,
                }}
              >
                Be the first collector to upload a photo.
              </Text>
            </View>
          </View>
        )}

        {/* Heart button — Explore only */}
        {onToggleWishlist != null && (
          <Pressable
            onPress={onToggleWishlist}
            disabled={pending}
            hitSlop={8}
            style={styles.heartBtn}
          >
            <Ionicons
              name={wishlisted ? 'heart' : 'heart-outline'}
              size={15}
              color={wishlisted ? colors.danger : colors.textMuted}
            />
          </Pressable>
        )}
      </View>

      {/* ── Info ── */}
      <View style={{ flex: 1, padding: spacing.md }}>
        <Text
          numberOfLines={1}
          style={{
            ...typography.micro,
            color: colors.gold,
            textTransform: 'uppercase',
            marginBottom: 3,
          }}
        >
          {watch.brand}
        </Text>

        <Text numberOfLines={1} style={{ ...typography.bodyStrong, color: colors.textPrimary }}>
          {watchCardTitle(watch)}
        </Text>

        <Text
          numberOfLines={1}
          style={{ ...typography.caption, color: colors.textMuted, marginTop: 2 }}
        >
          {watch.reference}
        </Text>

        {/* Bottom row: rating + collectors + right action */}
        <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 'auto' }}>
          <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <Ionicons name="star" size={13} color={colors.gold} />
            {watch.community.ratingAverage > 0 && (
              <Text style={{ ...typography.caption, color: colors.textMuted }}>
                {watch.community.ratingAverage.toFixed(1)}
              </Text>
            )}
            <Ionicons
              name="people-outline"
              size={13}
              color={colors.textMuted}
              style={{ marginLeft: 6 }}
            />
            <Text style={{ ...typography.caption, color: colors.textMuted }}>
              {watch.community.collectorsCount}
            </Text>
          </View>

          {onAddToCollection != null ? (
            /* Explore: add-to-collection toggle */
            <Pressable
              onPress={onAddToCollection}
              disabled={pending}
              hitSlop={6}
              style={styles.plusBtn}
            >
              <Ionicons
                name={collected ? 'checkmark-circle' : 'add-circle-outline'}
                size={18}
                color={collected ? colors.success : colors.textMuted}
              />
            </Pressable>
          ) : showPrice && estimatedValue != null && estimatedValue > 0 ? (
            /* Collection: estimated market value */
            <Text style={{ ...typography.micro, color: colors.textMuted, letterSpacing: 0 }}>
              {formatPrice(estimatedValue, watch.price.currency)}
            </Text>
          ) : null}
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // Row variant
  row: {
    flexDirection: 'row',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    alignItems: 'center',
  },
  rowImageWrap: {
    width: 64,
    height: 64,
    borderRadius: radius.md,
    overflow: 'hidden',
    backgroundColor: colors.surfaceElevated,
  },
  rowImage: { width: 64, height: 64, backgroundColor: colors.surfaceElevated },
  rowText: { flex: 1, gap: 2 },
  rowBrand: { ...typography.micro, color: colors.gold, textTransform: 'uppercase' },
  rowModel: { ...typography.bodyStrong, color: colors.textPrimary },
  rowMetaRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  rowRef: { ...typography.caption, color: colors.textMuted, flex: 1 },
  rowPrice: { ...typography.micro, color: colors.textMuted, letterSpacing: 0 },
  // Grid variant
  heartBtn: {
    position: 'absolute',
    top: spacing.sm,
    right: spacing.sm,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(13,13,13,0.65)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  plusBtn: {
    width: 28,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.85 },
});
