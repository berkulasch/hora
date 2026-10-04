import { ReactNode } from 'react';
import { StyleProp, ViewStyle } from 'react-native';
import Animated, { FadeIn, FadeInDown, useReducedMotion } from 'react-native-reanimated';
import { springs, staggerDelay } from '@/theme';

type Props = {
  children: ReactNode;
  /** Position in a list — drives the stagger delay (capped). */
  index?: number;
  /** Extra delay on top of the stagger, in ms. */
  delay?: number;
  /** 'rise' slides up while fading; 'fade' only fades. */
  variant?: 'rise' | 'fade';
  style?: StyleProp<ViewStyle>;
};

/**
 * Entrance wrapper: content rises and fades in, staggered by list index.
 * Under reduced motion it renders instantly.
 */
export function FadeInView({ children, index = 0, delay = 0, variant = 'rise', style }: Props) {
  const reducedMotion = useReducedMotion();
  if (reducedMotion) return <Animated.View style={style}>{children}</Animated.View>;

  const d = staggerDelay(index) + delay;
  const entering =
    variant === 'fade'
      ? FadeIn.duration(420).delay(d)
      : FadeInDown.springify()
          .damping(springs.gentle.damping)
          .stiffness(springs.gentle.stiffness)
          .delay(d);

  return (
    <Animated.View entering={entering} style={style}>
      {children}
    </Animated.View>
  );
}
