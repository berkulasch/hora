import { StyleSheet, Text, View } from 'react-native';
import { PrimaryButton } from '@/components/PrimaryButton';
import { PressableScale } from '@/components/ui/PressableScale';
import { Sheet } from '@/components/ui/Sheet';
import { colors, radius, spacing, typography } from '@/theme';

export type ConfirmSheetProps = {
  visible: boolean;
  title: string;
  message?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
};

// `Alert.alert` is a no-op on web (react-native-web has no implementation),
// so any confirm/cancel flow that must work across platforms — including the
// web target this app ships — goes through a Sheet instead.
export function ConfirmSheet({
  visible,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  destructive = false,
  onConfirm,
  onCancel,
}: ConfirmSheetProps) {
  return (
    <Sheet visible={visible} onClose={onCancel} title={title}>
      {message ? <Text style={styles.message}>{message}</Text> : null}
      <View style={styles.actions}>
        <PrimaryButton label={cancelLabel} onPress={onCancel} variant="secondary" style={styles.btn} />
        {destructive ? (
          <PressableScale
            onPress={onConfirm}
            haptic="warning"
            accessibilityRole="button"
            style={[styles.btn, styles.destructiveBtn]}
          >
            <Text style={styles.destructiveText}>{confirmLabel}</Text>
          </PressableScale>
        ) : (
          <PrimaryButton label={confirmLabel} onPress={onConfirm} style={styles.btn} />
        )}
      </View>
    </Sheet>
  );
}

export type MessageSheetProps = {
  visible: boolean;
  title: string;
  message?: string;
  buttonLabel?: string;
  onClose: () => void;
};

export function MessageSheet({
  visible,
  title,
  message,
  buttonLabel = 'OK',
  onClose,
}: MessageSheetProps) {
  return (
    <Sheet visible={visible} onClose={onClose} title={title}>
      {message ? <Text style={styles.message}>{message}</Text> : null}
      <PrimaryButton label={buttonLabel} onPress={onClose} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  message: { ...typography.body, color: colors.textSecondary, marginTop: -spacing.sm, marginBottom: spacing.xl },
  actions: { flexDirection: 'row', gap: spacing.md },
  btn: { flex: 1 },
  destructiveBtn: {
    height: 54,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.dangerSubtle,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.danger,
  },
  destructiveText: { ...typography.bodyStrong, color: colors.danger },
});
