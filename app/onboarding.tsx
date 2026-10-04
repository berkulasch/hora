import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Animated, {
  Easing,
  Extrapolation,
  interpolate,
  SharedValue,
  useAnimatedRef,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { Aperture } from '@/components/Aperture';
import { PrimaryButton } from '@/components/PrimaryButton';
import { Screen } from '@/components/Screen';
import { AmbientBackdrop } from '@/components/ui/AmbientBackdrop';
import { Avatar } from '@/components/ui/Avatar';
import { PressableScale } from '@/components/ui/PressableScale';
import { CornerFrame } from '@/features/add/ScanVisuals';
import { useOnboarding } from '@/hooks/useOnboarding';
import { haptics } from '@/lib/haptics';
import { colors, gradients, spacing, typography } from '@/theme';

type Page = {
  eyebrow: string;
  title: string;
  body: string;
  visual: 'dial' | 'aperture' | 'people';
};

const PAGES: Page[] = [
  {
    eyebrow: 'Your shelf',
    title: 'The watches you actually own.',
    body: 'WristShelf is a collector’s shelf, not a catalog. Everything here belongs to someone who photographed it.',
    visual: 'dial',
  },
  {
    eyebrow: 'Your photos',
    title: 'A watch joins the shelf when you photograph it.',
    body: 'Wrist shot, box shot, whatever. No photo, no shelf — that’s the whole rule.',
    visual: 'aperture',
  },
  {
    eyebrow: 'Your community',
    title: 'Share what you own, see what others do.',
    body: 'Follow collectors, react to their pictures, discover new references from real shelves.',
    visual: 'people',
  },
];

export default function OnboardingScreen() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const { markComplete } = useOnboarding();
  const scrollRef = useAnimatedRef<Animated.ScrollView>();
  const scrollX = useSharedValue(0);
  const [pageIndex, setPageIndex] = useState(0);

  const onScroll = useAnimatedScrollHandler((e) => {
    scrollX.set(e.contentOffset.x);
  });

  function goNext() {
    if (pageIndex < PAGES.length - 1) {
      scrollRef.current?.scrollTo({ x: (pageIndex + 1) * width, animated: true });
      return;
    }
    // Last page CTA lands the user on the camera, not on a generic "get
    // started" screen. The rule is easier to internalize when the first
    // action after learning it is the one the rule describes.
    markComplete().finally(() => {
      router.replace('/collection/add');
    });
  }

  async function skip() {
    await markComplete();
    router.replace('/(tabs)/explore');
  }

  const isLast = pageIndex === PAGES.length - 1;

  return (
    <Screen padded={false}>
      <AmbientBackdrop />

      <View style={styles.topRow}>
        <Dots count={PAGES.length} width={width} scrollX={scrollX} />
        {!isLast ? (
          <PressableScale onPress={skip} hitSlop={12} accessibilityRole="button">
            <Text style={styles.skipText}>Skip</Text>
          </PressableScale>
        ) : (
          <View style={{ width: 40 }} />
        )}
      </View>

      <Animated.ScrollView
        ref={scrollRef}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onScroll={onScroll}
        scrollEventThrottle={16}
        onMomentumScrollEnd={(e) => {
          const idx = Math.round(e.nativeEvent.contentOffset.x / width);
          if (idx !== pageIndex) {
            haptics.select();
            setPageIndex(idx);
          }
        }}
        style={styles.pager}
      >
        {PAGES.map((page, i) => (
          <PageView key={page.eyebrow} page={page} index={i} width={width} scrollX={scrollX} />
        ))}
      </Animated.ScrollView>

      <View style={styles.footer}>
        {isLast ? (
          <>
            <PrimaryButton label="Add your first watch" onPress={goNext} />
            <PrimaryButton label="Later" variant="ghost" onPress={skip} />
          </>
        ) : (
          <PrimaryButton label="Continue" onPress={goNext} />
        )}
      </View>
    </Screen>
  );
}

function PageView({
  page,
  index,
  width,
  scrollX,
}: {
  page: Page;
  index: number;
  width: number;
  scrollX: SharedValue<number>;
}) {
  const range = [(index - 1) * width, index * width, (index + 1) * width];

  // Visual drifts slower than the page (depth), copy faster (foreground).
  const visualStyle = useAnimatedStyle(() => ({
    opacity: interpolate(scrollX.get(), range, [0, 1, 0], Extrapolation.CLAMP),
    transform: [
      { translateX: interpolate(scrollX.get(), range, [width * 0.45, 0, -width * 0.45], Extrapolation.CLAMP) },
      { scale: interpolate(scrollX.get(), range, [0.7, 1, 0.7], Extrapolation.CLAMP) },
    ],
  }));
  const copyStyle = useAnimatedStyle(() => ({
    opacity: interpolate(scrollX.get(), range, [0, 1, 0], Extrapolation.CLAMP),
    transform: [
      { translateX: interpolate(scrollX.get(), range, [-width * 0.25, 0, width * 0.25], Extrapolation.CLAMP) },
    ],
  }));

  return (
    <View style={[styles.page, { width }]}>
      <Animated.View style={[styles.visualWrap, visualStyle]}>
        <View pointerEvents="none" style={styles.visualGlow}>
          <LinearGradient
            colors={gradients.goldGlow}
            start={{ x: 0.5, y: 0.5 }}
            end={{ x: 0.5, y: 1 }}
            style={StyleSheet.absoluteFill}
          />
        </View>
        {page.visual === 'dial' ? <Dial /> : page.visual === 'aperture' ? <ApertureVisual /> : <People />}
      </Animated.View>
      <Animated.View style={[styles.copy, copyStyle]}>
        <Text style={styles.eyebrow}>{page.eyebrow}</Text>
        <Text style={styles.title}>{page.title}</Text>
        <Text style={styles.body}>{page.body}</Text>
      </Animated.View>
    </View>
  );
}

function Dots({ count, width, scrollX }: { count: number; width: number; scrollX: SharedValue<number> }) {
  return (
    <View style={styles.dots}>
      {Array.from({ length: count }, (_, i) => (
        <Dot key={i} index={i} width={width} scrollX={scrollX} />
      ))}
    </View>
  );
}

function Dot({ index, width, scrollX }: { index: number; width: number; scrollX: SharedValue<number> }) {
  const style = useAnimatedStyle(() => {
    const range = [(index - 1) * width, index * width, (index + 1) * width];
    return {
      width: interpolate(scrollX.get(), range, [6, 24, 6], Extrapolation.CLAMP),
      opacity: interpolate(scrollX.get(), range, [0.3, 1, 0.3], Extrapolation.CLAMP),
    };
  });
  return <Animated.View style={[styles.dot, style]} />;
}

// ─── Visuals ──────────────────────────────────────────────────────────────────

const DIAL = 190;

/** A minimal dial: twelve indices and a sweeping seconds hand. */
function Dial() {
  const reducedMotion = useReducedMotion();
  const sweep = useSharedValue(0);

  useEffect(() => {
    if (reducedMotion) return;
    sweep.set(withRepeat(withTiming(1, { duration: 60000, easing: Easing.linear }), -1));
  }, [reducedMotion, sweep]);

  const handStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${sweep.get() * 360}deg` }] }));

  return (
    <View style={styles.dial}>
      <View style={styles.dialInner} />
      {Array.from({ length: 12 }, (_, i) => (
        <View key={i} style={[styles.indexWrap, { transform: [{ rotate: `${i * 30}deg` }] }]}>
          <View style={[styles.index, i % 3 === 0 && styles.indexMajor]} />
        </View>
      ))}
      <View style={[styles.handWrap, { transform: [{ rotate: '-50deg' }] }]}>
        <View style={[styles.hand, { height: DIAL * 0.3, marginTop: DIAL * 0.2 }]} />
      </View>
      <View style={[styles.handWrap, { transform: [{ rotate: '60deg' }] }]}>
        <View style={[styles.hand, { height: DIAL * 0.4, marginTop: DIAL * 0.1, width: 2.5 }]} />
      </View>
      <Animated.View style={[styles.handWrap, handStyle]}>
        <View style={styles.seconds} />
      </Animated.View>
      <View style={styles.pinion} />
    </View>
  );
}

function ApertureVisual() {
  return (
    <View style={styles.apertureBox}>
      <CornerFrame inset={0} size={40} />
      <Aperture size={120} motion="idle" />
    </View>
  );
}

function People() {
  const names = ['Ana Duarte', 'Kenji Mori', 'Leo Brandt'];
  return (
    <View style={styles.people}>
      {names.map((n, i) => (
        <View key={n} style={[styles.person, i === 1 && styles.personFront]}>
          <Avatar name={n} size={i === 1 ? 108 : 86} ring={i === 1} />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.md,
  },
  dots: { flexDirection: 'row', gap: 6 },
  dot: { height: 6, borderRadius: 3, backgroundColor: colors.gold },
  skipText: { ...typography.label, color: colors.textMuted },

  pager: { flex: 1 },
  page: { paddingHorizontal: spacing.xl, justifyContent: 'center' },
  visualWrap: { height: 300, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.xl },
  // Fits inside visualWrap and is clipped to a circle — never spills out.
  visualGlow: { position: 'absolute', width: 300, height: 300, borderRadius: 150, overflow: 'hidden' },
  copy: { gap: spacing.md },
  eyebrow: { ...typography.eyebrow },
  title: { ...typography.display, color: colors.textPrimary },
  body: { ...typography.body, fontSize: 16, lineHeight: 24, color: colors.textSecondary },

  footer: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xxl, paddingTop: spacing.md, gap: spacing.sm },

  dial: {
    width: DIAL,
    height: DIAL,
    borderRadius: DIAL / 2,
    borderWidth: 1.5,
    borderColor: colors.gold,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dialInner: {
    position: 'absolute',
    width: DIAL - 22,
    height: DIAL - 22,
    borderRadius: (DIAL - 22) / 2,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.hairlineGold,
  },
  indexWrap: { position: 'absolute', width: DIAL, height: DIAL, alignItems: 'center', paddingTop: 18 },
  index: { width: 2, height: 8, backgroundColor: colors.goldMuted },
  indexMajor: { width: 3, height: 14, backgroundColor: colors.goldLight },
  handWrap: { position: 'absolute', width: DIAL, height: DIAL, alignItems: 'center', justifyContent: 'flex-start' },
  hand: { width: 3.5, borderRadius: 2, backgroundColor: colors.textPrimary },
  seconds: { width: 1.2, height: DIAL * 0.44, marginTop: DIAL * 0.06, backgroundColor: colors.gold },
  pinion: { width: 9, height: 9, borderRadius: 4.5, backgroundColor: colors.gold },

  apertureBox: { width: 200, height: 200, alignItems: 'center', justifyContent: 'center' },

  people: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  person: { marginHorizontal: -14, opacity: 0.75 },
  personFront: { zIndex: 1, opacity: 1 },
});
