import { ComponentRef, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { colors, fonts, radius, spacing } from '@/theme';

const LENGTH = 8;

/**
 * Entering an invite code into the same eight cells it is shown in. One
 * hidden field takes the typing; the cell waiting for the next character
 * carries the gold rule, like a focused field.
 */
export function CodeInput({
  value,
  onChange,
  autoFocus,
}: {
  value: string;
  onChange: (next: string) => void;
  autoFocus?: boolean;
}) {
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const [focused, setFocused] = useState(false);
  const active = Math.min(value.length, LENGTH - 1);

  return (
    <Pressable onPress={() => input.current?.focus()} accessibilityRole="none">
      <View style={styles.cells} pointerEvents="none">
        {Array.from({ length: LENGTH }, (_, i) => (
          <View
            key={i}
            style={[
              styles.cell,
              i === 4 && styles.groupGap,
              value[i] ? styles.cellFilled : null,
              focused && i === active ? styles.cellActive : null,
            ]}
          >
            <Text style={styles.char}>{value[i] ?? ''}</Text>
          </View>
        ))}
      </View>
      <TextInput
        ref={input}
        value={value}
        onChangeText={(raw) => {
          const next = raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, LENGTH);
          // Keep the field's own text equal to what the cells show. Otherwise
          // dropped characters ("-", a ninth letter) stay in the native field
          // and backspace has to chew through them invisibly.
          if (next !== raw) input.current?.setNativeProps({ text: next });
          onChange(next);
        }}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        autoFocus={autoFocus}
        autoCapitalize="characters"
        autoCorrect={false}
        autoComplete="off"
        caretHidden
        selectionColor="transparent"
        accessibilityLabel="Invite code"
        style={styles.hidden}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  cells: { flexDirection: 'row', gap: 6 },
  groupGap: { marginLeft: spacing.sm },
  cell: {
    flex: 1,
    height: 52,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cellFilled: { borderColor: colors.hairlineGold },
  cellActive: { borderColor: colors.gold },
  char: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 21,
    color: colors.textPrimary,
    fontVariant: ['lining-nums', 'tabular-nums'],
  },
  // Covers the cells so a tap anywhere focuses it, but draws nothing.
  hidden: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, opacity: 0.011, color: 'transparent' },
});
