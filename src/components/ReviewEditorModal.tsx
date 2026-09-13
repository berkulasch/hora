import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { ConfirmSheet } from '@/components/ConfirmSheet';
import { addReview, deleteReview, updateReview } from '@/services/reviews';
import { colors, radius, spacing, typography } from '@/theme';
import { Review } from '@/types';

const TITLE_LIMIT = 200;
const BODY_LIMIT = 5000;

type Props = {
  visible: boolean;
  userId: string;
  watchId: string;
  /** The user's existing review, if any — switches the modal into edit mode. */
  existing: Review | null;
  /** Default score when writing a fresh review (e.g. the user's star rating). */
  initialRating?: number | null;
  onClose: () => void;
  /** Called after a successful save or delete so the caller can refetch. */
  onChanged: () => void;
};

export function ReviewEditorModal({
  visible,
  userId,
  watchId,
  existing,
  initialRating,
  onClose,
  onChanged,
}: Props) {
  const [rating, setRating] = useState<number | null>(null);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setRating(existing ? existing.rating : (initialRating ?? null));
    setTitle(existing?.title ?? '');
    setBody(existing?.review ?? '');
  }, [visible, existing, initialRating]);

  const canSave = rating != null && title.trim().length > 0 && body.trim().length > 0 && !saving;

  async function handleSave() {
    if (!canSave || rating == null) return;
    setSaving(true);
    try {
      const payload = { rating, title: title.trim(), review: body.trim() };
      if (existing) await updateReview(existing.id, payload);
      else await addReview(userId, watchId, payload);
      onChanged();
      onClose();
    } catch (e) {
      Alert.alert('Could not save review', e instanceof Error ? e.message : 'Try again.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    setConfirmDelete(false);
    if (!existing) return;
    setSaving(true);
    try {
      await deleteReview(existing.id);
      onChanged();
      onClose();
    } catch (e) {
      Alert.alert('Could not delete review', e instanceof Error ? e.message : 'Try again.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <KeyboardAvoidingView style={styles.wrap} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.header}>
          <Pressable onPress={onClose} hitSlop={8} disabled={saving}>
            <Text style={styles.cancel}>Cancel</Text>
          </Pressable>
          <Text style={styles.headerTitle}>{existing ? 'Edit review' : 'Write a review'}</Text>
          <Pressable onPress={handleSave} disabled={!canSave} hitSlop={8}>
            {saving ? (
              <ActivityIndicator color={colors.gold} />
            ) : (
              <Text style={[styles.save, !canSave && styles.saveDisabled]}>
                {existing ? 'Update' : 'Publish'}
              </Text>
            )}
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          <Text style={styles.label}>Your score</Text>
          <View style={styles.scaleRow}>
            {Array.from({ length: 11 }, (_, n) => n).map((n) => {
              const active = rating === n;
              return (
                <Pressable
                  key={n}
                  onPress={() => setRating(n)}
                  style={({ pressed }) => [styles.chip, active && styles.chipActive, pressed && styles.pressed]}
                >
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>{n}</Text>
                </Pressable>
              );
            })}
          </View>

          <Text style={styles.label}>Title</Text>
          <TextInput
            value={title}
            onChangeText={(v) => setTitle(v.slice(0, TITLE_LIMIT))}
            placeholder="Sum it up in a line"
            placeholderTextColor={colors.textMuted}
            style={styles.input}
            maxLength={TITLE_LIMIT}
          />

          <Text style={styles.label}>Review</Text>
          <TextInput
            value={body}
            onChangeText={(v) => setBody(v.slice(0, BODY_LIMIT))}
            placeholder="How does it wear? What surprised you? What would you change?"
            placeholderTextColor={colors.textMuted}
            style={[styles.input, styles.bodyInput]}
            multiline
            maxLength={BODY_LIMIT}
            textAlignVertical="top"
          />
          <Text style={styles.count}>{BODY_LIMIT - body.length}</Text>

          {existing ? (
            <Pressable
              onPress={() => setConfirmDelete(true)}
              disabled={saving}
              style={({ pressed }) => [styles.deleteBtn, pressed && styles.pressed]}
            >
              <Text style={styles.deleteText}>Delete review</Text>
            </Pressable>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>

      <ConfirmSheet
        visible={confirmDelete}
        title="Delete your review?"
        message="This removes it for everyone. You can write a new one later."
        confirmLabel="Delete"
        destructive
        onConfirm={handleDelete}
        onCancel={() => setConfirmDelete(false)}
      />
    </Modal>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: colors.bg },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.borderSubtle,
  },
  cancel: { ...typography.body, color: colors.textMuted },
  headerTitle: { ...typography.heading, color: colors.textPrimary },
  save: { ...typography.bodyStrong, color: colors.gold },
  saveDisabled: { color: colors.textMuted },
  body: { padding: spacing.lg, gap: spacing.sm, paddingBottom: spacing.xxxl },
  label: {
    fontFamily: 'Geist_600SemiBold',
    fontSize: 10,
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    color: colors.goldMuted,
    marginTop: spacing.sm,
  },
  scaleRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: {
    minWidth: 42,
    height: 42,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipActive: { backgroundColor: colors.gold, borderColor: colors.gold },
  chipText: { fontFamily: 'Geist_600SemiBold', fontSize: 20, color: colors.textPrimary },
  chipTextActive: { color: colors.textInverse },
  input: {
    ...typography.body,
    color: colors.textPrimary,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
  },
  bodyInput: { minHeight: 180, paddingTop: spacing.md },
  count: { ...typography.caption, color: colors.textMuted, textAlign: 'right' },
  deleteBtn: { alignSelf: 'center', paddingVertical: spacing.md, marginTop: spacing.md },
  deleteText: { ...typography.bodyStrong, color: colors.danger },
  pressed: { opacity: 0.8 },
});
