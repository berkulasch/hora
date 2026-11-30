import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect } from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Animated, {
  Extrapolation,
  interpolate,
  SharedValue,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { Icon } from '@/components/Icon';
import { PressableScale } from '@/components/ui/PressableScale';
import { watchCardTitle } from '@/components/WatchCard';
import { colors, easing, fonts, gradients, radius, shadows, spacing, typography } from '@/theme';
import { Watch } from '@/types';

type Props = {
  watches: Watch[];
  onOpen: (watch: Watch) => void;
};

const GAP = spacing.md;

function Slide({
  watch,
  index,
  width,
  height,
  scrollX,
  onPress,
}: {
  watch: Watch;
  index: number;
  width: number;
  height: number;
  scrollX: SharedValue<number>;
  onPress: () => void;
}) {
  const step = width + GAP;
  const range = [(index - 1) * step, index * step, (index + 1) * step];

  // Neighbours shrink and dim; the image drifts against the scroll (parallax).
  const cardStyle = useAnimatedStyle(() => ({
    transform: [{ scale: interpolate(scrollX.get(), range, [0.92, 1, 0.92], Extrapolation.CLAMP) }],
    opacity: interpolate(scrollX.get(), range, [0.55, 1, 0.55], Extrapolation.CLAMP),
  }));
  const imageStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: interpolate(scrollX.get(), range, [-width * 0.18, 0, width * 0.18], Extrapolation.CLAMP) },
      { scale: 1.2 },
    ],
  }));

  return (
    <Animated.View style={[{ width, height }, cardStyle]}>
      <GoldFrame width={width} height={height} delay={index * 700} />
      <PressableScale
        onPress={onPress}
        scaleTo={0.98}
        style={[styles.slide, shadows.lg]}
        accessibilityRole="button"
        accessibilityLabel={`${watch.brand} ${watchCardTitle(watch)}`}
      >
        <Animated.View style={[StyleSheet.absoluteFill, imageStyle]}>
          <Image
            source={watch.community.communityPhotoUrl ?? undefined}
            style={StyleSheet.absoluteFill}
            contentFit="cover"
            transition={400}
          />
        </Animated.View>
        <LinearGradient colors={gradients.vignette} locations={[0.35, 1]} style={StyleSheet.absoluteFill} />
        <View style={styles.badge}>
          <Text style={styles.badgeText}>Editor’s pick</Text>
        </View>
        <View style={styles.caption}>
          <Text style={styles.brand}>{watch.brand}</Text>
          <Text style={styles.model} numberOfLines={2}>
            {watchCardTitle(watch)}
          </Text>
          <View style={styles.metaRow}>
            {watch.community.ratingAverage > 0 ? (
              <>
                <Icon name="star" size={12} color={colors.gold} />
                <Text style={styles.meta}>{watch.community.ratingAverage.toFixed(1)}</Text>
                <View style={styles.dot} />
              </>
            ) : null}
            <Text style={styles.meta}>{watch.community.collectorsCount} collectors</Text>
            <View style={styles.cta}>
              <Text style={styles.ctaText}>View</Text>
              <Icon name="chevron-forward" size={12} color={colors.textInverse} />
            </View>
          </View>
        </View>
      </PressableScale>
    </Animated.View>
  );
}

const FRAME = 2;
const GLINT_W = 90;
const GLINT_PERIOD_MS = 4200;

/**
 * Polished-gold bezel around an Editor's pick: a metal gradient ring with a
 * glint that sweeps across it every few seconds, like light catching a case.
 * Sits behind the slide, which is inset by FRAME so only the ring shows.
 */
function GoldFrame({ width, height, delay }: { width: number; height: number; delay: number }) {
  const reducedMotion = useReducedMotion();
  const sweep = useSharedValue(0);

  useEffect(() => {
    if (reducedMotion) return;
    sweep.set(
      withDelay(
        delay,
        withRepeat(
          withSequence(
            withTiming(1, { duration: 1500, easing: easing.inOut }),
            withTiming(1, { duration: GLINT_PERIOD_MS - 1500 }),
            withTiming(0, { duration: 0 }),
          ),
          -1,
        ),
      ),
    );
  }, [reducedMotion, delay, sweep]);

  const travel = width + height + GLINT_W * 2;
  const glintStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: -GLINT_W * 2 + sweep.get() * travel }, { rotate: '24deg' }],
  }));

  return (
    <View pointerEvents="none" style={styles.frame}>
      <LinearGradient
        colors={['#F3E4BC', '#C8A96A', '#7E6538', '#C8A96A', '#EBD9A8']}
        locations={[0, 0.3, 0.55, 0.78, 1]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      <Animated.View style={[styles.glint, { height: height * 1.8, top: -height * 0.4 }, glintStyle]}>
        <LinearGradient
          colors={['rgba(255,248,228,0)', 'rgba(255,248,228,0.95)', 'rgba(255,248,228,0)']}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={StyleSheet.absoluteFill}
        />
      </Animated.View>
    </View>
  );
}

function Dots({ count, step, scrollX }: { count: number; step: number; scrollX: SharedValue<number> }) {
  return (
    <View style={styles.dots}>
      {Array.from({ length: count }, (_, i) => (
        <Dot key={i} index={i} step={step} scrollX={scrollX} />
      ))}
    </View>
  );
}

function Dot({ index, step, scrollX }: { index: number; step: number; scrollX: SharedValue<number> }) {
  const style = useAnimatedStyle(() => {
    const range = [(index - 1) * step, index * step, (index + 1) * step];
    return {
      width: interpolate(scrollX.get(), range, [6, 20, 6], Extrapolation.CLAMP),
      opacity: interpolate(scrollX.get(), range, [0.35, 1, 0.35], Extrapolation.CLAMP),
    };
  });
  return <Animated.View style={[styles.dotIndicator, style]} />;
}

/**
 * Hero carousel for Explore: large photographic cards that snap, scale their
 * neighbours down and parallax their imagery while swiping.
 */
export function FeaturedCarousel({ watches, onOpen }: Props) {
  const { width: screenW } = useWindowDimensions();
  const width = Math.min(screenW - spacing.lg * 2 - 28, 420);
  const height = Math.round(width * 1.08);
  const scrollX = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((e) => {
    scrollX.set(e.contentOffset.x);
  });

  if (watches.length === 0) return null;
  const sidePad = (screenW - width) / 2;

  return (
    <View style={styles.wrap}>
      <Animated.ScrollView
        horizontal
        onScroll={onScroll}
        scrollEventThrottle={16}
        showsHorizontalScrollIndicator={false}
        snapToInterval={width + GAP}
        decelerationRate="fast"
        contentContainerStyle={{ paddingHorizontal: sidePad, gap: GAP }}
      >
        {watches.map((w, i) => (
          <Slide
            key={w.id}
            watch={w}
            index={i}
            width={width}
            height={height}
            scrollX={scrollX}
            onPress={() => onOpen(w)}
          />
        ))}
      </Animated.ScrollView>
      {watches.length > 1 ? <Dots count={watches.length} step={width + GAP} scrollX={scrollX} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginHorizontal: -spacing.lg, marginBottom: spacing.xl },
  frame: { ...StyleSheet.absoluteFill, borderRadius: radius.xxl, overflow: 'hidden' },
  glint: { position: 'absolute', left: 0, width: GLINT_W },
  slide: {
    flex: 1,
    margin: FRAME,
    borderRadius: radius.xxl - FRAME,
    overflow: 'hidden',
    backgroundColor: colors.surfaceElevated,
  },
  badge: {
    position: 'absolute',
    top: spacing.lg,
    left: spacing.lg,
    paddingHorizontal: spacing.md,
    height: 26,
    justifyContent: 'center',
    borderRadius: radius.pill,
    backgroundColor: 'rgba(10,10,11,0.55)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.goldBorder,
  },
  badgeText: { ...typography.micro, fontSize: 9, color: colors.goldLight },
  caption: { position: 'absolute', left: spacing.xl, right: spacing.xl, bottom: spacing.xl },
  brand: { ...typography.eyebrow, marginBottom: 6 },
  model: { fontFamily: fonts.displaySemiBold, fontSize: 34, lineHeight: 36, color: colors.textPrimary },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: spacing.md },
  meta: { ...typography.caption, color: colors.textSecondary },
  dot: { width: 3, height: 3, borderRadius: 1.5, backgroundColor: colors.textMuted, marginHorizontal: 3 },
  cta: {
    marginLeft: 'auto',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: spacing.md,
    height: 30,
    borderRadius: radius.pill,
    backgroundColor: colors.gold,
  },
  ctaText: { ...typography.captionStrong, color: colors.textInverse },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 6, marginTop: spacing.lg },
  dotIndicator: { height: 6, borderRadius: 3, backgroundColor: colors.gold },
});
