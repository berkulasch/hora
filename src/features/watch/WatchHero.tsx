import { BlurView } from 'expo-blur';
import { Image } from 'expo-image';
import { Platform, StyleSheet, Text, View } from 'react-native';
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

type HeroProps = {
  scrollY: SharedValue<number>;
  height: number;
  photoUri: string | null;
  brand: string;
  name: string;
  reference: string;
};

/** Full-bleed parallax cover with the watch's identity set over the fade. */
export function WatchHero({ scrollY, height, photoUri, brand, name, reference }: HeroProps) {
  return (
    <ParallaxHero
      scrollY={scrollY}
      height={height}
      overlay={
        <View style={styles.identity}>
          <Text style={styles.brand}>{brand}</Text>
          <Text style={styles.name}>{name}</Text>
          <View style={styles.refRow}>
            <View style={styles.refRule} />
            <Text style={styles.reference}>Ref. {reference}</Text>
          </View>
        </View>
      }
    >
      {photoUri ? (
        <Image source={photoUri} style={StyleSheet.absoluteFill} contentFit="cover" transition={350} />
      ) : (
        <View style={[StyleSheet.absoluteFill, styles.placeholder]}>
          <Aperture size={72} motion="idle" tint={colors.goldBorder} />
          <Text style={styles.placeholderText}>Awaiting photography</Text>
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
  inWishlist: boolean;
  wishlistBusy: boolean;
  onWishlist: () => void;
  onMore: () => void;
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
  inWishlist,
  wishlistBusy,
  onWishlist,
  onMore,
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
      <View style={styles.barRight}>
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
        <HeaderIconButton icon="ellipsis-horizontal" variant="glass" size={40} onPress={onMore} accessibilityLabel="More options" />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // Bottom padding clears the content sheet that overlaps the hero's edge.
  identity: { paddingHorizontal: spacing.xl, paddingBottom: spacing.xxl + spacing.lg },
  brand: { ...typography.eyebrow, marginBottom: spacing.xs },
  name: { ...typography.hero, color: colors.textPrimary },
  refRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.sm },
  refRule: { width: 18, height: StyleSheet.hairlineWidth * 2, backgroundColor: colors.gold },
  reference: { ...typography.caption, color: colors.textSecondary, letterSpacing: 0.6, fontVariant: ['tabular-nums'] },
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
  barRight: { flexDirection: 'row', gap: spacing.sm },
  wishOn: { borderColor: colors.goldBorder },
});
