import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  SharedValue,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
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

const ORBIT_HEIGHT = 320;
const ORBIT_DURATION_MS = 52000;
const PLANET_SIZE = 64;
const AVATAR_SIZE = 100;
const RING = 2.5;

/**
 * The collector as the sun, their watches orbiting on a tilted ellipse.
 * Planets fan out from the centre on mount, then drift; nearer planets are
 * larger and brighter for depth.
 */
export function WatchOrbit({ watches, avatarUri, initials, width, onPressWatch }: Props) {
  const progress = useSharedValue(0);
  const spread = useSharedValue(0);
  const reducedMotion = useReducedMotion();

  const radiusX = width / 2 - PLANET_SIZE / 2 - 10;
  const radiusY = 64;
  const centerY = ORBIT_HEIGHT / 2;

  useEffect(() => {
    spread.set(reducedMotion ? 1 : withTiming(1, { duration: 1200, easing: easing.luxe }));
    if (reducedMotion) return;
    progress.set(withRepeat(withTiming(1, { duration: ORBIT_DURATION_MS, easing: Easing.linear }), -1));
  }, [reducedMotion, progress, spread]);

  const ellipse = (rx: number, ry: number) => ({
    width: rx * 2,
    height: rx * 2,
    borderRadius: rx,
    top: centerY - rx,
    left: width / 2 - rx,
    transform: [{ scaleY: ry / rx }],
  });

  return (
    <View style={[styles.stage, { width, height: ORBIT_HEIGHT }]}>
      <LinearGradient
        pointerEvents="none"
        colors={gradients.goldGlow}
        start={{ x: 0.5, y: 0.5 }}
        end={{ x: 0.5, y: 1 }}
        style={[styles.glow, { top: centerY - 110, left: width / 2 - 110 }]}
      />

      {/* Two orbit rings: the path, and a fainter outer echo for depth. */}
      <View pointerEvents="none" style={[styles.ringOuter, ellipse(radiusX + 14, radiusY + 10)]} />
      <View pointerEvents="none" style={[styles.ring, ellipse(radiusX, radiusY)]} />

      {/* The sun: collector portrait in a gold ring */}
      <View
        style={[
          styles.sun,
          shadows.gold,
          { top: centerY - AVATAR_SIZE / 2, left: width / 2 - AVATAR_SIZE / 2 },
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
          centerX={width / 2}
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
    // depth: +1 = nearest to the viewer, -1 = behind the sun
    const depth = Math.cos(phase);
    const near = (depth + 1) / 2;
    const s = spread.get();
    return {
      transform: [
        { translateX: Math.sin(phase) * radiusX * s },
        { translateY: depth * radiusY * s },
        { scale: (0.55 + 0.45 * near) * (0.4 + 0.6 * s) },
      ],
      opacity: (0.3 + 0.7 * near) * s,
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
        style={[styles.planetInner, shadows.md]}
        accessibilityRole="button"
        accessibilityLabel={watch.brand}
      >
        {watch.imageUri ? (
          <Image source={watch.imageUri} style={StyleSheet.absoluteFill} contentFit="cover" transition={250} />
        ) : (
          <Text style={styles.planetFallback}>{watch.brand.slice(0, 1).toUpperCase() || '·'}</Text>
        )}
      </PressableScale>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  stage: { alignSelf: 'center' },
  glow: { position: 'absolute', width: 220, height: 220, borderRadius: 110 },
  ring: { position: 'absolute', borderWidth: 1, borderColor: colors.goldBorder },
  ringOuter: { position: 'absolute', borderWidth: StyleSheet.hairlineWidth, borderColor: colors.hairlineGold },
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
    width: AVATAR_SIZE - RING * 2 - 6,
    height: AVATAR_SIZE - RING * 2 - 6,
    borderRadius: AVATAR_SIZE,
    borderWidth: 3,
    borderColor: colors.bg,
    backgroundColor: colors.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  sunInitials: { fontFamily: fonts.displaySemiBold, fontSize: 34, color: colors.goldLight },
  planet: { position: 'absolute', width: PLANET_SIZE, height: PLANET_SIZE },
  planetInner: {
    width: PLANET_SIZE,
    height: PLANET_SIZE,
    borderRadius: PLANET_SIZE / 2,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1.5,
    borderColor: colors.goldBorder,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  planetFallback: { fontFamily: fonts.displaySemiBold, fontSize: 22, color: colors.goldLight },
});
