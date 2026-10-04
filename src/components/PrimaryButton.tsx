import { LinearGradient } from 'expo-linear-gradient';
import { ReactNode, useEffect } from 'react';
import { StyleSheet, Text, View, ViewStyle } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { Aperture } from '@/components/Aperture';
import { PressableScale } from '@/components/ui/PressableScale';
import { colors, easing, gradients, radius, shadows, spacing, typography } from '@/theme';

type Variant = 'primary' | 'secondary' | 'ghost';

type Props = {
  label: string;
  onPress: () => void | Promise<void>;
  variant?: Variant;
  loading?: boolean;
  disabled?: boolean;
  /** Optional leading element (usually an <Icon />). */
  icon?: ReactNode;
  size?: 'md' | 'sm';
  style?: ViewStyle;
};

const SHEEN_WIDTH = 80;

/** A slow highlight that sweeps across the gold button every few seconds. */
function Sheen() {
  const reducedMotion = useReducedMotion();
  const x = useSharedValue(-SHEEN_WIDTH);

  useEffect(() => {
    if (reducedMotion) return;
    x.value = withRepeat(
      withSequence(
        withDelay(2600, withTiming(420, { duration: 1100, easing: easing.inOut })),
        withTiming(-SHEEN_WIDTH, { duration: 0 }),
      ),
      -1,
    );
  }, [reducedMotion, x]);

  const style = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }, { skewX: '-20deg' }] }));

  if (reducedMotion) return null;
  return (
    <Animated.View pointerEvents="none" style={[styles.sheen, style]}>
      <LinearGradient
        colors={['rgba(255,255,255,0)', 'rgba(255,248,230,0.45)', 'rgba(255,255,255,0)']}
        start={{ x: 0, y: 0.5 }}
        end={{ x: 1, y: 0.5 }}
        style={StyleSheet.absoluteFill}
      />
    </Animated.View>
  );
}

export function PrimaryButton({
  label,
  onPress,
  variant = 'primary',
  loading,
  disabled,
  icon,
  size = 'md',
  style,
}: Props) {
  const isDisabled = disabled || loading;
  const labelColor = variant === 'primary' ? colors.textInverse : colors.textPrimary;

  return (
    <PressableScale
      onPress={onPress}
      disabled={isDisabled}
      haptic={variant === 'primary' ? 'press' : 'tap'}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!isDisabled, busy: !!loading }}
      style={[
        styles.base,
        size === 'sm' && styles.sm,
        variant === 'primary' && shadows.gold,
        variant === 'secondary' && styles.secondary,
        isDisabled && styles.disabled,
        style,
      ]}
    >
      {variant === 'primary' ? (
        <View style={[StyleSheet.absoluteFill, styles.clip]}>
          <LinearGradient
            colors={gradients.goldSheen}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={StyleSheet.absoluteFill}
          />
          {!isDisabled && <Sheen />}
        </View>
      ) : null}
      {loading ? (
        <Aperture size={size === 'sm' ? 16 : 20} motion="loading" tint={labelColor} />
      ) : (
        <View style={styles.content}>
          {icon}
          <Text
            style={[
              styles.label,
              size === 'sm' && styles.labelSm,
              { color: variant === 'ghost' ? colors.textSecondary : labelColor },
            ]}
          >
            {label}
          </Text>
        </View>
      )}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  base: {
    height: 54,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xl,
  },
  sm: { height: 40, paddingHorizontal: spacing.lg },
  clip: { borderRadius: radius.pill, overflow: 'hidden' },
  secondary: {
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.goldBorder,
  },
  disabled: { opacity: 0.45 },
  content: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  label: { ...typography.bodyStrong, letterSpacing: 0.3 },
  labelSm: { fontSize: 14 },
  sheen: { position: 'absolute', top: 0, bottom: 0, left: 0, width: SHEEN_WIDTH },
});
