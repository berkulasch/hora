import { useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ConfirmSheet } from '@/components/ConfirmSheet';
import { Icon } from '@/components/Icon';
import { PrimaryButton } from '@/components/PrimaryButton';
import { HeaderIconButton } from '@/components/ScreenHeader';
import { TextField } from '@/components/TextField';
import { FadeInView } from '@/components/ui/FadeInView';
import { PressableScale } from '@/components/ui/PressableScale';
import { addReview, deleteReview, updateReview } from '@/services/reviews';
import { colors, radius, spacing, typography } from '@/theme';
import { Review } from '@/types';

const BODY_LIMIT = 5000;

type Props = {
  visible: boolean;
  userId: string;
  watchId: string;
  /** The user's existing review, if any — switches the modal into edit mode. */
  existing: Review | null;
  /**
   * The user's score from the Ratings section. A review is text only; the
   * score is stored alongside it because the column is required, but it is
   * set in Ratings, never here.
   */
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
  const insets = useSafeAreaInsets();
  const [body, setBody] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  // Re-seed the form whenever it is (or stays) open and its inputs change —
  // derived during render (adjust-state-on-prop-change) instead of an effect.
  const [synced, setSynced] = useState<{
    visible: boolean;
    existing: Review | null;
    initialRating: number | null | undefined;
  } | null>(null);
  if (
    synced == null ||
    synced.visible !== visible ||
    synced.existing !== existing ||
    synced.initialRating !== initialRating
  ) {
    setSynced({ visible, existing, initialRating });
    if (visible) setBody(existing?.review ?? '');
  }

  const canSave = body.trim().length > 0 && !saving;

  async function handleSave() {
    if (!canSave) return;
    setSaving(true);
    try {
      // Older reviews keep their title; new ones have none.
      const payload = {
        rating: initialRating ?? existing?.rating ?? 0,
        title: existing?.title ?? '',
        review: body.trim(),
      };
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
          <View style={styles.headerText}>
            <Text style={styles.headerTitle}>{existing ? 'Edit review' : 'Write a review'}</Text>
          </View>
          <HeaderIconButton
            icon="close"
            onPress={() => {
              if (!saving) onClose();
            }}
            size={40}
            accessibilityLabel="Cancel"
          />
        </View>

        <ScrollView
          contentContainerStyle={styles.body}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <FadeInView index={0}>
            <TextField
              label="Your review"
              value={body}
              onChangeText={(v) => setBody(v.slice(0, BODY_LIMIT))}
              placeholder="How does it wear? What surprised you? What would you change?"
              multiline
              maxLength={BODY_LIMIT}
              textAlignVertical="top"
              style={styles.bodyInput}
            />
            <Text style={styles.count}>{BODY_LIMIT - body.length}</Text>
          </FadeInView>

          {existing ? (
            <FadeInView index={1}>
              <PressableScale
                onPress={() => setConfirmDelete(true)}
                disabled={saving}
                haptic="warning"
                style={styles.deleteBtn}
                accessibilityRole="button"
              >
                <Icon name="trash-outline" size={15} color={colors.danger} />
                <Text style={styles.deleteText}>Delete review</Text>
              </PressableScale>
            </FadeInView>
          ) : null}
        </ScrollView>

        <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, spacing.lg) }]}>
          <PrimaryButton
            label={existing ? 'Update review' : 'Publish review'}
            onPress={handleSave}
            loading={saving}
            disabled={!canSave}
          />
        </View>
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
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xl,
    paddingBottom: spacing.lg,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.hairlineGold,
  },
  headerText: { flex: 1 },
  headerTitle: { ...typography.title, color: colors.textPrimary },
  body: { padding: spacing.lg, gap: spacing.xl, paddingBottom: spacing.xxxl },

  bodyInput: { minHeight: 220, lineHeight: 24 },
  count: { ...typography.micro, ...typography.number, color: colors.textMuted, textAlign: 'right', marginTop: spacing.xs },
  deleteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    alignSelf: 'center',
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.pill,
    backgroundColor: colors.dangerSubtle,
  },
  deleteText: { ...typography.label, color: colors.danger },

  footer: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairlineGold,
    backgroundColor: colors.bg,
  },
});
