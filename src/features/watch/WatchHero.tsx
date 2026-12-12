import { BlurView } from 'expo-blur';
import { Image } from 'expo-image';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Extrapolation,
  interpolate,
  SharedValue,
  useAnimatedStyle,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Aperture } from '@/components/Aperture';
import { HeaderIconButton } from '@/components/ScreenHeader';
import { ParallaxHero } from '@/components/ui/ParallaxHero';
import { colors, spacing, typography } from '@/theme';
import { WatchName } from '@/components/watch/WatchName';

type HeroProps = {
  scrollY: SharedValue<number>;
  height: number;
  photoUri: string | null;
  brand: string;
  name: string;
  /** Long-press the picture: send it to a room. */
  onLongPress?: () => void;
};

/** Full-bleed parallax cover with the watch's identity set over the fade. */
export function WatchHero({ scrollY, height, photoUri, brand, name, onLongPress }: HeroProps) {
  return (
    <ParallaxHero
      scrollY={scrollY}
      height={height}
      overlay={
        <WatchName brand={brand} model={name} size="xl" modelLines={2} style={styles.identity} />
      }
    >
      {photoUri ? (
        <Pressable
          style={StyleSheet.absoluteFill}
          onLongPress={onLongPress}
          disabled={!onLongPress}
          accessibilityHint={onLongPress ? 'Long-press to send this picture to a room' : undefined}
        >
          <Image source={photoUri} style={StyleSheet.absoluteFill} contentFit="cover" transition={350} />
        </Pressable>
      ) : (
        <View style={[StyleSheet.absoluteFill, styles.placeholder]}>
          <Aperture size={72} motion="idle" tint={colors.goldBorder} />
          <Text style={styles.placeholderText}>No photo yet</Text>
        </View>
      )}
    </ParallaxHero>
  );
}

type BarProps = {
  scrollY: SharedValue<number>;
  /** Scroll offset at which the compact title bar is fully shown. */
  revealAt: number;
  title: string;
  onBack: () => void;
  /** Hidden when the watch is already on the viewer's own shelf. */
  showWishlist: boolean;
  inWishlist: boolean;
  wishlistBusy: boolean;
  onWishlist: () => void;
  /** Sends the hero picture to one of the viewer's rooms. */
  onSend?: () => void;
};

/**
 * Floating glass controls over the hero. Once the hero scrolls away a blurred
 * bar fades in behind them with the watch name, so context is never lost.
 */
export function WatchTopBar({
  scrollY,
  revealAt,
  title,
  onBack,
  showWishlist,
  inWishlist,
  wishlistBusy,
  onWishlist,
  onSend,
}: BarProps) {
  const insets = useSafeAreaInsets();

  const backdropStyle = useAnimatedStyle(() => ({
    opacity: interpolate(scrollY.get(), [revealAt - 80, revealAt], [0, 1], Extrapolation.CLAMP),
  }));
  const titleStyle = useAnimatedStyle(() => ({
    opacity: interpolate(scrollY.get(), [revealAt - 30, revealAt + 10], [0, 1], Extrapolation.CLAMP),
    transform: [
      { translateY: interpolate(scrollY.get(), [revealAt - 30, revealAt + 10], [8, 0], Extrapolation.CLAMP) },
    ],
  }));

  return (
    <View style={[styles.bar, { paddingTop: insets.top + spacing.xs }]} pointerEvents="box-none">
      <Animated.View style={[StyleSheet.absoluteFill, backdropStyle]} pointerEvents="none">
        {Platform.OS === 'ios' ? <BlurView intensity={50} tint="dark" style={StyleSheet.absoluteFill} /> : null}
        <View style={[StyleSheet.absoluteFill, styles.barTint]} />
        <View style={styles.barHairline} />
      </Animated.View>

      <HeaderIconButton icon="chevron-back" variant="glass" onPress={onBack} size={40} accessibilityLabel="Back" />
      <Animated.Text style={[styles.barTitle, titleStyle]} numberOfLines={1}>
        {title}
      </Animated.Text>
      {/* Always rendered (even empty) so the title stays centred. */}
      <View style={styles.barRight}>
        {onSend ? (
          <HeaderIconButton
            icon="send-outline"
            variant="glass"
            size={40}
            onPress={onSend}
            accessibilityLabel="Send to a room"
          />
        ) : null}
        {showWishlist ? (
          <HeaderIconButton
            icon={inWishlist ? 'heart' : 'heart-outline'}
            variant="glass"
            size={40}
            onPress={() => {
              if (!wishlistBusy) onWishlist();
            }}
            accessibilityLabel={inWishlist ? 'Remove from wishlist' : 'Add to wishlist'}
            tint={inWishlist ? colors.gold : undefined}
            style={inWishlist ? styles.wishOn : undefined}
          />
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // Bottom padding clears the content sheet that overlaps the hero's edge.
  identity: { paddingHorizontal: spacing.xl, paddingBottom: spacing.xxl + spacing.lg },
  placeholder: { backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', gap: spacing.md },
  placeholderText: { ...typography.micro, color: colors.textMuted },

  bar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.sm,
  },
  barTint: { backgroundColor: Platform.OS === 'ios' ? 'rgba(10,10,11,0.55)' : colors.bg },
  barHairline: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.hairlineGold,
  },
  barTitle: { ...typography.heading, flex: 1, color: colors.textPrimary, textAlign: 'center' },
  barRight: { flexDirection: 'row', gap: spacing.sm, minWidth: 40 },
  wishOn: { borderColor: colors.goldBorder },
});
