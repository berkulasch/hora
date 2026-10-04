import { useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon } from '@/components/Icon';
import { PrimaryButton } from '@/components/PrimaryButton';
import { HeaderIconButton } from '@/components/ScreenHeader';
import { TextField } from '@/components/TextField';
import { Chip } from '@/components/ui/Chip';
import { FadeInView } from '@/components/ui/FadeInView';
import { colors, radius, spacing, typography } from '@/theme';
import { CURRENCY_OPTIONS, CurrencyCode, WatchIdentificationAttributes } from '@/types';

export type WatchDetailsFormValues = {
  brand: string;
  collection: string;
  model: string;
  reference: string;
  price: string;
  currency: CurrencyCode;
};

type Props = {
  visible: boolean;
  initial: WatchIdentificationAttributes | null;
  /** Pre-fills from whatever the user already entered last time this session,
   * so re-opening the editor never silently reverts to the raw AI guess. */
  previousValues?: WatchDetailsFormValues | null;
  submitting?: boolean;
  onCancel: () => void;
  onSubmit: (values: WatchDetailsFormValues) => Promise<{ ok: boolean; error?: string }>;
};

function toFormValues(
  attrs: WatchIdentificationAttributes | null,
  previous?: WatchDetailsFormValues | null,
): WatchDetailsFormValues {
  if (previous) return previous;
  return {
    brand: attrs?.brand?.trim() ?? '',
    collection: attrs?.collection?.trim() ?? '',
    model: attrs?.model?.trim() ?? '',
    reference: attrs?.reference?.trim() ?? '',
    price:
      typeof attrs?.estimatedPriceUsd === 'number' && attrs.estimatedPriceUsd > 0
        ? String(attrs.estimatedPriceUsd)
        : '',
    currency: 'USD',
  };
}

/**
 * "Edit details" / "Not quite right? Correct details" — lets the owner
 * correct the AI's guess before anything is added. Every field is pre-filled
 * from the detected attributes exactly once per photo (via `previousValues`,
 * supplied by the caller); after that, this component never overwrites what
 * the user typed with another AI guess — it only ever edits local form state.
 */
export function WatchDetailsEditor({
  visible,
  initial,
  previousValues,
  submitting,
  onCancel,
  onSubmit,
}: Props) {
  const insets = useSafeAreaInsets();
  const [values, setValues] = useState<WatchDetailsFormValues>(() => toFormValues(initial, previousValues));
  const [error, setError] = useState<string | null>(null);

  // Only re-derive the starting values when the sheet transitions from closed
  // to open — never while it's open and the user is actively typing.
  // (Adjust-state-during-render rather than an effect, so there's no extra pass.)
  const [wasVisible, setWasVisible] = useState(visible);
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible) {
      setValues(toFormValues(initial, previousValues));
      setError(null);
    }
  }

  function set<K extends keyof WatchDetailsFormValues>(key: K, value: WatchDetailsFormValues[K]) {
    setValues((v) => ({ ...v, [key]: value }));
  }

  async function handleSubmit() {
    if (!values.brand.trim() || !values.model.trim()) {
      setError('Brand and model are required.');
      return;
    }
    if (values.price.trim()) {
      const n = Number(values.price.trim());
      if (!Number.isFinite(n) || n < 0) {
        setError('Price must be a non-negative number.');
        return;
      }
    }
    setError(null);
    const outcome = await onSubmit(values);
    if (!outcome.ok) setError(outcome.error ?? 'Could not save these details.');
  }

  // Full-screen iOS modals draw under the status bar; Android's sit below it.
  const topInset = Platform.OS === 'ios' ? insets.top : 0;

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onCancel}>
      <KeyboardAvoidingView style={styles.wrap} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={[styles.header, { paddingTop: topInset + spacing.lg }]}>
          <View style={styles.headerText}>
            <Text style={styles.eyebrow}>AI identification</Text>
            <Text style={styles.headerTitle}>Correct details</Text>
          </View>
          <HeaderIconButton icon="close" onPress={onCancel} size={40} accessibilityLabel="Cancel" />
        </View>

        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <FadeInView index={0}>
            <View style={styles.noticeCard}>
              <Icon name="sparkles-outline" size={16} color={colors.gold} />
              <Text style={styles.noticeText}>
                AI-detected details and estimated prices may be inaccurate. Correct anything that’s
                wrong below. Your changes are treated as final and are never overwritten by another
                AI guess.
              </Text>
            </View>
          </FadeInView>

          <FadeInView index={1}>
            <TextField label="Brand *" value={values.brand} onChangeText={(t) => set('brand', t)} />
          </FadeInView>
          <FadeInView index={2}>
            <TextField
              label="Collection"
              value={values.collection}
              onChangeText={(t) => set('collection', t)}
              placeholder="Optional"
            />
          </FadeInView>
          <FadeInView index={3}>
            <TextField label="Model *" value={values.model} onChangeText={(t) => set('model', t)} />
          </FadeInView>
          <FadeInView index={4}>
            <TextField
              label="Reference number"
              value={values.reference}
              onChangeText={(t) => set('reference', t)}
              placeholder="Optional, improves catalog matching"
              autoCapitalize="characters"
            />
          </FadeInView>

          <FadeInView index={5} style={styles.priceBlock}>
            <TextField
              label={`Price · ${values.currency}`}
              value={values.price}
              onChangeText={(t) => set('price', t.replace(/[^0-9.]/g, ''))}
              placeholder="Optional"
              keyboardType="decimal-pad"
              style={styles.priceInput}
            />
            <View style={styles.currencyRow}>
              {CURRENCY_OPTIONS.map((code) => (
                <Chip
                  key={code}
                  label={code}
                  selected={values.currency === code}
                  onPress={() => set('currency', code)}
                />
              ))}
            </View>
          </FadeInView>

          {error ? (
            <Animated.View entering={FadeInDown.duration(200)} style={styles.errorRow}>
              <Icon name="alert-circle-outline" size={15} color={colors.danger} />
              <Text style={styles.errorText}>{error}</Text>
            </Animated.View>
          ) : null}
        </ScrollView>

        <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, spacing.lg) }]}>
          <PrimaryButton
            label={submitting ? 'Checking catalog…' : 'Continue'}
            onPress={handleSubmit}
            loading={submitting}
            disabled={submitting}
          />
        </View>
      </KeyboardAvoidingView>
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
    paddingBottom: spacing.lg,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.hairlineGold,
  },
  headerText: { flex: 1 },
  eyebrow: { ...typography.eyebrow, marginBottom: 2 },
  headerTitle: { ...typography.title, color: colors.textPrimary },
  content: { padding: spacing.lg, gap: spacing.xl, paddingBottom: spacing.xxxl },
  noticeCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
    backgroundColor: colors.goldWash,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.goldBorder,
    padding: spacing.lg,
  },
  noticeText: { ...typography.caption, color: colors.textSecondary, lineHeight: 19, flex: 1 },
  priceBlock: { gap: spacing.md },
  priceInput: { ...typography.number, fontSize: 20 },
  currencyRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  errorRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  errorText: { ...typography.caption, color: colors.danger, flex: 1 },
  footer: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairlineGold,
    backgroundColor: colors.bg,
  },
});
