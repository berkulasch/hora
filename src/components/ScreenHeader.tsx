import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radius, shadows, spacing, typography } from '@/theme';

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
        <View style={styles.titleRow}>
          <View style={styles.titleAccent} />
          <Text style={styles.title}>{title}</Text>
        </View>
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
              <Ionicons name={action.icon} size={20} color={colors.goldMuted} />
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
    paddingTop: spacing.md,
    paddingBottom: spacing.lg,
  },
  text: { gap: 4, flex: 1 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  titleAccent: {
    width: 3,
    height: 22,
    borderRadius: 2,
    backgroundColor: colors.gold,
  },
  title: { ...typography.title, color: colors.textPrimary, flex: 1 },
  subtitle: { ...typography.caption, color: colors.goldMuted, paddingLeft: spacing.sm + 3 },
  actions: { flexDirection: 'row', gap: spacing.sm },
  iconButton: {
    width: 42,
    height: 42,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.goldBorder,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    ...shadows.sm,
  },
  pressed: { opacity: 0.75, backgroundColor: colors.surfaceElevated },
  badge: {
    position: 'absolute',
    top: -3,
    right: -3,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: colors.gold,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
    borderWidth: 2,
    borderColor: colors.surface,
  },
  badgeText: {
    fontFamily: 'Montserrat_700Bold',
    fontSize: 9,
    color: colors.textInverse,
  },
});
