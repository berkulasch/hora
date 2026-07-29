import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radius, shadows, spacing, typography } from '@/theme';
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
  // Shelf preference: use catalog stock photo instead of wrist-shot user photos
  preferStockPhoto?: boolean;
  /** A community photo the owner picked as their personal display image — wins
   * over userPhotos/coverPhotoId when set (see CollectionItem.selectedPhotoUrl). */
  selectedPhotoUrl?: string;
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

/**
 * Precedence: catalog stock (when preferred) > selected community photo >
 * the owner's own cover/first photo > stock > catalog community photo.
 * `excluding` lets a failed-to-load image be skipped so the next-best source
 * can take over.
 */
function resolveImageUri(
  watch: Watch,
  userPhotos?: WatchPhoto[],
  coverPhotoId?: string,
  preferStockPhoto?: boolean,
  selectedPhotoUrl?: string,
  excluding?: string | null,
): string | null {
  if (preferStockPhoto && watch.community.stockPhotoUrl && watch.community.stockPhotoUrl !== excluding) {
    return watch.community.stockPhotoUrl;
  }
  if (selectedPhotoUrl && selectedPhotoUrl !== excluding) return selectedPhotoUrl;
  if (userPhotos && userPhotos.length > 0) {
    const cover = coverPhotoId ? userPhotos.find((p) => p.id === coverPhotoId) : null;
    const uri = (cover ?? userPhotos[0]).uri;
    if (uri !== excluding) return uri;
  }
  if (watch.community.stockPhotoUrl && watch.community.stockPhotoUrl !== excluding) {
    return watch.community.stockPhotoUrl;
  }
  if (watch.community.communityPhotoUrl && watch.community.communityPhotoUrl !== excluding) {
    return watch.community.communityPhotoUrl;
  }
  return null;
}

export function WatchCard({
  watch,
  onPress,
  variant = 'grid',
  cardWidth,
  userPhotos,
  coverPhotoId,
  preferStockPhoto = false,
  selectedPhotoUrl,
  wishlisted = false,
  collected = false,
  pending = false,
  onToggleWishlist,
  onAddToCollection,
  showPrice = false,
}: WatchCardProps) {
  // Tracks a source that just failed to load so we fall back to the next-best
  // one (e.g. a selected community photo that was since removed).
  const [failedUri, setFailedUri] = useState<string | null>(null);

  // ── Row variant (Wishlist section, Collection list view) ────────────────────
  if (variant === 'row') {
    const imageUri = resolveImageUri(
      watch,
      userPhotos,
      coverPhotoId,
      preferStockPhoto,
      selectedPhotoUrl,
      failedUri,
    );
    const estimatedValue = watch.price.msrp ?? watch.price.marketPriceUsd;
    return (
      <Pressable
        onPress={onPress}
        style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      >
        <View style={styles.rowImageWrap}>
          {imageUri ? (
            <Image
              source={imageUri}
              style={styles.rowImage}
              contentFit="cover"
              transition={150}
              onError={() => setFailedUri(imageUri)}
            />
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
  const imageUri = resolveImageUri(
    watch,
    userPhotos,
    coverPhotoId,
    preferStockPhoto,
    selectedPhotoUrl,
    failedUri,
  );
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
        borderColor: colors.borderSubtle,
        overflow: 'hidden',
        opacity: pressed ? 0.9 : 1,
        ...shadows.sm,
      })}
    >
      {/* Gold accent rule */}
      <View style={styles.cardAccent} />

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
            onError={() => setFailedUri(imageUri)}
          />
        ) : (
          <View style={{ alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.lg }}>
            <Ionicons name="camera-outline" size={32} color={colors.textMuted} />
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
                  color: colors.textMuted,
                  textAlign: 'center',
                  letterSpacing: 0,
                }}
              >
                Be the first collector to upload a photo.
              </Text>
            </View>
          </View>
        )}

        {/* Wishlist — Explore only */}
        {onToggleWishlist != null && (
          <Pressable
            onPress={onToggleWishlist}
            disabled={pending}
            hitSlop={10}
            style={({ pressed }) => [
              styles.wishlistBtn,
              wishlisted && styles.wishlistBtnActive,
              pressed && styles.wishlistBtnPressed,
            ]}
          >
            <Ionicons
              name={wishlisted ? 'heart' : 'heart-outline'}
              size={17}
              color={wishlisted ? colors.gold : colors.textMuted}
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
              <Text style={{ ...typography.caption, color: colors.goldMuted, fontFamily: 'Montserrat_600SemiBold' }}>
                {watch.community.ratingAverage.toFixed(1)}/10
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
              style={({ pressed }) => [
                styles.plusBtn,
                collected && styles.plusBtnActive,
                pressed && styles.plusBtnPressed,
              ]}
            >
              <Ionicons
                name={collected ? 'checkmark' : 'add'}
                size={collected ? 14 : 16}
                color={collected ? colors.textInverse : colors.gold}
              />
            </Pressable>
          ) : showPrice && estimatedValue != null && estimatedValue > 0 ? (
            /* Collection: estimated market value */
            <Text style={{ ...typography.micro, color: colors.goldMuted, letterSpacing: 0 }}>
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
    borderColor: colors.borderSubtle,
    borderLeftWidth: 3,
    borderLeftColor: colors.goldMuted,
    padding: spacing.md,
    alignItems: 'center',
    ...shadows.sm,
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
  rowPrice: { ...typography.micro, color: colors.goldMuted, letterSpacing: 0 },
  cardAccent: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 2,
    backgroundColor: colors.gold,
    zIndex: 1,
  },
  // Grid variant — wishlist control
  wishlistBtn: {
    position: 'absolute',
    top: spacing.sm,
    right: spacing.sm,
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(255, 255, 255, 0.94)',
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadows.sm,
  },
  wishlistBtnActive: {
    backgroundColor: colors.goldSubtle,
    borderColor: colors.goldMuted,
  },
  wishlistBtnPressed: {
    opacity: 0.82,
    transform: [{ scale: 0.96 }],
  },
  plusBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.goldBorder,
    backgroundColor: colors.goldWash,
    alignItems: 'center',
    justifyContent: 'center',
  },
  plusBtnActive: {
    backgroundColor: colors.gold,
    borderColor: colors.gold,
  },
  plusBtnPressed: { opacity: 0.85 },
  pressed: { opacity: 0.85 },
});
