import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, Text, View } from 'react-native';
import { colors, radius, spacing, typography } from '@/theme';
import { formatUsd } from '@/utils/format';

type Props = {
  label: string;
  count: number;
  totalUsd: number;
  variant?: 'collection' | 'wishlist';
};

export function ValueHeader({ label, count, totalUsd, variant = 'collection' }: Props) {
  return (
    <View style={styles.container}>
      <View>
        <Text style={styles.label}>{label}</Text>
        <Text style={styles.count}>{count} watches</Text>
      </View>
      <View style={styles.right}>
        <Text style={styles.label}>Total value</Text>
        <Text style={styles.total}>{formatUsd(totalUsd)}</Text>
      </View>
      <Ionicons
        name={variant === 'wishlist' ? 'heart' : 'bar-chart'}
        size={18}
        color={colors.goldMuted}
        style={styles.icon}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    marginBottom: spacing.lg,
  },
  right: { alignItems: 'flex-end' },
  icon: { position: 'absolute', top: spacing.md, right: spacing.md },
  label: { ...typography.micro, color: colors.textMuted, textTransform: 'uppercase' },
  count: { ...typography.heading, color: colors.textPrimary, marginTop: spacing.xs },
  total: { ...typography.title, color: colors.gold, marginTop: spacing.xs },
});
