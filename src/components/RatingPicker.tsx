import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, spacing, typography } from '@/theme';

const STARS = Array.from({ length: 10 }, (_, i) => i + 1);

type Props = {
  /** 0 means "no rating selected yet". */
  value: number;
  onChange: (value: number) => void;
  disabled?: boolean;
};

/** Ten tappable stars, whole numbers 1–10 only — no half points. */
export function RatingPicker({ value, onChange, disabled = false }: Props) {
  return (
    <View style={styles.wrap}>
      <View style={styles.starsRow}>
        {STARS.map((n) => (
          <Pressable
            key={n}
            onPress={() => onChange(n)}
            disabled={disabled}
            hitSlop={4}
            style={({ pressed }) => [pressed && !disabled && styles.pressed]}
          >
            <Ionicons
              name={n <= value ? 'star' : 'star-outline'}
              size={24}
              color={n <= value ? colors.gold : colors.border}
            />
          </Pressable>
        ))}
      </View>
      <Text style={styles.scoreText}>{value > 0 ? `${value} / 10` : 'Select a rating'}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.sm, alignItems: 'center' },
  starsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 6,
  },
  scoreText: { ...typography.bodyStrong, color: colors.textPrimary },
  pressed: { opacity: 0.7 },
});
