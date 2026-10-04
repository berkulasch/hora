import { Easing } from 'react-native-reanimated';

// Shared motion vocabulary. Every animated component pulls from here so the
// app moves with one rhythm: quick to respond, slow to settle.
export const springs = {
  // Presses, toggles, indicators — responsive, no overshoot to speak of
  snappy: { damping: 20, stiffness: 320, mass: 0.7 },
  // Sheets, cards entering, layout shifts — calm and weighty
  gentle: { damping: 24, stiffness: 180, mass: 1 },
  // Celebratory moments (identified watch, follow) — a touch of bounce
  bouncy: { damping: 13, stiffness: 220, mass: 0.9 },
} as const;

export const durations = {
  fast: 180,
  base: 280,
  slow: 450,
  ambient: 2400,
} as const;

export const easing = {
  // Expo-out: fast start, long luxurious tail
  luxe: Easing.bezier(0.22, 1, 0.36, 1),
  inOut: Easing.bezier(0.65, 0, 0.35, 1),
} as const;

// Delay between consecutive items in a staggered list entrance.
export const STAGGER_MS = 40;
// Cap so long lists don't wait seconds for their last visible row.
export const MAX_STAGGER_ITEMS = 10;

export function staggerDelay(index: number): number {
  return Math.min(index, MAX_STAGGER_ITEMS) * STAGGER_MS;
}
