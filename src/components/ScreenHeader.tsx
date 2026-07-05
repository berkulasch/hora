import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radius, spacing, typography } from '@/theme';

type Action = {
  icon: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
  badge?: number;
};

type Props = {
  title: string;
  subtitle?: string;
  actions?: Action[];
};

export function ScreenHeader({ title, subtitle, actions = [] }: Props) {
  return (
    <View style={styles.row}>
      <View style={styles.text}>
        <Text style={styles.title}>{title}</Text>
        {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
      </View>
      {actions.length > 0 ? (
        <View style={styles.actions}>
          {actions.map((action, idx) => (
            <Pressable
              key={`${action.icon}-${idx}`}
              onPress={action.onPress}
              style={({ pressed }) => [styles.iconButton, pressed && styles.pressed]}
              hitSlop={8}
            >
              <Ionicons name={action.icon} size={22} color={colors.textPrimary} />
              {action.badge && action.badge > 0 ? (
                <View style={styles.badge}>
                  <Text style={styles.badgeText}>
                    {action.badge > 9 ? '9+' : action.badge}
                  </Text>
                </View>
              ) : null}
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.md,
  },
  text: { gap: 2, flex: 1 },
  title: { ...typography.title, color: colors.textPrimary },
  subtitle: { ...typography.caption, color: colors.textMuted },
  actions: { flexDirection: 'row', gap: spacing.sm },
  iconButton: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  pressed: { opacity: 0.7 },
  badge: {
    position: 'absolute',
    top: -2,
    right: -2,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: colors.gold,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  badgeText: { fontSize: 9, fontWeight: '700', color: '#0D0D0D' },
});
