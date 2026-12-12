import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useState } from 'react';
import { LayoutChangeEvent, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  FadeInDown,
  FadeOut,
  FadeOutUp,
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';
import { Aperture } from '@/components/Aperture';
import { colors, easing, fonts, spacing, typography } from '@/theme';

// ─── Corner brackets (viewfinder frame) ──────────────────────────────────────

function Corner({ pos, size, color }: { pos: 'tl' | 'tr' | 'bl' | 'br'; size: number; color: string }) {
  const t = pos[0] === 't';
  const l = pos[1] === 'l';
  return (
    <View
      pointerEvents="none"
      style={{
        position: 'absolute',
        width: size,
        height: size,
        [t ? 'top' : 'bottom']: 0,
        [l ? 'left' : 'right']: 0,
        borderColor: color,
        [t ? 'borderTopWidth' : 'borderBottomWidth']: 2,
        [l ? 'borderLeftWidth' : 'borderRightWidth']: 2,
        [`border${t ? 'Top' : 'Bottom'}${l ? 'Left' : 'Right'}Radius`]: 14,
      }}
    />
  );
}

export function CornerFrame({ inset = 16, size = 34, color = colors.gold }: { inset?: number; size?: number; color?: string }) {
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { margin: inset }]}>
      <Corner pos="tl" size={size} color={color} />
      <Corner pos="tr" size={size} color={color} />
      <Corner pos="bl" size={size} color={color} />
      <Corner pos="br" size={size} color={color} />
    </View>
  );
}

// ─── Empty viewfinder ────────────────────────────────────────────────────────

/** Shown before a photo is chosen: a breathing viewfinder inviting a shot. */
export function Viewfinder() {
  const reducedMotion = useReducedMotion();
  const breathe = useSharedValue(0);

  useEffect(() => {
    if (reducedMotion) return;
    breathe.set(withRepeat(withTiming(1, { duration: 2200, easing: easing.inOut }), -1, true));
  }, [reducedMotion, breathe]);

  const frameStyle = useAnimatedStyle(() => ({
    opacity: 0.55 + breathe.get() * 0.45,
    transform: [{ scale: 1 - breathe.get() * 0.02 }],
  }));

  return (
    <View style={styles.viewfinder}>
      <LinearGradient
        colors={['rgba(200,169,106,0.10)', 'rgba(200,169,106,0)']}
        start={{ x: 0.5, y: 0.3 }}
        end={{ x: 0.5, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      <Animated.View style={[StyleSheet.absoluteFill, frameStyle]}>
        <CornerFrame inset={22} size={42} />
      </Animated.View>
      <Aperture size={84} motion="idle" tint={colors.goldBorder} />
      <Text style={styles.vfTitle}>Frame the dial</Text>
      <Text style={styles.vfSub}>Tap to photograph your watch</Text>
    </View>
  );
}

// ─── Scanning overlay ────────────────────────────────────────────────────────

const IDENTIFY_STEPS = [
  'Reading the dial…',
  'Studying the case and bezel…',
  'Checking the reference…',
  'Consulting the catalogue…',
];
const ENRICH_STEPS = ['Filling in the specifications…', 'Cross-checking the calibre…', 'Finishing the dossier…'];

/** Gold scan line sweeping the photo + cycling status copy while the AI works. */
export function ScanOverlay({ mode }: { mode: 'identifying' | 'enriching' }) {
  const reducedMotion = useReducedMotion();
  const [h, setH] = useState(0);
  const [step, setStep] = useState(0);
  const y = useSharedValue(0);
  const steps = mode === 'identifying' ? IDENTIFY_STEPS : ENRICH_STEPS;

  useEffect(() => {
    if (reducedMotion || !h) return;
    y.set(
      withRepeat(
        withSequence(
          withTiming(h, { duration: 1700, easing: Easing.inOut(Easing.cubic) }),
          withTiming(0, { duration: 1700, easing: Easing.inOut(Easing.cubic) }),
        ),
        -1,
      ),
    );
  }, [reducedMotion, h, y]);

  useEffect(() => {
    const t = setInterval(() => setStep((s) => (s + 1) % steps.length), 1800);
    return () => clearInterval(t);
  }, [steps.length]);

  const lineStyle = useAnimatedStyle(() => ({ transform: [{ translateY: y.get() - 60 }] }));

  return (
    <Animated.View
      entering={FadeIn.duration(300)}
      exiting={FadeOut.duration(300)}
      style={StyleSheet.absoluteFill}
      onLayout={(e: LayoutChangeEvent) => setH(e.nativeEvent.layout.height)}
    >
      <View style={[StyleSheet.absoluteFill, styles.scanDim]} />
      {!reducedMotion && h > 0 ? (
        <Animated.View pointerEvents="none" style={[styles.scanBand, lineStyle]}>
          <LinearGradient
            colors={['rgba(230,211,163,0)', 'rgba(230,211,163,0.22)', 'rgba(230,211,163,0)']}
            style={StyleSheet.absoluteFill}
          />
          <View style={styles.scanLine} />
        </Animated.View>
      ) : null}
      <CornerFrame inset={18} size={36} color={colors.goldLight} />
      <View style={styles.scanCenter}>
        <Aperture size={52} motion="loading" tint={colors.goldLight} />
        <View style={styles.scanTextBox}>
          <Animated.Text
            key={`${mode}-${step}`}
            entering={FadeInDown.duration(260)}
            exiting={FadeOutUp.duration(200)}
            style={styles.scanText}
          >
            {steps[step]}
          </Animated.Text>
        </View>
      </View>
    </Animated.View>
  );
}

// ─── Confidence ring ─────────────────────────────────────────────────────────

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

/** Circular gauge that fills to the AI's confidence once results land. */
export function ConfidenceRing({ value, size = 64 }: { value: number; size?: number }) {
  const reducedMotion = useReducedMotion();
  const stroke = 4;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const clamped = Math.max(0, Math.min(1, value));
  const progress = useSharedValue(reducedMotion ? clamped : 0);

  useEffect(() => {
    progress.set(reducedMotion ? clamped : withDelay(250, withTiming(clamped, { duration: 1100, easing: easing.luxe })));
  }, [clamped, reducedMotion, progress]);

  const animatedProps = useAnimatedProps(() => ({ strokeDashoffset: c * (1 - progress.get()) }));
  const tint = clamped >= 0.75 ? colors.gold : clamped >= 0.45 ? colors.goldMuted : colors.danger;

  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={colors.border} strokeWidth={stroke} fill="none" />
        <AnimatedCircle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={tint}
          strokeWidth={stroke}
          strokeLinecap="round"
          fill="none"
          strokeDasharray={`${c} ${c}`}
          animatedProps={animatedProps}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </Svg>
      <Text style={styles.ringValue}>{Math.round(clamped * 100)}</Text>
      <Text style={styles.ringPct}>%</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  viewfinder: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.xl,
  },
  vfTitle: { ...typography.title, color: colors.textPrimary, marginTop: spacing.md },
  vfSub: { ...typography.caption, color: colors.textMuted, textAlign: 'center' },

  scanDim: { backgroundColor: 'rgba(6,6,7,0.45)' },
  scanBand: { position: 'absolute', left: 0, right: 0, height: 120, justifyContent: 'center' },
  scanLine: {
    height: 1.5,
    backgroundColor: colors.goldLight,
    shadowColor: colors.gold,
    shadowOpacity: 0.9,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 0 },
  },
  scanCenter: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', gap: spacing.lg },
  scanTextBox: { height: 24, justifyContent: 'center' },
  scanText: { ...typography.bodyStrong, color: colors.textPrimary, letterSpacing: 0.3 },

  ringValue: { fontFamily: fonts.bodySemiBold, fontSize: 20, lineHeight: 24, fontVariant: ['lining-nums', 'tabular-nums'], color: colors.textPrimary },
  ringPct: { ...typography.micro, fontSize: 8, color: colors.textMuted, marginTop: -2 },
});
