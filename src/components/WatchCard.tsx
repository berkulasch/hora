import { BlurView } from 'expo-blur';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Platform, StyleSheet, Text, View } from 'react-native';
import Animated, { ZoomIn } from 'react-native-reanimated';
import { Aperture } from '@/components/Aperture';
import { Icon } from '@/components/Icon';
import { Avatar } from '@/components/ui/Avatar';
import { PressableScale } from '@/components/ui/PressableScale';
import { colors, radius, shadows, spacing, springs, typography } from '@/theme';
import { Watch, WatchPhoto } from '@/types';
import { WatchOwner } from '@/services/watchOwners';
import { formatPriceRange } from '@/utils/format';
import { resolveWatchCoverUri } from '@/utils/watchCover';
import { cleanModelName } from '@/utils/watchName';
import { watchMarketValue } from '@/utils/watchValue';
import { WatchName } from '@/components/watch/WatchName';
import { WatchStats } from '@/components/watch/WatchStats';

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
  /** Explore: the latest collector who has this watch on a shelf you can see. */
  owner?: WatchOwner;
  onOpenOwner?: (uid: string) => void;
  /** Long-press: gets the picture the card is showing (e.g. to send it to a room). */
  onLongPressImage?: (imageUri: string) => void;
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
      {!compact && <Text style={styles.awaitingText}>No photo yet</Text>}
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
  owner,
  onOpenOwner,
  onLongPressImage,
}: WatchCardProps) {
  // Fall back to the collector's own photo while the catalog has none.
  const imageUri = resolveImageUri(watch, userPhotos, coverPhotoId, selectedCommunityPhotoUrl) ?? owner?.photoUri ?? null;
  const estimatedValue = watchMarketValue(watch);
  const hasValue = showPrice && estimatedValue != null && estimatedValue > 0;
  const onLongPress = imageUri && onLongPressImage ? () => onLongPressImage(imageUri) : undefined;

  // ── Row variant (Wishlist section, Collection list view) ────────────────────
  if (variant === 'row') {
    return (
      <PressableScale
        onPress={onPress}
        onLongPress={onLongPress}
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
        <WatchName brand={watch.brand} model={watchCardTitle(watch)} style={styles.rowText} />
        {hasValue ? (
          <Text style={styles.rowPrice} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
            {formatPriceRange(estimatedValue, watch.price.currency)}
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
      onLongPress={onLongPress}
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
        <WatchName brand={watch.brand} model={watchCardTitle(watch)} />

        {owner ? <OwnerLine owner={owner} onOpen={onOpenOwner} /> : null}

        <View style={styles.footer}>
          <View style={styles.meta}>
            <WatchStats community={watch.community} />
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
            <Text style={styles.price} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
              {formatPriceRange(estimatedValue, watch.price.currency)}
            </Text>
          ) : null}
        </View>
      </View>
    </PressableScale>
  );
}

function OwnerLine({ owner, onOpen }: { owner: WatchOwner; onOpen?: (uid: string) => void }) {
  const others = owner.count - 1;
  const uid = owner.uid;

  // Every owner keeps a private shelf: say so without naming anyone.
  if (!uid) {
    const label = owner.count > 1 ? `${owner.count} private collectors` : 'Private collector';
    return (
      <View style={styles.owner} accessible accessibilityLabel={`On the shelf of ${label.toLowerCase()}`}>
        <View style={styles.privateBadge}>
          <Icon name="hora-private" size={11} color={colors.textMuted} />
        </View>
        <Text style={styles.ownerPrivate} numberOfLines={1}>
          {label}
        </Text>
      </View>
    );
  }

  const name = owner.username ? `@${owner.username}` : owner.displayName || 'A collector';
  return (
    <PressableScale
      onPress={onOpen ? () => onOpen(uid) : undefined}
      disabled={!onOpen}
      scaleTo={0.97}
      hitSlop={6}
      style={styles.owner}
      accessibilityRole="link"
      accessibilityLabel={
        others > 0 ? `On ${name}'s shelf and ${others} more. Open ${name}'s profile` : `On ${name}'s shelf. Open profile`
      }
    >
      <Avatar uri={owner.photoURL} name={owner.displayName || owner.username} size={18} />
      <Text style={styles.ownerName} numberOfLines={1}>
        {name}
      </Text>
      {others > 0 ? <Text style={styles.ownerMore}>+{others}</Text> : null}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  owner: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: spacing.sm, alignSelf: 'flex-start', maxWidth: '100%' },
  ownerName: { ...typography.captionStrong, color: colors.textSecondary, flexShrink: 1 },
  ownerMore: { ...typography.caption, color: colors.textMuted },
  ownerPrivate: { ...typography.caption, color: colors.textMuted, flexShrink: 1 },
  privateBadge: {
    width: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceElevated,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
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
  info: { padding: spacing.md, paddingTop: spacing.sm, gap: 1 },
  footer: { flexDirection: 'row', alignItems: 'center', marginTop: spacing.sm, minHeight: 30 },
  meta: { flex: 1 },
  price: typography.money,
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
  rowPrice: typography.money,
});
