import { LinearGradient } from 'expo-linear-gradient';
import { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Extrapolation,
  interpolate,
  SharedValue,
  useAnimatedStyle,
} from 'react-native-reanimated';
import { colors, gradients } from '@/theme';

type Props = {
  /** Scroll offset from useScrollOffset / useAnimatedScrollHandler. */
  scrollY: SharedValue<number>;
  height: number;
  /** The image (or any visual) to parallax. Rendered absolutely filling the hero. */
  children: ReactNode;
  /** Content pinned to the bottom of the hero (title, chips…). Fades out on scroll. */
  overlay?: ReactNode;
};

/**
 * Catalogue-cover hero. Pulling down stretches the photo; scrolling up makes
 * it recede — it shrinks, darkens and drifts slower than the page while the
 * content sheet (opaque, rendered after it) slides over it. Nothing below the
 * hero is ever drawn on top of the photo. Place it as the first child of an
 * Animated.ScrollView, followed by an opaque content container.
 */
export function ParallaxHero({ scrollY, height, children, overlay }: Props) {
  const imageStyle = useAnimatedStyle(() => {
    const y = scrollY.get();
    if (y < 0) {
      return { transform: [{ translateY: y / 2 }, { scale: 1 + -y / height }] };
    }
    return {
      transform: [
        { translateY: y * 0.4 },
        { scale: interpolate(y, [0, height], [1, 0.82], Extrapolation.CLAMP) },
      ],
    };
  });

  const dimStyle = useAnimatedStyle(() => ({
    opacity: interpolate(scrollY.get(), [0, height * 0.8], [0, 0.65], Extrapolation.CLAMP),
  }));

  // The title moves with the photo and fades before the content sheet
  // reaches it, handing off to the compact top bar's title.
  const overlayStyle = useAnimatedStyle(() => {
    const y = scrollY.get();
    return {
      opacity: interpolate(y, [height * 0.1, height * 0.45], [1, 0], Extrapolation.CLAMP),
      transform: [{ translateY: y < 0 ? y / 2 : y * 0.4 }],
    };
  });

  return (
    <View style={{ height, overflow: 'visible' }}>
      <Animated.View style={[StyleSheet.absoluteFill, imageStyle]}>{children}</Animated.View>
      <LinearGradient
        pointerEvents="none"
        colors={gradients.heroFade}
        locations={[0.35, 0.75, 1]}
        style={StyleSheet.absoluteFill}
      />
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.dim, dimStyle]} />
      {overlay ? <Animated.View style={[styles.overlay, overlayStyle]}>{overlay}</Animated.View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  dim: { backgroundColor: colors.bg },
  overlay: { position: 'absolute', left: 0, right: 0, bottom: 0 },
});
