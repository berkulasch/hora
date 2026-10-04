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
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ConfirmSheet } from '@/components/ConfirmSheet';
import { Icon } from '@/components/Icon';
import { PrimaryButton } from '@/components/PrimaryButton';
import { HeaderIconButton } from '@/components/ScreenHeader';
import { TextField } from '@/components/TextField';
import { FadeInView } from '@/components/ui/FadeInView';
import { PressableScale } from '@/components/ui/PressableScale';
import { addReview, deleteReview, updateReview } from '@/services/reviews';
import { colors, fonts, radius, spacing, typography } from '@/theme';
import { Review } from '@/types';

const TITLE_LIMIT = 200;
const BODY_LIMIT = 5000;
const SCORES = Array.from({ length: 11 }, (_, n) => n);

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
  const insets = useSafeAreaInsets();
  const [rating, setRating] = useState<number | null>(null);
  const [title, setTitle] = useState('');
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
    if (visible) {
      setRating(existing ? existing.rating : (initialRating ?? null));
      setTitle(existing?.title ?? '');
      setBody(existing?.review ?? '');
    }
  }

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
          <View style={styles.headerText}>
            <Text style={styles.eyebrow}>{existing ? 'Your review' : 'Share your verdict'}</Text>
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
          {/* Score */}
          <FadeInView index={0} style={styles.scoreBlock}>
            <Text style={styles.sectionLabel}>Your score</Text>
            <View style={styles.scoreWrap}>
              <Animated.Text key={rating ?? 'none'} entering={FadeInDown.duration(180)} style={styles.score}>
                {rating ?? '–'}
              </Animated.Text>
              <Text style={styles.scoreOf}>/ 10</Text>
            </View>
            <View style={styles.scale} accessibilityRole="radiogroup">
              {SCORES.map((n) => {
                const active = rating === n;
                const filled = rating != null && n <= rating;
                return (
                  <PressableScale
                    key={n}
                    onPress={() => setRating(n)}
                    haptic="select"
                    scaleTo={0.88}
                    hitSlop={{ top: 8, bottom: 8 }}
                    accessibilityRole="radio"
                    accessibilityLabel={`${n} out of 10`}
                    accessibilityState={{ selected: active }}
                    style={[styles.cell, filled && styles.cellFilled, active && styles.cellActive]}
                  >
                    <Text style={[styles.cellText, filled && styles.cellTextFilled, active && styles.cellTextActive]}>
                      {n}
                    </Text>
                  </PressableScale>
                );
              })}
            </View>
          </FadeInView>

          <FadeInView index={1}>
            <TextField
              label="Title"
              value={title}
              onChangeText={(v) => setTitle(v.slice(0, TITLE_LIMIT))}
              placeholder="Sum it up in a line"
              maxLength={TITLE_LIMIT}
              style={styles.titleInput}
            />
          </FadeInView>

          <FadeInView index={2}>
            <TextField
              label="Review"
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
            <FadeInView index={3}>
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
  eyebrow: { ...typography.eyebrow, marginBottom: 2 },
  headerTitle: { ...typography.title, color: colors.textPrimary },
  body: { padding: spacing.lg, gap: spacing.xl, paddingBottom: spacing.xxxl },

  scoreBlock: { gap: spacing.sm },
  sectionLabel: { ...typography.micro, color: colors.textMuted },
  scoreWrap: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'center', gap: 6 },
  score: {
    fontFamily: fonts.displaySemiBold,
    fontSize: 72,
    lineHeight: 78,
    color: colors.textPrimary,
    minWidth: 64,
    textAlign: 'center',
  },
  scoreOf: { ...typography.heading, color: colors.textMuted },
  scale: { flexDirection: 'row', gap: 4 },
  cell: {
    flex: 1,
    height: 38,
    borderRadius: radius.sm,
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cellFilled: { backgroundColor: colors.goldWash, borderColor: colors.goldBorder },
  cellActive: { backgroundColor: colors.gold, borderColor: colors.goldLight },
  cellText: { ...typography.captionStrong, ...typography.number, color: colors.textMuted },
  cellTextFilled: { color: colors.goldLight },
  cellTextActive: { color: colors.textInverse, fontFamily: fonts.bodySemiBold },

  titleInput: { fontFamily: fonts.displaySemiBold, fontSize: 22, lineHeight: 28 },
  bodyInput: { minHeight: 160, lineHeight: 24 },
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
