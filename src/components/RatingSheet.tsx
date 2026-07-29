import { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { RatingPicker } from '@/components/RatingPicker';
import { colors, radius, spacing, typography } from '@/theme';

export type RatingSubmitOutcome = { ok: boolean; error?: string };

type Props = {
  visible: boolean;
  initialRating: number;
  loading: boolean;
  onCancel: () => void;
  onSubmit: (rating: number) => Promise<RatingSubmitOutcome>;
};

export function RatingSheet({ visible, initialRating, loading, onCancel, onSubmit }: Props) {
  const [rating, setRating] = useState(initialRating);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (visible) {
      setRating(initialRating);
      setError(null);
    }
  }, [visible, initialRating]);

  async function handleSubmit() {
    if (rating < 1) {
      setError('Select a rating.');
      return;
    }
    setError(null);
    const outcome = await onSubmit(rating);
    if (!outcome.ok) {
      setError(outcome.error ?? 'Could not save your rating.');
    }
  }

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onCancel}>
      <View style={styles.overlay}>
        <Pressable style={{ flex: 1 }} onPress={loading ? undefined : onCancel} />
        <View style={styles.panel}>
          <View style={styles.handle} />
          <Text style={styles.title}>{initialRating > 0 ? 'Update Your Rating' : 'Rate Watch'}</Text>
          <Text style={styles.subtitle}>Tap a star to rate this watch from 1 to 10.</Text>

          <RatingPicker
            value={rating}
            onChange={(v) => {
              setRating(v);
              if (error) setError(null);
            }}
            disabled={loading}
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
              onPress={handleSubmit}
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
                <Text style={styles.confirmText}>Save Rating</Text>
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
  subtitle: { ...typography.body, color: colors.textMuted, marginBottom: spacing.lg },
  error: { ...typography.caption, color: colors.danger, marginTop: spacing.sm, textAlign: 'center' },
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
