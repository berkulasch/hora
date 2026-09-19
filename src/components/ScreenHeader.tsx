import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Icon, IconName } from '@/components/Icon';
import { colors, radius, shadows, spacing, typography } from '@/theme';

type Action = {
  icon: IconName;
  onPress: () => void;
  badge?: number;
  /** 'primary' renders the button as a filled gold pill (used for the single
   * headline action per screen — e.g. add-watch on the shelf). Default renders
   * as a bordered ghost button. Only one primary action per header. */
  variant?: 'default' | 'primary';
};

type Props = {
  title: string;
  subtitle?: string;
  eyebrow?: string;
  actions?: Action[];
  onBack?: () => void;
};

/**
 * The single screen-chrome primitive. Every screen with a header uses this —
 * one padding scale, one title style, one button family. Keeps the app from
 * drifting into five different header layouts.
 */
export function ScreenHeader({ title, subtitle, eyebrow, actions = [], onBack }: Props) {
  return (
    <View style={styles.row}>
      {onBack ? (
        <Pressable
          onPress={onBack}
          style={({ pressed }) => [styles.iconButton, styles.backButton, pressed && styles.pressed]}
          hitSlop={8}
        >
          <Icon name="chevron-back" size={22} color={colors.textPrimary} />
        </Pressable>
      ) : null}
      <View style={styles.text}>
        {eyebrow ? <Text style={styles.eyebrow}>{eyebrow}</Text> : null}
        <Text style={styles.title}>{title}</Text>
        {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
      </View>
      {actions.length > 0 ? (
        <View style={styles.actions}>
          {actions.map((action, idx) => {
            const isPrimary = action.variant === 'primary';
            return (
              <Pressable
                key={`${action.icon}-${idx}`}
                onPress={action.onPress}
                style={({ pressed }) => [
                  styles.iconButton,
                  isPrimary && styles.iconButtonPrimary,
                  pressed && styles.pressed,
                ]}
                hitSlop={8}
              >
                <Icon
                  name={action.icon}
                  size={isPrimary ? 22 : 20}
                  color={isPrimary ? colors.textInverse : colors.goldMuted}
                />
                {action.badge && action.badge > 0 ? (
                  <View style={styles.badge}>
                    <Text style={styles.badgeText}>
                      {action.badge > 9 ? '9+' : action.badge}
                    </Text>
                  </View>
                ) : null}
              </Pressable>
            );
          })}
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
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.lg,
  },
  text: { gap: 2, flex: 1 },
  eyebrow: {
    fontFamily: 'Geist_600SemiBold',
    fontSize: 11,
    color: colors.goldMuted,
    letterSpacing: 0.8,
    textTransform: 'uppercase',
  },
  title: { ...typography.title, color: colors.textPrimary },
  subtitle: { ...typography.caption, color: colors.goldMuted },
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
  backButton: {
    width: 40,
    height: 40,
    borderColor: colors.border,
  },
  iconButtonPrimary: {
    backgroundColor: colors.gold,
    borderColor: colors.gold,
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
    fontFamily: 'Geist_700Bold',
    fontSize: 9,
    color: colors.textInverse,
  },
});
