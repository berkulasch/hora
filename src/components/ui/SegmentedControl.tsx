import { useState } from 'react';
import { LayoutChangeEvent, Pressable, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, withSpring } from 'react-native-reanimated';
import { haptics } from '@/lib/haptics';
import { colors, radius, springs, typography } from '@/theme';

type Option<T extends string> = { value: T; label: string };

type Props<T extends string> = {
  options: readonly Option<T>[];
  value: T;
  onChange: (value: T) => void;
  /** 'pill' = filled sliding thumb; 'underline' = gold bar under the label (profile tabs). */
  variant?: 'pill' | 'underline';
  style?: StyleProp<ViewStyle>;
};

/**
 * Segmented toggle with a spring-driven sliding indicator. Segments are equal
 * width, so the indicator position is just index × segment width.
 */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  variant = 'pill',
  style,
}: Props<T>) {
  const [width, setWidth] = useState(0);
  const index = Math.max(0, options.findIndex((o) => o.value === value));
  const segment = options.length ? width / options.length : 0;

  const indicator = useAnimatedStyle(() => ({
    width: variant === 'underline' ? segment * 0.4 : segment - 4,
    transform: [
      {
        translateX: withSpring(
          variant === 'underline' ? index * segment + segment * 0.3 : index * segment + 2,
          springs.snappy,
        ),
      },
    ],
  }));

  const onLayout = (e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width);

  return (
    <View
      onLayout={onLayout}
      style={[variant === 'pill' ? styles.pillTrack : styles.underlineTrack, style]}
      accessibilityRole="tablist"
    >
      {width > 0 && (
        <Animated.View
          pointerEvents="none"
          style={[variant === 'pill' ? styles.pillThumb : styles.underlineBar, indicator]}
        />
      )}
      {options.map((o) => {
        const selected = o.value === value;
        return (
          <Pressable
            key={o.value}
            style={styles.segment}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            onPress={() => {
              if (selected) return;
              haptics.select();
              onChange(o.value);
            }}
          >
            <Text
              numberOfLines={1}
              style={[
                variant === 'pill' ? styles.pillLabel : styles.underlineLabel,
                selected && (variant === 'pill' ? styles.pillLabelOn : styles.underlineLabelOn),
              ]}
            >
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  pillTrack: {
    flexDirection: 'row',
    height: 40,
    padding: 0,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    alignItems: 'center',
  },
  pillThumb: {
    position: 'absolute',
    top: 2,
    bottom: 2,
    left: 0,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceElevated,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.goldBorder,
  },
  segment: { flex: 1, height: '100%', alignItems: 'center', justifyContent: 'center' },
  pillLabel: { ...typography.captionStrong, color: colors.textMuted },
  pillLabelOn: { color: colors.goldLight },

  underlineTrack: {
    flexDirection: 'row',
    height: 44,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  underlineBar: {
    position: 'absolute',
    bottom: -StyleSheet.hairlineWidth,
    left: 0,
    height: 2,
    borderRadius: 1,
    backgroundColor: colors.gold,
  },
  underlineLabel: { ...typography.label, color: colors.textMuted },
  underlineLabelOn: { color: colors.textPrimary },
});
