import { useState } from 'react';
import { Pressable, StyleProp, StyleSheet, TextInput, TextInputProps, ViewStyle } from 'react-native';
import Animated, { FadeIn, FadeOut, useAnimatedStyle, withTiming } from 'react-native-reanimated';
import { Icon } from '@/components/Icon';
import { colors, durations, radius, spacing, typography } from '@/theme';

type Props = Omit<TextInputProps, 'style' | 'onChangeText' | 'value'> & {
  value: string;
  onChangeText: (text: string) => void;
  style?: StyleProp<ViewStyle>;
};

/** Pill search input: border warms to gold on focus, clear button fades in. */
export function SearchField({ value, onChangeText, style, onFocus, onBlur, ...rest }: Props) {
  const [focused, setFocused] = useState(false);

  const frame = useAnimatedStyle(() => ({
    borderColor: withTiming(focused ? colors.gold : colors.border, { duration: durations.fast }),
    backgroundColor: withTiming(focused ? colors.surfaceElevated : colors.surface, { duration: durations.fast }),
  }));

  return (
    <Animated.View style={[styles.wrap, frame, style]}>
      <Icon name="search-outline" size={16} color={focused ? colors.gold : colors.textMuted} />
      <TextInput
        {...rest}
        value={value}
        onChangeText={onChangeText}
        onFocus={(e) => {
          setFocused(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          onBlur?.(e);
        }}
        placeholderTextColor={colors.textMuted}
        selectionColor={colors.gold}
        style={styles.input}
      />
      {value.length > 0 ? (
        <Animated.View entering={FadeIn.duration(150)} exiting={FadeOut.duration(150)}>
          <Pressable onPress={() => onChangeText('')} hitSlop={10} accessibilityRole="button" accessibilityLabel="Clear search">
            <Icon name="close" size={14} color={colors.textMuted} />
          </Pressable>
        </Animated.View>
      ) : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    height: 46,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
  },
  input: { flex: 1, ...typography.body, color: colors.textPrimary, height: 44, paddingVertical: 0 },
});
