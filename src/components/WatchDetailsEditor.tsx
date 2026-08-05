import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { PrimaryButton } from '@/components/PrimaryButton';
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
  const [values, setValues] = useState<WatchDetailsFormValues>(() => toFormValues(initial, previousValues));
  const [error, setError] = useState<string | null>(null);

  // Only re-derive the starting values when the sheet transitions from closed
  // to open — never while it's open and the user is actively typing.
  useEffect(() => {
    if (visible) {
      setValues(toFormValues(initial, previousValues));
      setError(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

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

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onCancel}>
      <KeyboardAvoidingView
        style={{ flex: 1, backgroundColor: colors.bg }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.header}>
          <Text style={styles.headerTitle}>Correct details</Text>
          <Pressable onPress={onCancel} hitSlop={12} style={({ pressed }) => pressed && styles.pressed}>
            <Text style={styles.headerClose}>Cancel</Text>
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.noticeCard}>
            <Text style={styles.noticeText}>
              AI-detected details and estimated prices may be inaccurate — correct anything that's
              wrong below. Your changes are treated as final and are never overwritten by another
              AI guess.
            </Text>
          </View>

          <Field label="Brand" value={values.brand} onChangeText={(t) => set('brand', t)} required />
          <Field
            label="Collection"
            value={values.collection}
            onChangeText={(t) => set('collection', t)}
            placeholder="Optional"
          />
          <Field label="Model" value={values.model} onChangeText={(t) => set('model', t)} required />
          <Field
            label="Reference number"
            value={values.reference}
            onChangeText={(t) => set('reference', t)}
            placeholder="Optional — improves catalog matching"
            autoCapitalize="characters"
          />

          <View style={styles.row}>
            <View style={{ flex: 1 }}>
              <Field
                label="Price"
                value={values.price}
                onChangeText={(t) => set('price', t.replace(/[^0-9.]/g, ''))}
                placeholder="Optional"
                keyboardType="decimal-pad"
              />
            </View>
            <View style={styles.currencyWrap}>
              <Text style={styles.label}>Currency</Text>
              <View style={styles.currencyRow}>
                {CURRENCY_OPTIONS.map((code) => (
                  <Pressable
                    key={code}
                    onPress={() => set('currency', code)}
                    style={({ pressed }) => [
                      styles.currencyChip,
                      values.currency === code && styles.currencyChipActive,
                      pressed && styles.pressed,
                    ]}
                  >
                    <Text
                      style={[
                        styles.currencyChipText,
                        values.currency === code && styles.currencyChipTextActive,
                      ]}
                    >
                      {code}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>
          </View>

          {error ? <Text style={styles.errorText}>{error}</Text> : null}
        </ScrollView>

        <View style={styles.footer}>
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

function Field({
  label,
  value,
  onChangeText,
  placeholder,
  required,
  keyboardType,
  autoCapitalize,
}: {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  required?: boolean;
  keyboardType?: 'default' | 'decimal-pad';
  autoCapitalize?: 'none' | 'characters';
}) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>
        {label}
        {required ? ' *' : ''}
      </Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.textMuted}
        style={styles.input}
        keyboardType={keyboardType}
        autoCapitalize={autoCapitalize}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xl,
    paddingBottom: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  headerTitle: { ...typography.title, color: colors.textPrimary },
  headerClose: { ...typography.body, color: colors.goldMuted },
  content: { padding: spacing.lg, gap: spacing.lg },
  noticeCard: {
    backgroundColor: colors.goldWash,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.goldBorder,
    padding: spacing.md,
  },
  noticeText: { ...typography.caption, color: colors.textSecondary, lineHeight: 19 },
  field: { gap: spacing.xs },
  label: { ...typography.caption, color: colors.textMuted },
  input: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    ...typography.body,
    color: colors.textPrimary,
  },
  row: { flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start' },
  currencyWrap: { gap: spacing.xs },
  currencyRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  currencyChip: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  currencyChipActive: { backgroundColor: colors.gold, borderColor: colors.gold },
  currencyChipText: { ...typography.caption, color: colors.textSecondary },
  currencyChipTextActive: { color: colors.textInverse, fontFamily: 'Montserrat_600SemiBold' },
  errorText: { ...typography.caption, color: colors.danger },
  footer: {
    padding: spacing.lg,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  pressed: { opacity: 0.75 },
});
