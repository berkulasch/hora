import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useState } from 'react';
import { PixelRatio, StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';
import Animated, {
  Easing,
  FadeIn,
  interpolate,
  SharedValue,
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { Aperture } from '@/components/Aperture';
import { PressableScale } from '@/components/ui/PressableScale';
import { haptics } from '@/lib/haptics';
import { colors, radius, shadows, spacing, typography, watchType } from '@/theme';
import { formatPriceRange } from '@/utils/format';

export type ShowcaseWatch = {
  id: string;
  watchId: string;
  imageUri: string | null;
  brand: string;
  model: string;
  price: number | null;
};

type Props = {
  watches: ShowcaseWatch[];
  width: number;
  height: number;
  onPressWatch?: (watchId: string) => void;
  /** Long-press a piece: e.g. send its picture to a room. */
  onLongPressWatch?: (watch: ShowcaseWatch) => void;
};

// Premium motion: one signature curve, no overshoot, unhurried.
const SIGNATURE = Easing.bezier(0.4, 0, 0.2, 1);
const SLIDE_MS = 620;
const DWELL_MS = 4600;
const CAPTION_H = 92;
// The glass floor: a reflection under each card, as a share of its height.
const REFLECTION = 0.13;
const SLICES = 14;

/**
 * A no-scroll presentation of the shelf: one watch in the spotlight, its
 * neighbours tilted away at the sides like pieces in a vitrine. It advances
 * on its own (each photo drifting slowly closer while it is on show), and
 * can be swiped or tapped through. Tapping the centre piece opens it.
 */
export function WatchShowcase({ watches, width, height, onPressWatch, onLongPressWatch }: Props) {
  const reducedMotion = useReducedMotion();
  const count = watches.length;
  const [active, setActive] = useState(0);
  // Bumped on every manual move so the autoplay timer starts over.
  const [touchTick, setTouchTick] = useState(0);
  const pos = useSharedValue(0);
  const drag = useSharedValue(0);
  const dwell = useSharedValue(0);
  const glow = useSharedValue(0);

  const stageH = Math.max(180, height - CAPTION_H - spacing.md);
  // The piece on show sits a little smaller than the stage allows, so the
  // neighbours get room to show more of themselves across the width.
  const cardH = (stageH / (1 + REFLECTION)) * 0.88;
  const cardW = Math.min(width * 0.54, cardH * 0.76);
  const cardTop = Math.max(0, (stageH - cardH * (1 + REFLECTION)) / 2);
  const step = cardW * 0.9;
  const current = count > 0 ? Math.min(active, count - 1) : 0;

  // Slide the stage to the active piece; restart the slow push-in.
  useEffect(() => {
    if (reducedMotion) {
      pos.set(current);
      return;
    }
    pos.set(withTiming(current, { duration: SLIDE_MS, easing: SIGNATURE }));
    dwell.set(0);
    dwell.set(withTiming(1, { duration: DWELL_MS + SLIDE_MS, easing: Easing.linear }));
  }, [current, reducedMotion, pos, dwell]);

  // Autoplay — the timer restarts after any swipe or tap.
  useEffect(() => {
    if (reducedMotion || count < 2) return;
    const t = setTimeout(() => setActive((i) => (i + 1) % count), DWELL_MS);
    return () => clearTimeout(t);
  }, [current, touchTick, count, reducedMotion]);

  // Ambient: the light behind the spotlight breathes.
  useEffect(() => {
    if (reducedMotion) return;
    glow.set(
      withRepeat(
        withSequence(
          withTiming(1, { duration: 2800, easing: Easing.inOut(Easing.sin) }),
          withTiming(0, { duration: 2800, easing: Easing.inOut(Easing.sin) }),
        ),
        -1,
      ),
    );
  }, [reducedMotion, glow]);

  function goTo(next: number) {
    if (count === 0) return;
    const clamped = Math.max(0, Math.min(count - 1, next));
    if (clamped !== current) haptics.select();
    setActive(clamped);
    setTouchTick((t) => t + 1);
  }

  const pan = Gesture.Pan()
    .activeOffsetX([-12, 12])
    .onUpdate((e) => {
      drag.set(-e.translationX / step);
    })
    .onEnd((e) => {
      const moved = -e.translationX / step - e.velocityX / 1800;
      const dir = moved > 0.25 ? 1 : moved < -0.25 ? -1 : 0;
      drag.set(withTiming(0, { duration: 220, easing: SIGNATURE }));
      if (dir !== 0) runOnJS(goTo)(current + dir);
    });

  const glowStyle = useAnimatedStyle(() => ({
    opacity: 0.55 + 0.35 * glow.get(),
    transform: [{ scale: 1 + 0.05 * glow.get() }],
  }));

  const progressStyle = useAnimatedStyle(() => ({ transform: [{ scaleX: dwell.get() }] }));

  if (count === 0) return null;
  const watch = watches[current];

  return (
    <View style={{ width, height }}>
      <GestureDetector gesture={pan}>
        <View style={{ height: stageH, width }}>
          <Animated.View
            pointerEvents="none"
            style={[
              styles.glow,
              { width: cardW * 1.5, height: cardW * 1.5, left: width / 2 - cardW * 0.75, top: cardTop + cardH / 2 - cardW * 0.75 },
              glowStyle,
            ]}
          >
            <Svg width="100%" height="100%">
              <Defs>
                <RadialGradient id="spot" cx="50%" cy="50%" r="50%">
                  <Stop offset="0" stopColor={colors.gold} stopOpacity="0.22" />
                  <Stop offset="1" stopColor={colors.gold} stopOpacity="0" />
                </RadialGradient>
              </Defs>
              <Circle cx="50%" cy="50%" r="50%" fill="url(#spot)" />
            </Svg>
          </Animated.View>

          {watches.map((w, i) => (
            <ShowcaseCard
              key={w.id}
              watch={w}
              index={i}
              pos={pos}
              drag={drag}
              dwell={dwell}
              cardW={cardW}
              cardH={cardH}
              step={step}
              left={width / 2 - cardW / 2}
              top={cardTop}
              reflectionH={cardH * REFLECTION}
              near={Math.abs(i - current) <= 1}
              onPress={() => (i === current ? onPressWatch?.(w.watchId) : goTo(i))}
              onLongPress={onLongPressWatch ? () => onLongPressWatch(w) : undefined}
            />
          ))}
        </View>
      </GestureDetector>

      {/* Caption: brand → name → price arrive in a short cascade. */}
      <View style={styles.caption} key={watch.id}>
        <Animated.Text entering={FadeIn.duration(380).easing(SIGNATURE)} style={styles.brand} numberOfLines={1}>
          {watch.brand}
        </Animated.Text>
        <Animated.Text entering={FadeIn.delay(70).duration(420).easing(SIGNATURE)} style={styles.model} numberOfLines={1}>
          {watch.model}
        </Animated.Text>
        {watch.price != null && watch.price > 0 ? (
          <Animated.Text entering={FadeIn.delay(140).duration(420).easing(SIGNATURE)} style={styles.price}>
            {formatPriceRange(watch.price)}
          </Animated.Text>
        ) : null}
      </View>

      {count > 1 ? (
        <View style={styles.dots}>
          {watches.map((w, i) =>
            i === current ? (
              <View key={w.id} style={[styles.dot, styles.dotActive]}>
                <Animated.View style={[styles.dotFill, progressStyle]} />
              </View>
            ) : (
              <PressableScale key={w.id} onPress={() => goTo(i)} hitSlop={6} accessibilityLabel={`Show ${w.brand}`}>
                <View style={styles.dot} />
              </PressableScale>
            ),
          )}
        </View>
      ) : null}
    </View>
  );
}

function ShowcaseCard({
  watch,
  index,
  pos,
  drag,
  dwell,
  cardW,
  cardH,
  step,
  left,
  top,
  reflectionH,
  near,
  onPress,
  onLongPress,
}: {
  watch: ShowcaseWatch;
  index: number;
  pos: SharedValue<number>;
  drag: SharedValue<number>;
  dwell: SharedValue<number>;
  cardW: number;
  cardH: number;
  step: number;
  left: number;
  top: number;
  reflectionH: number;
  near: boolean;
  onPress: () => void;
  onLongPress?: () => void;
}) {
  const cardStyle = useAnimatedStyle(() => {
    const offset = index - (pos.get() + drag.get());
    const dist = Math.min(Math.abs(offset), 2);
    return {
      // Only the immediate neighbours peek in; the rest wait off stage.
      opacity: dist > 1.6 ? Math.max(0, 1 - (dist - 1.6) * 2.5) : 1,
      zIndex: 100 - Math.round(dist * 20),
      transform: [
        { perspective: 900 },
        { translateX: offset * step },
        { scale: 1 - dist * 0.12 },
        { rotateY: `${Math.max(-1, Math.min(1, offset)) * -20}deg` },
      ],
    };
  });

  // Slow push-in on the piece in the spotlight (ambient, ~5 s).
  const imageStyle = useAnimatedStyle(() => {
    const focus = 1 - Math.min(Math.abs(index - pos.get()), 1);
    return { transform: [{ scale: 1 + 0.07 * dwell.get() * focus }] };
  });

  // A band of light crosses the glass once each time a piece arrives on show.
  const sheenStyle = useAnimatedStyle(() => {
    const focus = 1 - Math.min(Math.abs(index - pos.get()), 1);
    const t = dwell.get();
    return {
      opacity: focus * interpolate(t, [0, 0.06, 0.2, 0.26], [0, 1, 1, 0], 'clamp'),
      transform: [{ translateX: interpolate(t, [0, 0.26], [-cardW, cardW * 1.2], 'clamp') }, { rotate: '20deg' }],
    };
  });

  return (
    <Animated.View style={[styles.card, shadows.lg, { width: cardW, height: cardH, left, top }, cardStyle]}>
      {/* Glass floor reflection: the photo mirrored, fading out slice by slice
          (true transparency, so it melts into the floor behind it). */}
      {watch.imageUri && near ? (
        <View pointerEvents="none" style={[styles.reflection, { top: cardH + 4, height: reflectionH, width: cardW }]}>
          {Array.from({ length: SLICES }, (_, k) => {
            // Whole device pixels, so neighbouring slices meet without a seam.
            const y0 = PixelRatio.roundToNearestPixel((reflectionH * k) / SLICES);
            const y1 = PixelRatio.roundToNearestPixel((reflectionH * (k + 1)) / SLICES);
            return (
              <View
                key={k}
                style={{
                  position: 'absolute',
                  top: y0,
                  left: 0,
                  right: 0,
                  height: y1 - y0,
                  overflow: 'hidden',
                  opacity: 0.3 * Math.pow(1 - (k + 0.5) / SLICES, 1.6),
                }}
              >
                <Image
                  source={watch.imageUri}
                  style={[styles.reflectionImage, { height: cardH, top: -y0 }]}
                  contentFit="cover"
                />
              </View>
            );
          })}
        </View>
      ) : null}
      <PressableScale onPress={onPress} onLongPress={onLongPress} scaleTo={0.97} style={styles.cardInner} accessibilityRole="button" accessibilityLabel={`${watch.brand} ${watch.model}`}>
        {watch.imageUri ? (
          <Animated.View style={[StyleSheet.absoluteFill, imageStyle]}>
            <Image source={watch.imageUri} style={StyleSheet.absoluteFill} contentFit="cover" transition={250} />
          </Animated.View>
        ) : (
          <View style={styles.placeholder}>
            <Aperture size={40} motion="idle" tint={colors.goldBorder} />
          </View>
        )}
        <Animated.View pointerEvents="none" style={[styles.sheen, { height: cardH * 1.6, top: -cardH * 0.3 }, sheenStyle]}>
          <LinearGradient
            colors={['transparent', 'rgba(255,255,255,0.16)', 'transparent']}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={StyleSheet.absoluteFill}
          />
        </Animated.View>
      </PressableScale>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  glow: { position: 'absolute' },
  reflection: {
    position: 'absolute',
    left: -StyleSheet.hairlineWidth,
    overflow: 'hidden',
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
  },
  reflectionImage: { position: 'absolute', left: 0, width: '100%', transform: [{ scaleY: -1 }] },
  sheen: { position: 'absolute', left: 0, width: 70 },
  card: {
    position: 'absolute',
    borderRadius: radius.xl,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.goldBorder,
    backgroundColor: colors.surface,
  },
  cardInner: { flex: 1, borderRadius: radius.xl, overflow: 'hidden' },
  placeholder: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface },
  caption: { alignItems: 'center', marginTop: spacing.md, gap: 2, paddingHorizontal: spacing.xl },
  brand: { ...watchType.lg.brand, textAlign: 'center' },
  model: { ...watchType.lg.model, fontSize: 22, lineHeight: 27, textAlign: 'center' },
  price: { ...typography.money, fontSize: 15, lineHeight: 20 },
  dots: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6, marginTop: spacing.sm },
  dot: { width: 5, height: 5, borderRadius: 2.5, backgroundColor: colors.hairlineGold },
  dotActive: { width: 22, overflow: 'hidden', backgroundColor: colors.hairlineGold },
  dotFill: { ...StyleSheet.absoluteFill, backgroundColor: colors.gold, transformOrigin: 'left' },
});
