import { Image } from 'expo-image';
import { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  SharedValue,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { colors, typography } from '@/theme';

export type OrbitWatch = {
  id: string;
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

const ORBIT_HEIGHT = 300;
const ORBIT_DURATION_MS = 52000;
const PLANET_SIZE = 62;
const AVATAR_SIZE = 92;

export function WatchOrbit({ watches, avatarUri, initials, width, onPressWatch }: Props) {
  const progress = useSharedValue(0);
  const reducedMotion = useReducedMotion();

  const radiusX = width / 2 - PLANET_SIZE / 2 - 10;
  const radiusY = 58;
  const centerY = ORBIT_HEIGHT / 2;

  useEffect(() => {
    if (reducedMotion) return;
    progress.value = withRepeat(
      withTiming(1, { duration: ORBIT_DURATION_MS, easing: Easing.linear }),
      -1,
    );
  }, [reducedMotion, progress]);

  return (
    <View style={[styles.stage, { width, height: ORBIT_HEIGHT }]}>
      {/* Ambient glow behind the sun */}
      <View style={[styles.glow, styles.glowOuter, { top: centerY - 90, left: width / 2 - 90 }]} />
      <View style={[styles.glow, styles.glowInner, { top: centerY - 62, left: width / 2 - 62 }]} />

      {/* Orbit ring: a circle squashed into an ellipse */}
      <View
        pointerEvents="none"
        style={[
          styles.ring,
          {
            width: radiusX * 2,
            height: radiusX * 2,
            borderRadius: radiusX,
            top: centerY - radiusX,
            left: width / 2 - radiusX,
            transform: [{ scaleY: radiusY / radiusX }],
          },
        ]}
      />

      {/* The sun: collector avatar */}
      <View
        style={[
          styles.avatar,
          { top: centerY - AVATAR_SIZE / 2, left: width / 2 - AVATAR_SIZE / 2 },
        ]}
      >
        {avatarUri ? (
          <Image source={avatarUri} style={styles.avatarImage} contentFit="cover" />
        ) : (
          <Text style={styles.avatarText}>{initials}</Text>
        )}
      </View>

      {/* The planets */}
      {watches.map((watch, index) => (
        <OrbitPlanet
          key={watch.id}
          watch={watch}
          index={index}
          count={watches.length}
          progress={progress}
          radiusX={radiusX}
          radiusY={radiusY}
          centerX={width / 2}
          centerY={centerY}
          onPress={onPressWatch ? () => onPressWatch(watch.id) : undefined}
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
  radiusX: number;
  radiusY: number;
  centerX: number;
  centerY: number;
  onPress?: () => void;
}) {
  const phaseOffset = (index / count) * Math.PI * 2;

  const animatedStyle = useAnimatedStyle(() => {
    const phase = progress.value * Math.PI * 2 + phaseOffset;
    // depth: +1 = nearest to the viewer, -1 = behind the sun
    const depth = Math.cos(phase);
    const near = (depth + 1) / 2;
    return {
      transform: [
        { translateX: Math.sin(phase) * radiusX },
        { translateY: depth * radiusY },
        { scale: 0.55 + 0.45 * near },
      ],
      opacity: 0.35 + 0.65 * near,
      zIndex: 100 + Math.round(depth * 60),
    };
  });

  return (
    <Animated.View
      style={[
        styles.planet,
        { top: centerY - PLANET_SIZE / 2, left: centerX - PLANET_SIZE / 2 },
        animatedStyle,
      ]}
    >
      <Pressable
        onPress={onPress}
        disabled={!onPress}
        style={({ pressed }) => [styles.planetInner, pressed && { opacity: 0.8 }]}
      >
        {watch.imageUri ? (
          <Image source={watch.imageUri} style={styles.planetImage} contentFit="cover" />
        ) : (
          <Text style={styles.planetFallback}>{watch.brand.slice(0, 1).toUpperCase() || '·'}</Text>
        )}
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  stage: { alignSelf: 'center' },
  glow: { position: 'absolute', backgroundColor: colors.gold },
  glowOuter: { width: 180, height: 180, borderRadius: 90, opacity: 0.04 },
  glowInner: { width: 124, height: 124, borderRadius: 62, opacity: 0.07 },
  ring: {
    position: 'absolute',
    borderWidth: 1,
    borderColor: 'rgba(212, 175, 55, 0.22)',
  },
  avatar: {
    position: 'absolute',
    width: AVATAR_SIZE,
    height: AVATAR_SIZE,
    borderRadius: AVATAR_SIZE / 2,
    backgroundColor: colors.surface,
    borderWidth: 2,
    borderColor: colors.gold,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    zIndex: 100,
  },
  avatarImage: { width: '100%', height: '100%' },
  avatarText: { ...typography.title, color: colors.gold, fontSize: 30, fontWeight: '800' },
  planet: {
    position: 'absolute',
    width: PLANET_SIZE,
    height: PLANET_SIZE,
  },
  planetInner: {
    width: PLANET_SIZE,
    height: PLANET_SIZE,
    borderRadius: PLANET_SIZE / 2,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: 'rgba(212, 175, 55, 0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  planetImage: { width: '100%', height: '100%' },
  planetFallback: { ...typography.heading, color: colors.goldMuted, fontWeight: '700' },
});
