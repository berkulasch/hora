import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  SharedValue,
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Defs, Ellipse, LinearGradient as SvgGradient, RadialGradient, Stop } from 'react-native-svg';
import { PressableScale } from '@/components/ui/PressableScale';
import { colors, easing, fonts, gradients, shadows } from '@/theme';

export type OrbitWatch = {
  id: string;
  watchId: string;
  imageUri: string | null;
  brand: string;
};

type Props = {
  watches: OrbitWatch[];
  avatarUri?: string;
  initials: string;
  width: number;
  onPressWatch?: (watchId: string) => void;
};

const ORBIT_HEIGHT = 360;
const ORBIT_DURATION_MS = 48000;
const GLINT_DURATION_MS = 7000;
const PLANET_SIZE = 80;
const AVATAR_SIZE = 60;
const RING = 2;

// Depth range: a watch behind the collector shrinks to FAR, one swinging
// past the viewer swells to NEAR. The curve is biased so the growth happens
// mostly in the front half of the orbit — it feels like it comes at you.
const FAR_SCALE = 0.38;
const NEAR_SCALE = 1.22;

const AnimatedEllipse = Animated.createAnimatedComponent(Ellipse);

/** Ramanujan's approximation — close enough to size a dash on the ring. */
function ellipseLength(rx: number, ry: number) {
  const h = ((rx - ry) * (rx - ry)) / ((rx + ry) * (rx + ry));
  return Math.PI * (rx + ry) * (1 + (3 * h) / (10 + Math.sqrt(4 - 3 * h)));
}

/**
 * The collector at the centre, their watches orbiting on a tilted ellipse.
 * The watches are the subject: they swell as they swing toward the viewer
 * and recede behind the portrait. The orbit paths are drawn as polished
 * gold rings with a glint that runs along them.
 */
export function WatchOrbit({ watches, avatarUri, initials, width, onPressWatch }: Props) {
  const progress = useSharedValue(0);
  const spread = useSharedValue(0);
  const glint = useSharedValue(0);
  const reducedMotion = useReducedMotion();

  const centerX = width / 2;
  const centerY = ORBIT_HEIGHT / 2 - 6;
  const radiusX = width / 2 - (PLANET_SIZE * NEAR_SCALE) / 2 + 4;
  const radiusY = 92;
  const outerRx = radiusX + 18;
  const outerRy = radiusY + 16;

  useEffect(() => {
    spread.set(reducedMotion ? 1 : withTiming(1, { duration: 1400, easing: easing.luxe }));
    if (reducedMotion) return;
    progress.set(withRepeat(withTiming(1, { duration: ORBIT_DURATION_MS, easing: Easing.linear }), -1));
    glint.set(withRepeat(withTiming(1, { duration: GLINT_DURATION_MS, easing: Easing.linear }), -1));
  }, [reducedMotion, progress, spread, glint]);

  const innerLen = ellipseLength(radiusX, radiusY);
  const outerLen = ellipseLength(outerRx, outerRy);
  // A glint about a tenth of the ring long, travelling with the watches;
  // the outer ring's runs the other way at a different speed.
  const innerGlint = useAnimatedProps(() => ({ strokeDashoffset: glint.get() * innerLen }));
  const outerGlint = useAnimatedProps(() => ({ strokeDashoffset: -glint.get() * outerLen * 0.6 }));

  return (
    <View style={[styles.stage, { width, height: ORBIT_HEIGHT }]}>
      <Svg width={width} height={ORBIT_HEIGHT} style={StyleSheet.absoluteFill} pointerEvents="none">
        <Defs>
          <SvgGradient id="goldRing" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor="#F3E4BC" />
            <Stop offset="0.3" stopColor={colors.gold} />
            <Stop offset="0.55" stopColor="#7E6538" />
            <Stop offset="0.8" stopColor={colors.gold} />
            <Stop offset="1" stopColor="#EBD9A8" />
          </SvgGradient>
          {/* A faint warm pool under the collector — present, not dominant. */}
          <RadialGradient id="pool" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={colors.gold} stopOpacity="0.10" />
            <Stop offset="1" stopColor={colors.gold} stopOpacity="0" />
          </RadialGradient>
        </Defs>

        <Ellipse cx={centerX} cy={centerY} rx={70} ry={54} fill="url(#pool)" />

        {/* Outer echo ring */}
        <Ellipse cx={centerX} cy={centerY} rx={outerRx} ry={outerRy} stroke="url(#goldRing)" strokeOpacity={0.12} strokeWidth={5} fill="none" />
        <Ellipse cx={centerX} cy={centerY} rx={outerRx} ry={outerRy} stroke="url(#goldRing)" strokeOpacity={0.45} strokeWidth={0.75} fill="none" />
        {!reducedMotion ? (
          <AnimatedEllipse
            cx={centerX}
            cy={centerY}
            rx={outerRx}
            ry={outerRy}
            stroke="#FFF6DE"
            strokeOpacity={0.55}
            strokeWidth={1}
            strokeLinecap="round"
            strokeDasharray={`${outerLen * 0.06} ${outerLen * 0.94}`}
            fill="none"
            animatedProps={outerGlint}
          />
        ) : null}

        {/* Main orbit: soft halo, polished band, bright core line, glint */}
        <Ellipse cx={centerX} cy={centerY} rx={radiusX} ry={radiusY} stroke="url(#goldRing)" strokeOpacity={0.16} strokeWidth={7} fill="none" />
        <Ellipse cx={centerX} cy={centerY} rx={radiusX} ry={radiusY} stroke="url(#goldRing)" strokeWidth={1.75} fill="none" />
        <Ellipse cx={centerX} cy={centerY - 0.6} rx={radiusX} ry={radiusY} stroke="#FFF3D6" strokeOpacity={0.35} strokeWidth={0.5} fill="none" />
        {!reducedMotion ? (
          <>
            <AnimatedEllipse
              cx={centerX}
              cy={centerY}
              rx={radiusX}
              ry={radiusY}
              stroke="#FFF6DE"
              strokeOpacity={0.25}
              strokeWidth={6}
              strokeLinecap="round"
              strokeDasharray={`${innerLen * 0.1} ${innerLen * 0.9}`}
              fill="none"
              animatedProps={innerGlint}
            />
            <AnimatedEllipse
              cx={centerX}
              cy={centerY}
              rx={radiusX}
              ry={radiusY}
              stroke="#FFFBF0"
              strokeWidth={2}
              strokeLinecap="round"
              strokeDasharray={`${innerLen * 0.07} ${innerLen * 0.93}`}
              fill="none"
              animatedProps={innerGlint}
            />
          </>
        ) : null}
      </Svg>

      {/* The collector: a small portrait in a gold ring */}
      <View
        style={[
          styles.sun,
          shadows.gold,
          { top: centerY - AVATAR_SIZE / 2, left: centerX - AVATAR_SIZE / 2 },
        ]}
      >
        <LinearGradient colors={gradients.goldSheen} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.sunRing} />
        <View style={styles.sunDisc}>
          {avatarUri ? (
            <Image source={avatarUri} style={StyleSheet.absoluteFill} contentFit="cover" transition={250} />
          ) : (
            <Text style={styles.sunInitials}>{initials}</Text>
          )}
        </View>
      </View>

      {watches.map((watch, index) => (
        <OrbitPlanet
          key={watch.id}
          watch={watch}
          index={index}
          count={watches.length}
          progress={progress}
          spread={spread}
          radiusX={radiusX}
          radiusY={radiusY}
          centerX={centerX}
          centerY={centerY}
          onPress={onPressWatch ? () => onPressWatch(watch.watchId) : undefined}
        />
      ))}
    </View>
  );
}

function OrbitPlanet({
  watch,
  index,
  count,
  progress,
  spread,
  radiusX,
  radiusY,
  centerX,
  centerY,
  onPress,
}: {
  watch: OrbitWatch;
  index: number;
  count: number;
  progress: SharedValue<number>;
  spread: SharedValue<number>;
  radiusX: number;
  radiusY: number;
  centerX: number;
  centerY: number;
  onPress?: () => void;
}) {
  const phaseOffset = (index / count) * Math.PI * 2;

  const animatedStyle = useAnimatedStyle(() => {
    const phase = progress.get() * Math.PI * 2 + phaseOffset;
    // depth: +1 = nearest to the viewer, -1 = behind the collector
    const depth = Math.cos(phase);
    const near = (depth + 1) / 2;
    const swell = near * near * (3 - 2 * near); // smoothstep: slow at the back, fast in front
    const s = spread.get();
    return {
      transform: [
        { translateX: Math.sin(phase) * radiusX * s },
        { translateY: depth * radiusY * s },
        { scale: (FAR_SCALE + (NEAR_SCALE - FAR_SCALE) * swell) * (0.3 + 0.7 * s) },
      ],
      opacity: (0.35 + 0.65 * swell) * s,
      zIndex: 100 + Math.round(depth * 60),
    };
  });

  return (
    <Animated.View
      style={[styles.planet, { top: centerY - PLANET_SIZE / 2, left: centerX - PLANET_SIZE / 2 }, animatedStyle]}
    >
      <PressableScale
        onPress={onPress}
        disabled={!onPress}
        scaleTo={0.9}
        style={[styles.planetShell, shadows.lg]}
        accessibilityRole="button"
        accessibilityLabel={watch.brand}
      >
        <LinearGradient colors={gradients.goldSheen} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.planetRing} />
        <View style={styles.planetInner}>
          {watch.imageUri ? (
            <Image source={watch.imageUri} style={StyleSheet.absoluteFill} contentFit="cover" transition={250} />
          ) : (
            <Text style={styles.planetFallback}>{watch.brand.slice(0, 1).toUpperCase() || '·'}</Text>
          )}
        </View>
      </PressableScale>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  stage: { alignSelf: 'center' },
  sun: {
    position: 'absolute',
    width: AVATAR_SIZE,
    height: AVATAR_SIZE,
    borderRadius: AVATAR_SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 100,
  },
  sunRing: { ...StyleSheet.absoluteFill, borderRadius: AVATAR_SIZE / 2 },
  sunDisc: {
    width: AVATAR_SIZE - RING * 2,
    height: AVATAR_SIZE - RING * 2,
    borderRadius: AVATAR_SIZE,
    borderWidth: 2,
    borderColor: colors.bg,
    backgroundColor: colors.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  sunInitials: { fontFamily: fonts.displaySemiBold, fontSize: 20, color: colors.goldLight },
  planet: { position: 'absolute', width: PLANET_SIZE, height: PLANET_SIZE },
  planetShell: {
    width: PLANET_SIZE,
    height: PLANET_SIZE,
    borderRadius: PLANET_SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  planetRing: { ...StyleSheet.absoluteFill, borderRadius: PLANET_SIZE / 2 },
  planetInner: {
    width: PLANET_SIZE - 4,
    height: PLANET_SIZE - 4,
    borderRadius: PLANET_SIZE / 2,
    backgroundColor: colors.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  planetFallback: { fontFamily: fonts.displaySemiBold, fontSize: 24, color: colors.goldLight },
});
