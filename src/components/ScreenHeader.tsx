import { BlurView } from 'expo-blur';
import { Platform, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import Animated, { ZoomIn } from 'react-native-reanimated';
import { Icon, IconName } from '@/components/Icon';
import { PressableScale } from '@/components/ui/PressableScale';
import { colors, fonts, radius, shadows, spacing, springs, typography } from '@/theme';

type Action = {
  icon: IconName;
  onPress: () => void;
  badge?: number;
  /** 'primary' renders the button as a filled gold disc (used for the single
   * headline action per screen — e.g. add-watch on the shelf). Default renders
   * as a glass ghost button. Only one primary action per header. */
  variant?: 'default' | 'primary';
  accessibilityLabel?: string;
};

type Props = {
  title: string;
  subtitle?: string;
  eyebrow?: string;
  actions?: Action[];
  onBack?: () => void;
};

type IconButtonProps = {
  icon: IconName;
  onPress: () => void;
  variant?: 'default' | 'primary' | 'glass';
  badge?: number;
  size?: number;
  accessibilityLabel?: string;
  /** Override the glyph color (e.g. gold for an active wishlist heart). */
  tint?: string;
  style?: StyleProp<ViewStyle>;
};

/**
 * Round header button. 'glass' blurs whatever is behind it — for buttons that
 * float over imagery (watch hero, profile cover).
 */
export function HeaderIconButton({
  icon,
  onPress,
  variant = 'default',
  badge,
  size = 42,
  accessibilityLabel,
  tint,
  style,
}: IconButtonProps) {
  const isPrimary = variant === 'primary';
  return (
    <PressableScale
      onPress={onPress}
      hitSlop={8}
      scaleTo={0.9}
      haptic={isPrimary ? 'press' : 'tap'}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? icon}
      style={[
        styles.iconButton,
        { width: size, height: size },
        isPrimary && styles.iconButtonPrimary,
        isPrimary && shadows.gold,
        variant === 'glass' && styles.iconButtonGlass,
        style,
      ]}
    >
      {variant === 'glass' && Platform.OS === 'ios' ? (
        <BlurView intensity={30} tint="dark" style={[StyleSheet.absoluteFill, styles.round]} />
      ) : null}
      <Icon
        name={icon}
        size={isPrimary ? 22 : 20}
        color={tint ?? (isPrimary ? colors.textInverse : variant === 'glass' ? colors.textPrimary : colors.goldLight)}
      />
      {badge && badge > 0 ? (
        <Animated.View entering={ZoomIn.springify().damping(springs.bouncy.damping)} style={styles.badge}>
          <Text style={styles.badgeText}>{badge > 9 ? '9+' : badge}</Text>
        </Animated.View>
      ) : null}
    </PressableScale>
  );
}

/**
 * The single screen-chrome primitive: gold eyebrow, serif title, round action
 * buttons. Keeps every screen on one padding scale and one button family.
 */
export function ScreenHeader({ title, subtitle, eyebrow, actions = [], onBack }: Props) {
  return (
    <View style={styles.row}>
      {onBack ? (
        <HeaderIconButton icon="chevron-back" onPress={onBack} size={40} accessibilityLabel="Back" />
      ) : null}
      <View style={styles.text}>
        {eyebrow ? <Text style={styles.eyebrow}>{eyebrow}</Text> : null}
        <Text style={styles.title} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
          {title}
        </Text>
        {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
      </View>
      {actions.length > 0 ? (
        <View style={styles.actions}>
          {actions.map((action, idx) => (
            <HeaderIconButton
              key={`${action.icon}-${idx}`}
              icon={action.icon}
              onPress={action.onPress}
              badge={action.badge}
              variant={action.variant === 'primary' ? 'primary' : 'default'}
              accessibilityLabel={action.accessibilityLabel}
            />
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
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.lg,
  },
  text: { gap: 2, flex: 1 },
  eyebrow: { ...typography.eyebrow, marginBottom: 2 },
  title: { ...typography.display, color: colors.textPrimary },
  subtitle: { ...typography.caption, color: colors.textMuted },
  actions: { flexDirection: 'row', gap: spacing.sm },
  round: { borderRadius: radius.pill },
  iconButton: {
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.goldBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconButtonPrimary: { backgroundColor: colors.gold, borderColor: colors.goldLight },
  iconButtonGlass: {
    backgroundColor: Platform.OS === 'ios' ? 'rgba(10,10,11,0.25)' : 'rgba(10,10,11,0.6)',
    borderColor: 'rgba(242,238,230,0.16)',
    overflow: 'hidden',
  },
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
    borderColor: colors.bg,
  },
  badgeText: { fontFamily: fonts.bodyBold, fontSize: 9, color: colors.textInverse },
});
