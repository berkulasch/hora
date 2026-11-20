import { useState } from 'react';
import { StyleSheet, Text, TextInput, TextInputProps, View } from 'react-native';
import Animated, { FadeInDown, useAnimatedStyle, withTiming } from 'react-native-reanimated';
import { colors, durations, easing, spacing, typography } from '@/theme';

type Props = TextInputProps & {
  label: string;
  errorText?: string;
  /** Muted helper line under the field; hidden while an error shows. */
  hint?: string;
};

/**
 * Editorial input: label above, hairline below. On focus a gold rule draws
 * across from the left; errors turn it red and slide a message in.
 */
export function TextField({ label, errorText, hint, style, onFocus, onBlur, ...rest }: Props) {
  const [focused, setFocused] = useState(false);

  const rule = useAnimatedStyle(() => ({
    transform: [{ scaleX: withTiming(focused || errorText ? 1 : 0, { duration: durations.base, easing: easing.luxe }) }],
    backgroundColor: errorText ? colors.danger : colors.gold,
  }));

  return (
    <View style={styles.wrapper}>
      <Text style={[styles.label, focused && styles.labelFocused]}>{label}</Text>
      <View>
        <TextInput
          placeholderTextColor={colors.textMuted}
          selectionColor={colors.gold}
          style={[styles.input, style]}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          {...rest}
        />
        <View style={styles.base} />
        <Animated.View style={[styles.rule, rule]} />
      </View>
      {errorText ? (
        <Animated.Text entering={FadeInDown.duration(200)} style={styles.error}>
          {errorText}
        </Animated.Text>
      ) : hint ? (
        <Text style={styles.hint}>{hint}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { gap: spacing.xs },
  label: { ...typography.micro, color: colors.textMuted },
  labelFocused: { color: colors.goldLight },
  input: {
    ...typography.body,
    fontSize: 17,
    color: colors.textPrimary,
    paddingVertical: spacing.md,
    paddingHorizontal: 0,
  },
  base: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border },
  rule: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 1.5, transformOrigin: 'left' },
  error: { ...typography.caption, color: colors.danger },
  hint: { ...typography.caption, color: colors.textMuted },
});
