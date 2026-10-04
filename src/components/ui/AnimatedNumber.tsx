import { useEffect, useRef, useState } from 'react';
import { StyleProp, Text, TextStyle } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

type Props = {
  value: number;
  /** Turns the in-flight number into display text (currency, separators…). */
  format?: (n: number) => string;
  duration?: number;
  style?: StyleProp<TextStyle>;
  numberOfLines?: number;
};

const easeOutExpo = (t: number) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t));

/**
 * Counts from the previous value to the new one with an expo-out curve —
 * prices and stats "roll" into place instead of snapping. Runs on the JS
 * thread via rAF (text content can't be animated natively), throttled to
 * whole-number changes so it re-renders only when the visible digits change.
 */
export function AnimatedNumber({
  value,
  format = (n) => Math.round(n).toLocaleString(),
  duration = 900,
  style,
  numberOfLines,
}: Props) {
  const reducedMotion = useReducedMotion();
  const [display, setDisplay] = useState(value);
  const from = useRef(value);
  const frame = useRef<number | null>(null);

  useEffect(() => {
    if (reducedMotion || !Number.isFinite(value)) {
      from.current = value;
      return;
    }
    const start = from.current;
    const delta = value - start;
    if (delta === 0) return;
    const t0 = Date.now();
    let last = Math.round(start);

    const tick = () => {
      const t = Math.min(1, (Date.now() - t0) / duration);
      const next = start + delta * easeOutExpo(t);
      if (Math.round(next) !== last || t >= 1) {
        last = Math.round(next);
        setDisplay(t >= 1 ? value : next);
      }
      if (t < 1) frame.current = requestAnimationFrame(tick);
      else from.current = value;
    };
    frame.current = requestAnimationFrame(tick);
    return () => {
      if (frame.current != null) cancelAnimationFrame(frame.current);
      from.current = value;
    };
  }, [value, duration, reducedMotion]);

  return (
    <Text style={[{ fontVariant: ['tabular-nums'] }, style]} numberOfLines={numberOfLines}>
      {format(reducedMotion || !Number.isFinite(value) ? value : display)}
    </Text>
  );
}
