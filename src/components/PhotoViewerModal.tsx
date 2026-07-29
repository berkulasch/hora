import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useEffect, useRef, useState } from 'react';
import { Dimensions, FlatList, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { spacing } from '@/theme';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

type Props = {
  visible: boolean;
  photos: string[];
  /** Parallel to `photos` (same order/length) — the stable community_photos.id
   * for each entry, if any. Lets selection be tracked by id instead of a fragile
   * URL string match. */
  photoIds?: (string | undefined)[];
  initialIndex: number;
  onClose: () => void;
  /** The community_photos.id currently selected as the collection cover, if any. */
  selectedId?: string | null;
  /** When provided, shows a "Use as Collection Cover" action for the active photo. */
  onSelect?: (photo: { id: string; url: string }) => void;
  selecting?: boolean;
};

/** Full-screen, swipeable, uncropped image viewer — works on native and web. */
export function PhotoViewerModal({
  visible,
  photos,
  photoIds,
  initialIndex,
  onClose,
  selectedId,
  onSelect,
  selecting = false,
}: Props) {
  const [activeIndex, setActiveIndex] = useState(initialIndex);
  const listRef = useRef<FlatList<string>>(null);
  const activeUrl = photos[activeIndex];
  const activeId = photoIds?.[activeIndex];
  const isActiveSelected = activeId != null && activeId === selectedId;

  useEffect(() => {
    if (visible) setActiveIndex(initialIndex);
  }, [visible, initialIndex]);

  useEffect(() => {
    if (!visible) return;
    // Jump to the tapped photo without an animated scroll once the list has laid out.
    const timer = setTimeout(() => {
      listRef.current?.scrollToIndex({ index: initialIndex, animated: false });
    }, 0);
    return () => clearTimeout(timer);
  }, [visible, initialIndex]);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />

        <FlatList
          ref={listRef}
          horizontal
          pagingEnabled
          data={photos}
          keyExtractor={(url, i) => `${url}-${i}`}
          getItemLayout={(_, index) => ({ length: SCREEN_WIDTH, offset: SCREEN_WIDTH * index, index })}
          initialScrollIndex={initialIndex}
          showsHorizontalScrollIndicator={false}
          scrollEnabled={photos.length > 1}
          onMomentumScrollEnd={(e) => {
            const idx = Math.round(e.nativeEvent.contentOffset.x / SCREEN_WIDTH);
            setActiveIndex(idx);
          }}
          renderItem={({ item }) => (
            <View style={styles.page} pointerEvents="box-none">
              <Image source={item} style={styles.image} contentFit="contain" transition={150} />
            </View>
          )}
        />

        <Pressable
          onPress={onClose}
          hitSlop={10}
          style={({ pressed }) => [styles.closeBtn, pressed && styles.pressed]}
        >
          <Ionicons name="close" size={24} color="#FFFFFF" />
        </Pressable>

        {photos.length > 1 && (
          <View style={styles.counter}>
            <Text style={styles.counterText}>
              {activeIndex + 1} / {photos.length}
            </Text>
          </View>
        )}

        {onSelect && activeUrl && activeId ? (
          <Pressable
            onPress={() => onSelect({ id: activeId, url: activeUrl })}
            disabled={selecting || isActiveSelected}
            style={({ pressed }) => [
              styles.selectBtn,
              isActiveSelected && styles.selectBtnActive,
              pressed && !selecting && !isActiveSelected && styles.pressed,
            ]}
          >
            <Ionicons
              name={isActiveSelected ? 'checkmark-circle' : 'image-outline'}
              size={18}
              color="#FFFFFF"
            />
            <Text style={styles.selectBtnText}>
              {isActiveSelected ? 'Current Cover' : 'Use as Collection Cover'}
            </Text>
          </Pressable>
        ) : null}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.92)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  page: {
    width: SCREEN_WIDTH,
    height: SCREEN_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
  },
  image: { width: SCREEN_WIDTH, height: SCREEN_HEIGHT },
  closeBtn: {
    position: 'absolute',
    top: 56,
    right: spacing.lg,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  counter: {
    position: 'absolute',
    bottom: 48,
    alignSelf: 'center',
    backgroundColor: 'rgba(255,255,255,0.16)',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: 999,
  },
  counterText: { color: '#FFFFFF', fontSize: 13, fontWeight: '600' },
  selectBtn: {
    position: 'absolute',
    bottom: 96,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    backgroundColor: 'rgba(255,255,255,0.16)',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: 999,
  },
  selectBtnActive: { backgroundColor: 'rgba(202,138,4,0.9)' },
  selectBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '600' },
  pressed: { opacity: 0.8 },
});
