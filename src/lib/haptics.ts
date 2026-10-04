import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

// Thin wrapper so call sites stay one word and web (no Taptic engine) is a
// silent no-op instead of a rejected promise.
const enabled = Platform.OS === 'ios' || Platform.OS === 'android';

function run(fn: () => Promise<void>) {
  if (!enabled) return;
  fn().catch(() => {
    // Haptics are decoration; never let them surface an error.
  });
}

export const haptics = {
  /** Light tick for ordinary presses. */
  tap: () => run(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)),
  /** Firmer press for primary actions. */
  press: () => run(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)),
  /** Detent while scrubbing a value or switching tabs/segments. */
  select: () => run(() => Haptics.selectionAsync()),
  success: () => run(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)),
  warning: () => run(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)),
  error: () => run(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error)),
};

export type HapticKind = keyof typeof haptics;
