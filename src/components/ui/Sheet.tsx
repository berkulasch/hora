import { BlurView } from 'expo-blur';
import { ReactNode, useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleProp,
  StyleSheet,
  Text,
  View,
  ViewStyle,
  useWindowDimensions,
} from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, {
  Extrapolation,
  interpolate,
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ToastViewport } from '@/components/ui/Toast';
import { colors, durations, easing, radius, spacing, springs, typography } from '@/theme';

export type SheetProps = {
  visible: boolean;
  onClose: () => void;
  children: ReactNode;
  /** Serif title at the top of the sheet. */
  title?: string;
  /** Small gold line above the title. */
  eyebrow?: string;
  /** Let the content decide its height (default) or fill most of the screen. */
  size?: 'auto' | 'tall';
  /** Disable swipe/backdrop dismissal (e.g. while saving). */
  dismissible?: boolean;
  contentStyle?: StyleProp<ViewStyle>;
};

const DISMISS_DISTANCE = 120;
const DISMISS_VELOCITY = 900;

/**
 * Bottom sheet: blurred, dimmed backdrop + a panel that springs up and can be
 * dragged down to dismiss. Built on RN <Modal> so it layers above everything
 * and works on web too; the in/out animation is ours (animationType="none").
 */
export function Sheet({
  visible,
  onClose,
  children,
  title,
  eyebrow,
  size = 'auto',
  dismissible = true,
  contentStyle,
}: SheetProps) {
  const { height: screenH } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const reducedMotion = useReducedMotion();
  const [mounted, setMounted] = useState(visible);
  // Mount synchronously when opened (derived during render, not in an effect);
  // unmount only after the close animation finishes.
  if (visible && !mounted) setMounted(true);

  // 0 = fully open; screenH = fully hidden below the screen.
  const translateY = useSharedValue(screenH);
  // Mirrors `visible` on the UI thread so gestures can't reopen a closing sheet.
  const open = useSharedValue(visible);

  useEffect(() => {
    open.set(visible);
    if (visible) {
      translateY.set(screenH);
      translateY.set(
        reducedMotion ? withTiming(0, { duration: durations.fast }) : withSpring(0, springs.gentle),
      );
      return;
    }
    translateY.set(withTiming(screenH, { duration: durations.base, easing: easing.inOut }));
    // Unmount on a timer rather than the animation's completion callback: an
    // interrupted close animation would otherwise leave an invisible modal
    // mounted, swallowing every touch.
    const t = setTimeout(() => setMounted(false), durations.base + 60);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const requestClose = () => {
    if (dismissible) onClose();
  };

  const pan = Gesture.Pan()
    .enabled(dismissible && visible)
    .activeOffsetY(8)
    .failOffsetX([-20, 20])
    .onUpdate((e) => {
      if (!open.get()) return;
      // Rubber-band when pulled up, follow the finger when pulled down.
      translateY.set(e.translationY < 0 ? e.translationY * 0.15 : e.translationY);
    })
    .onEnd((e) => {
      if (!open.get()) return;
      if (e.translationY > DISMISS_DISTANCE || e.velocityY > DISMISS_VELOCITY) {
        runOnJS(onClose)();
      } else {
        translateY.set(withSpring(0, springs.gentle));
      }
    });

  const panelStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: translateY.get() }],
  }));

  const backdropStyle = useAnimatedStyle(() => ({
    opacity: interpolate(translateY.get(), [0, screenH * 0.6], [1, 0], Extrapolation.CLAMP),
  }));

  if (!mounted) return null;

  return (
    <Modal visible transparent animationType="none" statusBarTranslucent onRequestClose={requestClose}>
      {/* Modals render outside the app root, so gestures need their own root. */}
      <GestureHandlerRootView style={styles.fill}>
        <Animated.View style={[StyleSheet.absoluteFill, backdropStyle]}>
          {Platform.OS === 'ios' ? (
            <BlurView intensity={24} tint="dark" style={StyleSheet.absoluteFill} />
          ) : null}
          <View style={[StyleSheet.absoluteFill, styles.dim]} />
          <Pressable style={styles.fill} onPress={requestClose} accessibilityLabel="Close" />
        </Animated.View>

        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.anchor}
          pointerEvents="box-none"
        >
          <GestureDetector gesture={pan}>
            <Animated.View
              style={[
                styles.panel,
                size === 'tall' && { height: screenH * 0.88 },
                { paddingBottom: Math.max(insets.bottom, spacing.lg) + spacing.md },
                panelStyle,
              ]}
            >
              <View style={styles.handleZone}>
                <View style={styles.handle} />
              </View>
              {eyebrow ? <Text style={styles.eyebrow}>{eyebrow}</Text> : null}
              {title ? <Text style={styles.title}>{title}</Text> : null}
              <View style={[size === 'tall' && styles.fill, contentStyle]}>{children}</View>
            </Animated.View>
          </GestureDetector>
        </KeyboardAvoidingView>
        <ToastViewport />
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  dim: { backgroundColor: colors.overlay },
  anchor: { flex: 1, justifyContent: 'flex-end' },
  panel: {
    backgroundColor: colors.bgElevated,
    borderTopLeftRadius: radius.xxl,
    borderTopRightRadius: radius.xxl,
    borderWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: 0,
    borderColor: colors.hairlineGold,
    paddingHorizontal: spacing.xl,
  },
  handleZone: { alignItems: 'center', paddingTop: spacing.sm + 2, paddingBottom: spacing.lg },
  handle: { width: 40, height: 4, borderRadius: 2, backgroundColor: colors.border },
  eyebrow: { ...typography.eyebrow, marginBottom: spacing.xs },
  title: { ...typography.title, color: colors.textPrimary, marginBottom: spacing.lg },
});
