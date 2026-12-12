import { ComponentRef, forwardRef } from 'react';
import { GestureResponderEvent, Pressable, PressableProps, StyleProp, StyleSheet, ViewStyle } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { HapticKind, haptics } from '@/lib/haptics';
import { springs } from '@/theme';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export type PressableScaleProps = Omit<PressableProps, 'style'> & {
  style?: StyleProp<ViewStyle>;
  /** Scale while pressed. 0.97 suits buttons; cards look better at ~0.98. */
  scaleTo?: number;
  /** Dim while pressed, on top of the scale. */
  dimTo?: number;
  /** Haptic fired on press-in. `false` to disable. */
  haptic?: HapticKind | false;
};

/**
 * The app's one pressable: springs down on touch, springs back on release,
 * with a light haptic. Replaces the per-screen `pressed && { opacity }` styles.
 */
export const PressableScale = forwardRef<ComponentRef<typeof Pressable>, PressableScaleProps>(function PressableScale(
  { style, scaleTo = 0.97, dimTo = 1, haptic = 'tap', onPressIn, onPressOut, disabled, ...rest },
  ref,
) {
  const reducedMotion = useReducedMotion();
  const pressed = useSharedValue(0);

  // The animated style is applied last, so its opacity would override one set
  // in `style` (a disabled button's dim, for instance). Start from that value.
  const baseOpacity = StyleSheet.flatten(style)?.opacity ?? 1;

  const animatedStyle = useAnimatedStyle(() => {
    const p = pressed.value;
    return {
      opacity: baseOpacity * (1 - (1 - dimTo) * p),
      transform: [{ scale: reducedMotion ? 1 : 1 - (1 - scaleTo) * p }],
    };
  }, [baseOpacity, dimTo, scaleTo, reducedMotion]);

  const handlePressIn = (e: GestureResponderEvent) => {
    pressed.value = withSpring(1, springs.snappy);
    if (haptic) haptics[haptic]();
    onPressIn?.(e);
  };
  const handlePressOut = (e: GestureResponderEvent) => {
    pressed.value = withSpring(0, springs.snappy);
    onPressOut?.(e);
  };

  return (
    <AnimatedPressable
      ref={ref}
      disabled={disabled}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      style={[style, animatedStyle]}
      {...rest}
    />
  );
});
