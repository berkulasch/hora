import { useEffect } from 'react';
import { StyleSheet, View, ViewStyle } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { colors } from '@/theme';

/**
 * The signature motif — a camera-aperture iris, one ring + one dot.
 *
 * The rule "your shelf is your watches, not the catalog" is enforced by the
 * capture flow; the aperture is that flow's visual shorthand. Reused as:
 *  - the shelf tab's icon (small, static)
 *  - the empty-shelf hero (large, spinning slowly)
 *  - the image-upload spinner (medium, spinning at load speed)
 *
 * One shape, three uses. Every other decorative flourish in the app can go.
 */
type Props = {
  /** Outer ring diameter in px. Ring width scales with this. */
  size: number;
  /** 'still' = static ring + dot. 'idle' = ring rotates once every ~4s.
   *  'loading' = ring rotates once every ~1s. Motion is honored via
   *  useReducedMotion — under reduced motion we render still regardless. */
  motion?: 'still' | 'idle' | 'loading';
  /** Ring + dot color. Defaults to brand gold. Pass a muted token for a
   *  quieter placement (e.g. inactive tab icon). */
  tint?: string;
  style?: ViewStyle;
};

export function Aperture({ size, motion = 'still', tint = colors.gold, style }: Props) {
  const rotation = useSharedValue(0);
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    if (reducedMotion || motion === 'still') return;
    const duration = motion === 'loading' ? 1100 : 4200;
    rotation.value = withRepeat(
      withTiming(1, { duration, easing: Easing.linear }),
      -1,
    );
  }, [motion, reducedMotion, rotation]);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${rotation.value * 360}deg` }],
  }));

  const ringWidth = Math.max(1.5, size / 24);
  const dotSize = Math.max(4, size / 4);

  return (
    <View style={[styles.wrap, { width: size, height: size }, style]}>
      <Animated.View
        style={[
          styles.ring,
          {
            width: size,
            height: size,
            borderRadius: size / 2,
            borderWidth: ringWidth,
            borderColor: tint,
            // The subtle break in the ring is the aperture "opening". Setting
            // one border side to transparent creates the C-shape without any
            // extra masks.
            borderRightColor: 'transparent',
          },
          animatedStyle,
        ]}
      />
      <View
        style={{
          width: dotSize,
          height: dotSize,
          borderRadius: dotSize / 2,
          backgroundColor: tint,
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  ring: {
    position: 'absolute',
  },
});
