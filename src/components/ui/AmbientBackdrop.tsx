import { LinearGradient } from 'expo-linear-gradient';
import { useEffect } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { Aperture } from '@/components/Aperture';
import { colors } from '@/theme';

/**
 * Slow, drifting warm glow behind full-screen moments (sign-in, onboarding):
 * two soft gold orbs orbiting off-screen plus a giant faint aperture.
 */
export function AmbientBackdrop() {
  const { width, height } = useWindowDimensions();
  const reducedMotion = useReducedMotion();
  const t = useSharedValue(0);

  useEffect(() => {
    if (reducedMotion) return;
    t.set(withRepeat(withTiming(1, { duration: 14000, easing: Easing.inOut(Easing.sin) }), -1, true));
  }, [reducedMotion, t]);

  const orbA = useAnimatedStyle(() => ({
    transform: [{ translateX: -width * 0.25 + t.get() * width * 0.3 }, { translateY: -height * 0.1 + t.get() * 60 }],
  }));
  const orbB = useAnimatedStyle(() => ({
    transform: [{ translateX: width * 0.35 - t.get() * width * 0.25 }, { translateY: height * 0.55 - t.get() * 80 }],
  }));

  const orbSize = width * 1.1;

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Animated.View style={[styles.orb, { width: orbSize, height: orbSize, borderRadius: orbSize / 2 }, orbA]}>
        <LinearGradient
          colors={['rgba(200,169,106,0.20)', 'rgba(200,169,106,0)']}
          start={{ x: 0.5, y: 0.5 }}
          end={{ x: 1, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
      </Animated.View>
      <Animated.View style={[styles.orb, { width: orbSize * 0.8, height: orbSize * 0.8, borderRadius: orbSize }, orbB]}>
        <LinearGradient
          colors={['rgba(142,116,68,0.18)', 'rgba(142,116,68,0)']}
          start={{ x: 0.5, y: 0.5 }}
          end={{ x: 0, y: 0 }}
          style={StyleSheet.absoluteFill}
        />
      </Animated.View>
      <View style={[styles.aperture, { top: height * 0.08, right: -width * 0.35 }]}>
        <Aperture size={width * 0.95} motion="idle" tint="rgba(200,169,106,0.06)" />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  orb: { position: 'absolute', overflow: 'hidden', backgroundColor: colors.transparent },
  aperture: { position: 'absolute' },
});
