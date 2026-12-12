import { Easing, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';

const SIGNATURE = Easing.bezier(0.4, 0, 0.2, 1);

/**
 * The touch stand-in for hover: a 0→1 value that rises quickly while a finger
 * rests on a piece and eases back on release. Pieces read it to lift and
 * catch a gold rim of light. Stays at 0 under reduced motion.
 */
export function usePressLift() {
  const reducedMotion = useReducedMotion();
  const lift = useSharedValue(0);
  return {
    lift,
    onPressIn: () => {
      if (!reducedMotion) lift.set(withTiming(1, { duration: 120, easing: Easing.out(Easing.quad) }));
    },
    onPressOut: () => {
      lift.set(withTiming(0, { duration: 280, easing: SIGNATURE }));
    },
  };
}
