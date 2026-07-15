import { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { colors, radius, spacing, typography } from '@/theme';

export type ReferenceSubmitOutcome = { ok: boolean; error?: string };

type Props = {
  visible: boolean;
  loading: boolean;
  onCancel: () => void;
  onSubmit: (referenceNumber: string) => Promise<ReferenceSubmitOutcome>;
};

export function ReferenceRefinementSheet({ visible, loading, onCancel, onSubmit }: Props) {
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (visible) {
      setValue('');
      setError(null);
    }
  }, [visible]);

  async function handleFind() {
    const trimmed = value.trim();
    if (!trimmed) {
      setError('Enter a reference number.');
      return;
    }
    setError(null);
    const outcome = await onSubmit(trimmed);
    if (!outcome.ok) {
      setError(outcome.error ?? 'Could not verify this reference.');
    }
  }

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onCancel}>
      <View style={styles.overlay}>
        <Pressable style={{ flex: 1 }} onPress={loading ? undefined : onCancel} />
        <View style={styles.panel}>
          <View style={styles.handle} />
          <Text style={styles.title}>Enter reference number</Text>
          <Text style={styles.subtitle}>
            If this isn't the exact watch, type the reference from the case back or bracelet
            clasp and we'll re-check it against your photo.
          </Text>
          <TextInput
            value={value}
            onChangeText={(t) => {
              setValue(t);
              if (error) setError(null);
            }}
            placeholder="e.g. 126610LN"
            placeholderTextColor={colors.textMuted}
            style={styles.input}
            autoCapitalize="characters"
            autoCorrect={false}
            editable={!loading}
          />
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <View style={styles.actions}>
            <Pressable
              onPress={onCancel}
              disabled={loading}
              style={({ pressed }) => [
                styles.btn,
                styles.cancelBtn,
                pressed && !loading && styles.pressed,
                loading && styles.disabled,
              ]}
            >
              <Text style={styles.cancelText}>Cancel</Text>
            </Pressable>
            <Pressable
              onPress={handleFind}
              disabled={loading}
              style={({ pressed }) => [
                styles.btn,
                styles.confirmBtn,
                pressed && !loading && styles.pressed,
                loading && styles.disabled,
              ]}
            >
              {loading ? (
                <ActivityIndicator color={colors.textInverse} />
              ) : (
                <Text style={styles.confirmText}>Find exact watch</Text>
              )}
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'flex-end' },
  panel: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    paddingTop: spacing.sm,
    paddingBottom: spacing.xxxl,
    paddingHorizontal: spacing.lg,
  },
  handle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.border,
    alignSelf: 'center',
    marginBottom: spacing.lg,
  },
  title: { ...typography.heading, color: colors.textPrimary, marginBottom: spacing.sm },
  subtitle: { ...typography.body, color: colors.textMuted, marginBottom: spacing.lg, lineHeight: 20 },
  input: {
    ...typography.body,
    color: colors.textPrimary,
    backgroundColor: colors.bgElevated,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
  },
  error: { ...typography.caption, color: colors.danger, marginTop: spacing.sm },
  actions: { flexDirection: 'row', gap: spacing.md, marginTop: spacing.lg },
  btn: {
    flex: 1,
    borderRadius: radius.pill,
    paddingVertical: spacing.md,
    alignItems: 'center',
  },
  cancelBtn: { backgroundColor: colors.surfaceElevated, borderWidth: 1, borderColor: colors.border },
  cancelText: { ...typography.bodyStrong, color: colors.textPrimary },
  confirmBtn: { backgroundColor: colors.gold },
  confirmText: { ...typography.bodyStrong, color: colors.textInverse },
  disabled: { opacity: 0.6 },
  pressed: { opacity: 0.8 },
});
