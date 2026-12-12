import { Children, Fragment, ReactNode } from 'react';
import { StyleSheet, Switch, Text, View } from 'react-native';
import { Aperture } from '@/components/Aperture';
import { Icon, IconName } from '@/components/Icon';
import { Card } from '@/components/ui/Card';
import { FadeInView } from '@/components/ui/FadeInView';
import { PressableScale } from '@/components/ui/PressableScale';
import { colors, radius, spacing, typography } from '@/theme';

/** A titled block of settings. */
export function SettingsSection({
  title,
  index,
  footer,
  children,
}: {
  title: string;
  index: number;
  /** Small muted note under the block. */
  footer?: string;
  children: ReactNode;
}) {
  return (
    <FadeInView index={index} style={styles.section}>
      <Text style={styles.title}>{title}</Text>
      <View style={styles.sectionBody}>{children}</View>
      {footer ? <Text style={styles.footer}>{footer}</Text> : null}
    </FadeInView>
  );
}

/** Grouped container: rows separated by hairlines, inset past the icon. */
export function RowGroup({ children }: { children: ReactNode }) {
  const rows = Children.toArray(children);
  return (
    <Card flush>
      {rows.map((row, i) => (
        <Fragment key={i}>
          {i > 0 ? <View style={styles.divider} /> : null}
          {row}
        </Fragment>
      ))}
    </Card>
  );
}

function RowIcon({ icon, destructive }: { icon: IconName; destructive?: boolean }) {
  return (
    <View style={[styles.rowIcon, destructive && styles.rowIconDanger]}>
      <Icon name={icon} size={22} color={destructive ? colors.danger : colors.goldLight} />
    </View>
  );
}

/** A row that navigates or acts. */
export function SettingsRow({
  icon,
  label,
  onPress,
  disabled,
  destructive,
  loading,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  disabled?: boolean;
  destructive?: boolean;
  loading?: boolean;
}) {
  const tint = destructive ? colors.danger : colors.goldLight;
  return (
    <PressableScale
      onPress={onPress}
      disabled={disabled || loading}
      scaleTo={0.98}
      haptic={destructive ? 'warning' : 'tap'}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!(disabled || loading), busy: !!loading }}
      style={[styles.row, disabled && styles.rowDisabled]}
    >
      <RowIcon icon={icon} destructive={destructive} />
      <Text style={[styles.rowLabel, destructive && styles.rowLabelDanger]} numberOfLines={1}>
        {label}
      </Text>
      {loading ? (
        <Aperture size={16} motion="loading" tint={tint} />
      ) : destructive ? null : (
        <Icon name="chevron-forward" size={14} color={colors.textMuted} />
      )}
    </PressableScale>
  );
}

/** An on/off setting with a one-line explanation of what "on" means. */
export function ToggleRow({
  icon,
  label,
  description,
  value,
  onChange,
  disabled,
}: {
  icon: IconName;
  label: string;
  description: string;
  value: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <View style={[styles.row, disabled && styles.rowDisabled]}>
      <RowIcon icon={icon} />
      <View style={styles.toggleText}>
        <Text style={styles.rowLabel}>{label}</Text>
        <Text style={styles.rowDescription}>{description}</Text>
      </View>
      {/* Boxed so the switch sits on the row's centre line with the icon;
          on its own the native switch drifts up to the title's baseline. */}
      <View style={styles.switchBox}>
        <Switch
          value={value}
          onValueChange={onChange}
          disabled={disabled}
          trackColor={{ false: colors.surfaceElevated, true: colors.gold }}
          thumbColor={colors.textPrimary}
          ios_backgroundColor={colors.surfaceElevated}
          accessibilityLabel={label}
        />
      </View>
    </View>
  );
}

const ROW_ICON = 40;

const styles = StyleSheet.create({
  section: { gap: spacing.md },
  title: { ...typography.label, color: colors.textMuted, paddingHorizontal: spacing.xs },
  sectionBody: { gap: spacing.md },
  footer: { ...typography.caption, color: colors.textMuted, paddingHorizontal: spacing.xs },

  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.border,
    marginLeft: spacing.lg + ROW_ICON + spacing.md,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    minHeight: 56,
  },
  rowDisabled: { opacity: 0.45 },
  switchBox: { alignSelf: 'stretch', justifyContent: 'center' },
  rowIcon: {
    width: ROW_ICON,
    height: ROW_ICON,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.goldBorder,
    backgroundColor: colors.goldWash,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowIconDanger: { borderColor: colors.danger, backgroundColor: colors.dangerSubtle },
  rowLabel: { ...typography.bodyStrong, flex: 1, color: colors.textPrimary },
  rowLabelDanger: { color: colors.danger },
  toggleText: { flex: 1, gap: 2 },
  rowDescription: { ...typography.caption, color: colors.textMuted },
});
