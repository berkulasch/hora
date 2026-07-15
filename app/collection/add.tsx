import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { PrimaryButton } from '@/components/PrimaryButton';
import { ReferenceRefinementSheet } from '@/components/ReferenceRefinementSheet';
import { Screen } from '@/components/Screen';
import { watchCardTitle } from '@/components/WatchCard';
import { useAuth } from '@/hooks/useAuth';
import { useWatchIdentification } from '@/hooks/useWatchIdentification';
import { canSubmitToCatalog } from '@/services/geminiVision';
import { colors, radius, shadows, spacing, typography } from '@/theme';
import { Watch, WatchIdentificationAttributes } from '@/types';
import { formatUsd } from '@/utils/format';

const ATTRIBUTE_LABELS: Array<{ key: keyof WatchIdentificationAttributes; label: string }> = [
  { key: 'brand', label: 'Brand' },
  { key: 'collection', label: 'Collection' },
  { key: 'model', label: 'Model' },
  { key: 'reference', label: 'Reference' },
  { key: 'movementType', label: 'Movement' },
  { key: 'diameter', label: 'Diameter' },
  { key: 'dialColor', label: 'Dial' },
  { key: 'caseMaterial', label: 'Case' },
  { key: 'bezelType', label: 'Bezel' },
  { key: 'bracelet', label: 'Bracelet/Strap' },
  { key: 'waterResistance', label: 'Water Resistance' },
  { key: 'powerReserve', label: 'Power Reserve' },
];

const NUMERIC_UNITS: Partial<Record<keyof WatchIdentificationAttributes, string>> = {
  diameter: 'mm',
  waterResistance: 'm',
  powerReserve: 'h',
};

export default function AddWatchScreen() {
  const router = useRouter();
  const { mode } = useLocalSearchParams<{ mode?: string }>();
  const isCommunityMode = mode === 'community';
  const { user, loading: authLoading } = useAuth();
  const {
    phase,
    photoUri,
    result,
    error,
    refining,
    refinementNote,
    reset,
    choosePhoto,
    showPhotoPicker,
    retryIdentification,
    addMatchedWatch,
    submitNewWatch,
    refineWithReference,
  } = useWatchIdentification(user?.uid);
  const [referenceSheetOpen, setReferenceSheetOpen] = useState(false);

  useEffect(() => {
    if (!authLoading && !user) {
      router.replace('/(auth)/login');
    }
  }, [authLoading, user, router]);

  async function handleSelectWatch(watch: Watch) {
    const itemId = await addMatchedWatch(watch, isCommunityMode);
    if (!itemId) return;
    router.replace(isCommunityMode ? '/(tabs)/home' : '/(tabs)/collection');
  }

  async function handleSubmitNewWatch(shareToCommunity: boolean) {
    const watch = await submitNewWatch(shareToCommunity);
    if (!watch) return;
    router.replace(shareToCommunity ? '/(tabs)/home' : '/(tabs)/collection');
  }

  async function handleRefineSubmit(referenceNumber: string) {
    const outcome = await refineWithReference(referenceNumber);
    if (outcome.ok) setReferenceSheetOpen(false);
    return outcome;
  }

  const canSubmit =
    result?.attributes != null && canSubmitToCatalog(result.attributes) && !error;
  const isBusy =
    phase === 'identifying' ||
    phase === 'adding' ||
    phase === 'picking' ||
    phase === 'submitting' ||
    refining;

  return (
    <Screen padded={false}>
      <View style={styles.header}>
        <Pressable
          onPress={() => router.back()}
          style={({ pressed }) => [styles.backBtn, pressed && styles.pressed]}
          hitSlop={8}
        >
          <Ionicons name="chevron-back" size={22} color={colors.textPrimary} />
        </Pressable>
        <View style={styles.headerText}>
          <Text style={styles.headerTitle}>
            {isCommunityMode ? 'Add to Community' : 'Add by Photo'}
          </Text>
          <Text style={styles.headerSub}>
            {isCommunityMode
              ? 'Identify your watch and share it with collectors'
              : 'Identify your watch from a picture'}
          </Text>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.photoSection}>
          {photoUri ? (
            <View style={styles.photoWrap}>
              <Image source={photoUri} style={styles.photo} contentFit="cover" transition={200} />
              {phase === 'identifying' && (
                <View style={styles.photoOverlay}>
                  <ActivityIndicator color={colors.gold} size="large" />
                  <Text style={styles.overlayText}>Analyzing watch…</Text>
                </View>
              )}
            </View>
          ) : (
            <Pressable
              onPress={showPhotoPicker}
              disabled={isBusy}
              style={({ pressed }) => [styles.emptyPhoto, pressed && styles.pressed]}
            >
              <View style={styles.emptyPhotoInner}>
                <Ionicons name="camera-outline" size={36} color={colors.textMuted} />
                <Text style={styles.emptyPhotoLabel}>Add your watch photo</Text>
                <Text style={styles.emptyPhotoSub}>Tap to photograph or choose from library</Text>
              </View>
            </Pressable>
          )}

          {photoUri ? (
            <View style={styles.photoActions}>
              <Pressable
                onPress={() => choosePhoto('camera')}
                disabled={isBusy}
                style={({ pressed }) => [styles.secondaryAction, pressed && styles.pressed]}
              >
                <Ionicons name="camera-outline" size={16} color={colors.goldMuted} />
                <Text style={styles.secondaryActionText}>Retake</Text>
              </Pressable>
              <Pressable
                onPress={() => choosePhoto('library')}
                disabled={isBusy}
                style={({ pressed }) => [styles.secondaryAction, pressed && styles.pressed]}
              >
                <Ionicons name="images-outline" size={16} color={colors.goldMuted} />
                <Text style={styles.secondaryActionText}>Choose another</Text>
              </Pressable>
            </View>
          ) : (
            <View style={styles.captureRow}>
              <PrimaryButton
                label="Take Photo"
                onPress={() => choosePhoto('camera')}
                style={styles.captureBtn}
              />
              <PrimaryButton
                label="Choose Photo"
                variant="secondary"
                onPress={() => choosePhoto('library')}
                style={styles.captureBtn}
              />
            </View>
          )}
        </View>

        {phase === 'idle' && !photoUri ? (
          <View style={styles.hintCard}>
            <Ionicons name="scan-outline" size={22} color={colors.gold} />
            <Text style={styles.hintTitle}>How it works</Text>
            <Text style={styles.hintBody}>
              Upload a clear photo of your watch. We'll detect the brand, model, and reference,
              then match it to our catalog so you can add it to your shelf.
            </Text>
          </View>
        ) : null}

        {error ? (
          <View style={styles.errorCard}>
            <Ionicons name="alert-circle-outline" size={20} color={colors.danger} />
            <View style={styles.errorTextWrap}>
              <Text style={styles.errorTitle}>Identification failed</Text>
              <Text style={styles.errorBody}>{error}</Text>
            </View>
            <PrimaryButton
              label="Try again"
              variant="secondary"
              onPress={retryIdentification}
              style={styles.retryBtn}
            />
          </View>
        ) : null}

        {refinementNote ? (
          <View style={styles.warningCard}>
            <Ionicons name="alert-circle-outline" size={18} color={colors.goldMuted} />
            <Text style={styles.warningText}>{refinementNote}</Text>
          </View>
        ) : null}

        {result?.attributes ? (
          <AttributesCard attributes={result.attributes} confidence={result.attributes.confidence} />
        ) : null}

        {result && result.matches.length > 0 ? (
          <View style={styles.matchesSection}>
            <Text style={styles.sectionTitle}>Catalog matches</Text>
            <Text style={styles.sectionSub}>
              Select the watch that best matches your photo.
            </Text>
            {result.matches.map((watch) => (
              <MatchRow
                key={watch.id}
                watch={watch}
                loading={phase === 'adding'}
                onSelect={() => handleSelectWatch(watch)}
              />
            ))}
            {canSubmit ? (
              <View style={styles.newWatchCard}>
                <Text style={styles.newWatchTitle}>Not in the list?</Text>
                <Text style={styles.newWatchBody}>
                  Add this as a new watch to the catalog and share it with the community.
                </Text>
                <PrimaryButton
                  label={phase === 'submitting' ? 'Adding…' : 'Add new watch to community'}
                  onPress={() => handleSubmitNewWatch(true)}
                  loading={phase === 'submitting'}
                  disabled={isBusy}
                />
              </View>
            ) : null}
          </View>
        ) : null}

        {result && !error && result.matches.length === 0 ? (
          <View style={styles.emptyMatches}>
            <Ionicons name="sparkles-outline" size={28} color={colors.gold} />
            <Text style={styles.emptyTitle}>New watch detected</Text>
            <Text style={styles.emptyBody}>
              {canSubmit
                ? 'Gemini identified this watch but it is not in our catalog yet. Add it for everyone to discover.'
                : 'We could not read enough detail from this photo. Try a clearer shot showing the brand and model.'}
            </Text>
            {canSubmit ? (
              <View style={styles.resultActions}>
                <PrimaryButton
                  label={phase === 'submitting' ? 'Adding…' : 'Add to catalog'}
                  onPress={() => handleSubmitNewWatch(false)}
                  loading={phase === 'submitting'}
                  disabled={isBusy}
                />
                <PrimaryButton
                  label={phase === 'submitting' ? 'Adding…' : 'Add to catalog & share'}
                  onPress={() => handleSubmitNewWatch(true)}
                  loading={phase === 'submitting'}
                  disabled={isBusy}
                />
              </View>
            ) : null}
            <PrimaryButton
              label="If this isn't the exact watch, enter the reference number"
              variant="secondary"
              onPress={() => setReferenceSheetOpen(true)}
              disabled={isBusy}
            />
          </View>
        ) : null}

        {photoUri && phase !== 'identifying' ? (
          <Pressable onPress={reset} style={({ pressed }) => [styles.resetLink, pressed && styles.pressed]}>
            <Text style={styles.resetText}>Start over</Text>
          </Pressable>
        ) : null}
      </ScrollView>

      <ReferenceRefinementSheet
        visible={referenceSheetOpen}
        loading={refining}
        onCancel={() => setReferenceSheetOpen(false)}
        onSubmit={handleRefineSubmit}
      />
    </Screen>
  );
}

function AttributesCard({
  attributes,
  confidence,
}: {
  attributes: WatchIdentificationAttributes;
  confidence?: number;
}) {
  const visible = ATTRIBUTE_LABELS.filter(({ key }) => {
    const value = attributes[key];
    if (typeof value === 'number') return true;
    return typeof value === 'string' && value.trim().length > 0;
  });

  const complications = attributes.complications?.filter(Boolean) ?? [];

  return (
    <View style={styles.attributesCard}>
      <View style={styles.attributesHeader}>
        <View>
          <Text style={styles.sectionTitle}>Detected attributes</Text>
          {confidence != null ? (
            <Text style={styles.confidenceText}>
              Confidence {Math.round(confidence * 100)}%
            </Text>
          ) : null}
        </View>
        <View style={styles.aiBadge}>
          <Ionicons name="sparkles" size={12} color={colors.gold} />
          <Text style={styles.aiBadgeText}>AI</Text>
        </View>
      </View>

      {visible.length > 0 ? (
        <View style={styles.attributeGrid}>
          {visible.map(({ key, label }) => (
            <View key={key} style={styles.attributeItem}>
              <Text style={styles.attributeLabel}>{label}</Text>
              <Text style={styles.attributeValue}>
                {typeof attributes[key] === 'number'
                  ? `${attributes[key]}${NUMERIC_UNITS[key] ? ` ${NUMERIC_UNITS[key]}` : ''}`
                  : String(attributes[key])}
              </Text>
            </View>
          ))}
        </View>
      ) : (
        <Text style={styles.noAttributes}>No attributes could be read from this photo.</Text>
      )}

      {complications.length > 0 ? (
        <View style={styles.complicationRow}>
          {complications.map((item) => (
            <View key={item} style={styles.complicationChip}>
              <Text style={styles.complicationText}>{item}</Text>
            </View>
          ))}
        </View>
      ) : null}

      {attributes.notes ? (
        <Text style={styles.notesText}>{attributes.notes}</Text>
      ) : null}
    </View>
  );
}

function MatchRow({
  watch,
  onSelect,
  loading,
}: {
  watch: Watch;
  onSelect: () => void;
  loading: boolean;
}) {
  const imageUri = watch.community.communityPhotoUrl;
  const price = watch.price.msrp ?? watch.price.marketPriceUsd;

  return (
    <Pressable
      onPress={onSelect}
      disabled={loading}
      style={({ pressed }) => [styles.matchRow, pressed && !loading && styles.pressed]}
    >
      <View style={styles.matchImageWrap}>
        {imageUri ? (
          <Image source={imageUri} style={styles.matchImage} contentFit="cover" transition={150} />
        ) : (
          <View style={styles.matchImagePlaceholder}>
            <Ionicons name="watch-outline" size={20} color={colors.textMuted} />
          </View>
        )}
      </View>
      <View style={styles.matchInfo}>
        <Text style={styles.matchBrand}>{watch.brand}</Text>
        <Text style={styles.matchModel} numberOfLines={2}>
          {watchCardTitle(watch)}
        </Text>
        <Text style={styles.matchRef}>{watch.reference}</Text>
        {price > 0 ? <Text style={styles.matchPrice}>{formatUsd(price)}</Text> : null}
      </View>
      <Ionicons name="add-circle" size={24} color={colors.gold} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.lg,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadows.sm,
  },
  headerText: { flex: 1, gap: 2 },
  headerTitle: { ...typography.title, color: colors.textPrimary },
  headerSub: { ...typography.caption, color: colors.goldMuted },
  content: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xxxl,
    gap: spacing.lg,
  },
  photoSection: { gap: spacing.md },
  emptyPhoto: {
    width: '100%',
    aspectRatio: 1,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadows.sm,
  },
  emptyPhotoInner: {
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.xl,
  },
  emptyPhotoLabel: { ...typography.bodyStrong, color: colors.textSecondary },
  emptyPhotoSub: { ...typography.caption, color: colors.textMuted, textAlign: 'center' },
  photoWrap: {
    width: '100%',
    aspectRatio: 1,
    borderRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: colors.surfaceElevated,
    ...shadows.md,
  },
  photo: { width: '100%', height: '100%' },
  photoOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.overlayLight,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  overlayText: { ...typography.bodyStrong, color: colors.textPrimary },
  photoActions: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: spacing.lg,
  },
  secondaryAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
  },
  secondaryActionText: { ...typography.caption, color: colors.textSecondary },
  captureRow: { flexDirection: 'row', gap: spacing.md },
  captureBtn: { flex: 1 },
  hintCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.goldBorder,
    padding: spacing.lg,
    gap: spacing.sm,
    alignItems: 'flex-start',
    ...shadows.sm,
  },
  hintTitle: { ...typography.bodyStrong, color: colors.textPrimary },
  hintBody: { ...typography.caption, color: colors.textMuted, lineHeight: 20 },
  errorCard: {
    backgroundColor: colors.dangerSubtle,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: 'rgba(220, 38, 38, 0.22)',
    padding: spacing.lg,
    gap: spacing.sm,
  },
  errorTextWrap: { gap: 4 },
  errorTitle: { ...typography.bodyStrong, color: colors.danger },
  errorBody: { ...typography.caption, color: colors.textSecondary },
  retryBtn: { alignSelf: 'flex-start' },
  warningCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    backgroundColor: colors.goldWash,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.goldBorder,
    padding: spacing.md,
  },
  warningText: {
    ...typography.caption,
    color: colors.textSecondary,
    flex: 1,
    lineHeight: 19,
  },
  attributesCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.md,
    ...shadows.sm,
  },
  attributesHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
  },
  sectionTitle: { ...typography.bodyStrong, color: colors.textPrimary },
  sectionSub: { ...typography.caption, color: colors.textMuted, marginBottom: spacing.sm },
  confidenceText: { ...typography.caption, color: colors.goldMuted, marginTop: 2 },
  aiBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radius.pill,
    backgroundColor: colors.goldSubtle,
    borderWidth: 1,
    borderColor: colors.goldBorder,
  },
  aiBadgeText: {
    fontFamily: 'Montserrat_600SemiBold',
    fontSize: 11,
    color: colors.goldMuted,
    letterSpacing: 0.4,
  },
  attributeGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  attributeItem: {
    width: '47%',
    backgroundColor: colors.bgElevated,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: 2,
  },
  attributeLabel: { ...typography.caption, color: colors.textMuted },
  attributeValue: { ...typography.bodyStrong, color: colors.textPrimary },
  noAttributes: { ...typography.caption, color: colors.textMuted },
  complicationRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  complicationChip: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radius.pill,
    backgroundColor: colors.goldWash,
    borderWidth: 1,
    borderColor: colors.goldBorder,
  },
  complicationText: {
    fontFamily: 'Montserrat_500Medium',
    fontSize: 11,
    color: colors.goldMuted,
  },
  notesText: { ...typography.caption, color: colors.textSecondary, fontStyle: 'italic' },
  matchesSection: { gap: spacing.sm },
  matchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    ...shadows.sm,
  },
  matchImageWrap: {
    width: 56,
    height: 56,
    borderRadius: radius.md,
    overflow: 'hidden',
    backgroundColor: colors.surfaceElevated,
  },
  matchImage: { width: '100%', height: '100%' },
  matchImagePlaceholder: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  matchInfo: { flex: 1, gap: 2 },
  matchBrand: {
    fontFamily: 'Montserrat_600SemiBold',
    fontSize: 11,
    color: colors.goldMuted,
    letterSpacing: 0.6,
    textTransform: 'uppercase',
  },
  matchModel: { ...typography.bodyStrong, color: colors.textPrimary },
  matchRef: { ...typography.caption, color: colors.textMuted },
  matchPrice: { ...typography.caption, color: colors.textSecondary },
  emptyMatches: {
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.xl,
    paddingHorizontal: spacing.lg,
  },
  resultActions: { gap: spacing.sm },
  emptyTitle: { ...typography.bodyStrong, color: colors.textPrimary },
  emptyBody: { ...typography.caption, color: colors.textMuted, textAlign: 'center', lineHeight: 20 },
  newWatchCard: {
    backgroundColor: colors.goldWash,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.goldBorder,
    padding: spacing.lg,
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  newWatchTitle: { ...typography.bodyStrong, color: colors.textPrimary },
  newWatchBody: { ...typography.caption, color: colors.textMuted, lineHeight: 20 },
  resetLink: { alignSelf: 'center', paddingVertical: spacing.sm },
  resetText: { ...typography.caption, color: colors.textMuted },
  pressed: { opacity: 0.75 },
});
