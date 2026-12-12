import { ReactNode } from 'react';
import { StyleProp, StyleSheet, Text, ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, withTiming } from 'react-native-reanimated';
import { PressableScale } from '@/components/ui/PressableScale';
import { colors, durations, radius, spacing, typography } from '@/theme';

type Props = {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  icon?: ReactNode;
  /** Optional dot color (e.g. a collection's color). */
  dot?: string;
  /** Defaults to the label; set when the chip's action needs more context. */
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
};

/** Filter / tag pill. Selected state cross-fades to a gold wash. */
export function Chip({ label, selected = false, onPress, icon, dot, accessibilityLabel, style }: Props) {
  const animated = useAnimatedStyle(() => ({
    backgroundColor: withTiming(selected ? colors.goldSubtle : colors.surface, {
      duration: durations.fast,
    }),
    borderColor: withTiming(selected ? colors.goldBorder : colors.border, {
      duration: durations.fast,
    }),
  }));

  return (
    <PressableScale
      onPress={onPress}
      disabled={!onPress}
      haptic="select"
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={accessibilityLabel}
      style={style}
    >
      <Animated.View style={[styles.chip, animated]}>
        {dot ? <Animated.View style={[styles.dot, { backgroundColor: dot }]} /> : null}
        {icon}
        <Text style={[styles.label, selected && styles.labelSelected]} numberOfLines={1}>
          {label}
        </Text>
      </Animated.View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs + 2,
    height: 34,
    paddingHorizontal: spacing.md + 2,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
  },
  dot: { width: 7, height: 7, borderRadius: 4 },
  label: { ...typography.captionStrong, color: colors.textSecondary },
  labelSelected: { color: colors.goldLight },
});
