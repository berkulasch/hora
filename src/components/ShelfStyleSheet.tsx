import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Icon, IconName } from '@/components/Icon';
import { PrimaryButton } from '@/components/PrimaryButton';
import { PressableScale } from '@/components/ui/PressableScale';
import { Sheet } from '@/components/ui/Sheet';
import { colors, radius, spacing, typography } from '@/theme';
import { ShelfViewMode } from '@/types';

export const SHELF_STYLES: { value: ShelfViewMode; label: string; icon: IconName }[] = [
  { value: 'showcase', label: 'Showcase', icon: 'hora-showcase' },
  { value: 'orbital', label: 'Dial', icon: 'hora-dial' },
  { value: 'grid', label: 'Box', icon: 'hora-box' },
];

export function shelfStyleOf(value: ShelfViewMode) {
  return SHELF_STYLES.find((s) => s.value === value) ?? SHELF_STYLES[0];
}

type Props = {
  visible: boolean;
  value: ShelfViewMode;
  onClose: () => void;
  /** Persist the choice; reject to keep the sheet open with the draft. */
  onSave: (next: ShelfViewMode) => Promise<void>;
};

/**
 * Choosing how the shelf is presented. Nothing changes until Save, so
 * browsing the options never reshuffles the shelf behind the sheet.
 */
export function ShelfStyleSheet({ visible, value, onClose, onSave }: Props) {
  return (
    <Sheet visible={visible} onClose={onClose} title="Shelf style">
      {/* Remounted on every open so the draft starts from the saved style. */}
      {visible ? <StylePicker value={value} onClose={onClose} onSave={onSave} /> : null}
    </Sheet>
  );
}

function StylePicker({ value, onClose, onSave }: Omit<Props, 'visible'>) {
  const [draft, setDraft] = useState<ShelfViewMode>(value);
  const [saving, setSaving] = useState(false);
  const changed = draft !== value;

  async function save() {
    if (!changed) return onClose();
    setSaving(true);
    try {
      await onSave(draft);
      onClose();
    } catch {
      // The caller reports the error; keep the draft so Save can be retried.
    } finally {
      setSaving(false);
    }
  }

  return (
    <View style={styles.wrap}>
      <View style={styles.options} accessibilityRole="radiogroup">
        {SHELF_STYLES.map((s) => {
          const on = s.value === draft;
          return (
            <PressableScale
              key={s.value}
              onPress={() => setDraft(s.value)}
              scaleTo={0.98}
              haptic="select"
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              accessibilityLabel={s.label}
              style={[styles.option, on && styles.optionOn]}
            >
              <View style={[styles.iconWell, on && styles.iconWellOn]}>
                <Icon name={s.icon} size={24} color={on ? colors.gold : colors.textSecondary} active={on} />
              </View>
              <Text style={[styles.label, on && styles.labelOn]}>{s.label}</Text>
              <View style={[styles.radio, on && styles.radioOn]}>{on ? <View style={styles.radioDot} /> : null}</View>
            </PressableScale>
          );
        })}
      </View>

      <PrimaryButton label="Save" onPress={save} loading={saving} disabled={!changed} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.md, paddingBottom: spacing.sm },
  options: { gap: spacing.sm },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  optionOn: { borderColor: colors.goldBorder, backgroundColor: colors.goldWash },
  iconWell: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceElevated,
  },
  iconWellOn: { backgroundColor: 'rgba(0,0,0,0.35)' },
  label: { ...typography.bodyStrong, color: colors.textPrimary, flex: 1 },
  labelOn: { color: colors.gold },
  radio: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: colors.textMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioOn: { borderColor: colors.gold },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.gold },
});
