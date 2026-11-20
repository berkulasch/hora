import { Image } from 'expo-image';
import { ComponentRef, useRef, useState } from 'react';
import {
  Alert,
  Dimensions,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Icon } from '@/components/Icon';
import { PhotoPlaceholder } from '@/components/PhotoPlaceholder';
import { colors, radius, spacing, typography } from '@/theme';
import { WatchPhoto } from '@/types';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

type Props = {
  photos: WatchPhoto[];
  coverPhotoId?: string;
  onAddPhoto: (localUri: string) => void;
  onSetCover: (photoId: string) => void;
  onDeletePhoto: (photoId: string) => void;
  uploading?: boolean;
  editable?: boolean;
};

export function PhotoGallery({
  photos,
  coverPhotoId,
  onAddPhoto,
  onSetCover,
  onDeletePhoto,
  uploading = false,
  editable = true,
}: Props) {
  const [activeIndex, setActiveIndex] = useState(0);
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);

  function handleScroll(e: NativeSyntheticEvent<NativeScrollEvent>) {
    const index = Math.round(e.nativeEvent.contentOffset.x / SCREEN_WIDTH);
    setActiveIndex(index);
  }

  function handlePhotoOptions(photo: WatchPhoto) {
    const isCover = photo.id === coverPhotoId;
    const options: { text: string; style?: 'cancel' | 'destructive'; onPress?: () => void }[] = [
      !isCover
        ? {
            text: 'Set as Cover Photo',
            onPress: () => onSetCover(photo.id),
          }
        : { text: 'Cover Photo (selected)', onPress: () => {} },
      {
        text: 'Delete Photo',
        style: 'destructive',
        onPress: () =>
          Alert.alert('Delete photo?', 'This cannot be undone.', [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Delete', style: 'destructive', onPress: () => onDeletePhoto(photo.id) },
          ]),
      },
      { text: 'Cancel', style: 'cancel' },
    ];
    Alert.alert('Photo Options', undefined, options);
  }

  const slides = [...photos, ...(editable ? ['add'] : [])] as (WatchPhoto | 'add')[];
  const totalDots = photos.length + (editable ? 1 : 0);

  if (slides.length === 0) {
    return editable ? (
      <PhotoPlaceholder onPhotoSelected={onAddPhoto} size="full" uploading={uploading} />
    ) : (
      <View style={styles.emptyWrap}>
        <Icon name="image-outline" size={48} color={colors.textMuted} />
        <Text style={styles.emptyText}>No photos yet</Text>
      </View>
    );
  }

  return (
    <View>
      <ScrollView
        ref={scrollRef}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={handleScroll}
        scrollEventThrottle={16}
      >
        {slides.map((slide, idx) => {
          if (slide === 'add') {
            return (
              <View key="add" style={styles.slide}>
                <PhotoPlaceholder onPhotoSelected={onAddPhoto} size="full" uploading={uploading} />
              </View>
            );
          }
          const photo = slide as WatchPhoto;
          const isCover = photo.id === coverPhotoId;
          return (
            <Pressable
              key={photo.id}
              style={styles.slide}
              onLongPress={editable ? () => handlePhotoOptions(photo) : undefined}
            >
              <Image
                source={photo.uri}
                style={styles.photo}
                contentFit="cover"
                transition={150}
              />
              {isCover && (
                <View style={styles.coverBadge}>
                  <Icon name="star" size={10} color={colors.textInverse} />
                  <Text style={styles.coverText}>Cover</Text>
                </View>
              )}
              {editable && (
                <Pressable
                  onPress={() => handlePhotoOptions(photo)}
                  style={styles.optionsButton}
                  hitSlop={8}
                >
                  <Icon name="ellipsis-horizontal" size={16} color={colors.textPrimary} />
                </Pressable>
              )}
            </Pressable>
          );
        })}
      </ScrollView>

      {totalDots > 1 && (
        <View style={styles.dots}>
          {Array.from({ length: totalDots }).map((_, i) => (
            <View
              key={i}
              style={[styles.dot, i === activeIndex && styles.dotActive]}
            />
          ))}
        </View>
      )}

      {editable && photos.length > 0 && (
        <View style={styles.hint}>
          <Text style={styles.hintText}>Long press a photo for options</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  slide: {
    width: SCREEN_WIDTH,
    aspectRatio: 1,
    position: 'relative',
  },
  photo: {
    width: '100%',
    height: '100%',
    backgroundColor: colors.surface,
  },
  coverBadge: {
    position: 'absolute',
    top: spacing.md,
    left: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.gold,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radius.pill,
  },
  coverText: { ...typography.micro, color: colors.textInverse, fontWeight: '700' },
  optionsButton: {
    position: 'absolute',
    top: spacing.md,
    right: spacing.md,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.scrim,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dots: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
    paddingVertical: spacing.md,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.border,
  },
  dotActive: {
    backgroundColor: colors.gold,
    width: 18,
    borderRadius: 3,
  },
  emptyWrap: {
    width: '100%',
    aspectRatio: 1,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
  },
  emptyText: { ...typography.caption, color: colors.textMuted },
  hint: { alignItems: 'center', paddingBottom: spacing.xs },
  hintText: { ...typography.micro, color: colors.textMuted },
});
