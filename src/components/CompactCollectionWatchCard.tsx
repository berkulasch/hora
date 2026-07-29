import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { Pressable, Text, View } from 'react-native';
import { colors, radius, spacing, typography } from '@/theme';
import { Watch, WatchPhoto } from '@/types';
import { formatPrice } from '@/utils/format';

type Props = {
  watch: Watch;
  cardWidth: number;
  onPress: () => void;
  userPhotos?: WatchPhoto[];
  coverPhotoId?: string;
  preferStockPhoto?: boolean;
  showPhotoPlaceholder?: boolean;
  onAddPhoto?: (localUri: string) => void;
  showPrice?: boolean;
};

const IMAGE_HEIGHT = 130;
const CARD_HEIGHT = 248;

function cardTitle(watch: Watch): string {
  if (!watch.collection) return watch.model;
  const lastWord = watch.model.split(' ').at(-1);
  if (!lastWord || lastWord === watch.model) return watch.model;
  return `${watch.collection} ${lastWord}`;
}

function resolveImageUri(
  watch: Watch,
  userPhotos?: WatchPhoto[],
  coverPhotoId?: string,
  preferStockPhoto?: boolean,
): string | null {
  if (preferStockPhoto && watch.community.stockPhotoUrl) {
    return watch.community.stockPhotoUrl;
  }
  if (userPhotos && userPhotos.length > 0) {
    const cover = coverPhotoId ? userPhotos.find((p) => p.id === coverPhotoId) : null;
    return (cover ?? userPhotos[0]).uri;
  }
  return watch.community.stockPhotoUrl ?? watch.community.communityPhotoUrl;
}

export function CompactCollectionWatchCard({
  watch,
  cardWidth,
  onPress,
  userPhotos,
  coverPhotoId,
  preferStockPhoto = false,
  showPrice = true,
}: Props) {
  const imageUri = resolveImageUri(watch, userPhotos, coverPhotoId, preferStockPhoto);
  const estimatedValue = watch.price.msrp ?? watch.price.marketPriceUsd;

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => ({
        width: cardWidth,
        height: CARD_HEIGHT,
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
          height: IMAGE_HEIGHT,
          backgroundColor: colors.surfaceElevated,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {imageUri ? (
          <Image
            source={imageUri}
            style={{ width: cardWidth, height: IMAGE_HEIGHT }}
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
          {cardTitle(watch)}
        </Text>

        <Text
          numberOfLines={1}
          style={{ ...typography.caption, color: colors.textMuted, marginTop: 2 }}
        >
          {watch.reference}
        </Text>

        {/* Bottom row: rating + collectors + price */}
        <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 'auto' }}>
          <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <Ionicons name="star" size={13} color={colors.gold} />
            {watch.community.ratingAverage > 0 && (
              <Text style={{ ...typography.caption, color: colors.textMuted }}>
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

          {showPrice && estimatedValue != null && estimatedValue > 0 && (
            <Text style={{ ...typography.micro, color: colors.textMuted, letterSpacing: 0 }}>
              {formatPrice(estimatedValue, watch.price.currency)}
            </Text>
          )}
        </View>
      </View>
    </Pressable>
  );
}
