import { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { RatingPicker } from '@/components/RatingPicker';
import { colors, radius, spacing, typography } from '@/theme';

export type ReviewSubmitOutcome = { ok: boolean; error?: string };

type Props = {
  visible: boolean;
  initialRating: number;
  initialText: string;
  editing: boolean;
  loading: boolean;
  onCancel: () => void;
  onSubmit: (rating: number, text: string) => Promise<ReviewSubmitOutcome>;
};

export function ReviewSheet({
  visible,
  initialRating,
  initialText,
  editing,
  loading,
  onCancel,
  onSubmit,
}: Props) {
  const [rating, setRating] = useState(initialRating);
  const [text, setText] = useState(initialText);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (visible) {
      setRating(initialRating);
      setText(initialText);
      setError(null);
    }
  }, [visible, initialRating, initialText]);

  async function handleSubmit() {
    if (rating < 1) {
      setError('Select a rating.');
      return;
    }
    if (!text.trim()) {
      setError('Write a few words about this watch.');
      return;
    }
    setError(null);
    const outcome = await onSubmit(rating, text.trim());
    if (!outcome.ok) {
      setError(outcome.error ?? 'Could not publish this review.');
    }
  }

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onCancel}>
      <View style={styles.overlay}>
        <Pressable style={{ flex: 1 }} onPress={loading ? undefined : onCancel} />
        <View style={styles.panel}>
          <View style={styles.handle} />
          <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            <Text style={styles.title}>{editing ? 'Edit Review' : 'Write a Review'}</Text>

            <View style={styles.pickerWrap}>
              <RatingPicker
                value={rating}
                onChange={(v) => {
                  setRating(v);
                  if (error) setError(null);
                }}
                disabled={loading}
              />
            </View>

            <TextInput
              value={text}
              onChangeText={(t) => {
                setText(t);
                if (error) setError(null);
              }}
              placeholder="What do you think of this watch?"
              placeholderTextColor={colors.textMuted}
              style={styles.input}
              multiline
              numberOfLines={5}
              textAlignVertical="top"
              editable={!loading}
              maxLength={5000}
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
                  <Text style={styles.confirmText}>Publish Review</Text>
                )}
              </Pressable>
            </View>
          </ScrollView>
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
    maxHeight: '85%',
  },
  handle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.border,
    alignSelf: 'center',
    marginBottom: spacing.lg,
  },
  title: { ...typography.heading, color: colors.textPrimary, marginBottom: spacing.md, textAlign: 'center' },
  pickerWrap: { marginBottom: spacing.lg },
  input: {
    ...typography.body,
    color: colors.textPrimary,
    backgroundColor: colors.bgElevated,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    minHeight: 120,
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
