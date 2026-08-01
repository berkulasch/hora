import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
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
import { Screen } from '@/components/Screen';
import { watchCardTitle } from '@/components/WatchCard';
import { WatchDetailsEditor, WatchDetailsFormValues } from '@/components/WatchDetailsEditor';
import { useAuth } from '@/hooks/useAuth';
import { useWatchIdentification } from '@/hooks/useWatchIdentification';
import { colors, radius, shadows, spacing, typography } from '@/theme';
import { ConfirmedWatchDetails, Watch, WatchIdentificationAttributes } from '@/types';
import { formatPrice, formatUsd } from '@/utils/format';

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
];

const REVIEW_SPEC_LABELS: Array<{ key: keyof WatchIdentificationAttributes; label: string }> = [
  { key: 'movementType', label: 'Movement' },
  { key: 'diameter', label: 'Diameter' },
  { key: 'dialColor', label: 'Dial' },
  { key: 'caseMaterial', label: 'Case' },
  { key: 'bezelType', label: 'Bezel' },
];

function confirmedToFormValues(confirmed: ConfirmedWatchDetails | null): WatchDetailsFormValues | null {
  if (!confirmed) return null;
  return {
    brand: confirmed.brand,
    collection: confirmed.collection,
    model: confirmed.model,
    reference: confirmed.reference,
    price: confirmed.priceUsd != null ? String(confirmed.priceUsd) : '',
    currency: confirmed.currency,
  };
}

export default function AddWatchScreen() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const {
    phase,
    photoUri,
    result,
    error,
    confirmed,
    reviewAttributes,
    resolvedWatch,
    confirmOverwritePrice,
    setConfirmOverwritePrice,
    reset,
    choosePhoto,
    showPhotoPicker,
    retryIdentification,
    selectMatch,
    backToResults,
    submitCorrection,
    addToCatalog,
  } = useWatchIdentification(user?.uid);
  const [editorOpen, setEditorOpen] = useState(false);
  const [pendingAction, setPendingAction] = useState<'add' | 'share' | null>(null);

  useEffect(() => {
    if (!authLoading && !user) {
      router.replace('/(auth)/login');
    }
  }, [authLoading, user, router]);

  async function handleAddToCatalog(shareToCommunity: boolean) {
    setPendingAction(shareToCommunity ? 'share' : 'add');
    try {
      const watch = await addToCatalog(shareToCommunity);
      if (!watch) return;
      router.replace('/(tabs)/collection');
    } finally {
      setPendingAction(null);
    }
  }

  const isBusy =
    phase === 'identifying' ||
    phase === 'picking' ||
    phase === 'enriching' ||
    phase === 'submitting';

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
          <Text style={styles.headerTitle}>Add by Photo</Text>
          <Text style={styles.headerSub}>Identify your watch from a picture</Text>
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
              {phase === 'enriching' && (
                <View style={styles.photoOverlay}>
                  <ActivityIndicator color={colors.gold} size="large" />
                  <Text style={styles.overlayText}>Filling in the remaining details…</Text>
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

          {photoUri && phase !== 'reviewing' && phase !== 'enriching' ? (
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
          ) : null}

          {!photoUri ? (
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
          ) : null}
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

        {phase === 'reviewing' ? (
          <ReviewSection
            resolvedWatch={resolvedWatch}
            confirmed={confirmed}
            reviewAttributes={reviewAttributes}
            confirmOverwritePrice={confirmOverwritePrice}
            onToggleOverwritePrice={setConfirmOverwritePrice}
            onEdit={() => setEditorOpen(true)}
            onBack={backToResults}
          />
        ) : null}

        {phase !== 'reviewing' && phase !== 'enriching' && result?.attributes ? (
          <AttributesCard attributes={result.attributes} confidence={result.attributes.confidence} />
        ) : null}

        {phase !== 'reviewing' && phase !== 'enriching' && result?.attributes && !error ? (
          <Pressable
            onPress={() => setEditorOpen(true)}
            disabled={isBusy}
            style={({ pressed }) => [styles.refineLink, pressed && styles.pressed]}
          >
            <Text style={styles.refineLinkText}>Not quite right? Correct details</Text>
          </Pressable>
        ) : null}

        {/* Catalog Matches — only ever the *same exact watch*, never a visually
            similar one. Purely informational: "Add to Catalog" below already
            resolves to this exact record instead of creating a duplicate. */}
        {phase !== 'reviewing' && phase !== 'enriching' && result && result.matches.length > 0 ? (
          <View style={styles.matchesSection}>
            <Text style={styles.sectionTitle}>Already in our catalog</Text>
            <Text style={styles.sectionSub}>This exact watch is already in WristShelf's catalog.</Text>
            {result.matches.map((watch) => (
              <MatchRow key={watch.id} watch={watch} exact onSelect={() => selectMatch(watch)} />
            ))}
          </View>
        ) : null}

        {/* Possible matches — same-brand-ish suggestions that are NOT proven
            to be the same watch. Never auto-applied; tapping one is the
            explicit selection the product spec requires. */}
        {phase !== 'reviewing' &&
        phase !== 'enriching' &&
        result &&
        result.matches.length === 0 &&
        result.possibleMatches.length > 0 ? (
          <View style={styles.matchesSection}>
            <Text style={styles.sectionTitle}>Possible matches</Text>
            <Text style={styles.sectionSub}>
              These aren't confirmed as the same watch — tap one only if it's really yours.
            </Text>
            {result.possibleMatches.map((watch) => (
              <MatchRow key={watch.id} watch={watch} exact={false} onSelect={() => selectMatch(watch)} />
            ))}
          </View>
        ) : null}

        {phase === 'results' && result && !error ? (
          <View style={styles.resultActions}>
            {result.matches.length > 0 ? (
              <>
                <PrimaryButton
                  label={pendingAction === 'add' ? 'Adding…' : 'Add to Catalog'}
                  onPress={() => handleAddToCatalog(false)}
                  loading={pendingAction === 'add'}
                  disabled={isBusy}
                />
                <PrimaryButton
                  label={pendingAction === 'share' ? 'Adding & Sharing…' : 'Add to Catalog & Share'}
                  onPress={() => handleAddToCatalog(true)}
                  loading={pendingAction === 'share'}
                  disabled={isBusy}
                />
              </>
            ) : (
              // No confirmed exact match yet — never create a catalog watch
              // straight from uncertain AI data. Route through the
              // correction/review form first.
              <PrimaryButton
                label="Add new watch"
                onPress={() => setEditorOpen(true)}
                disabled={isBusy}
              />
            )}
            <PrimaryButton
              label="Browse Catalog"
              variant="secondary"
              onPress={() => router.push('/(tabs)/explore')}
              disabled={isBusy}
            />
          </View>
        ) : null}

        {phase === 'reviewing' ? (
          <View style={styles.resultActions}>
            <PrimaryButton
              label={pendingAction === 'add' ? 'Adding…' : 'Add to Catalog'}
              onPress={() => handleAddToCatalog(false)}
              loading={pendingAction === 'add'}
              disabled={isBusy}
            />
            <PrimaryButton
              label={pendingAction === 'share' ? 'Adding & Sharing…' : 'Add to Catalog & Share'}
              onPress={() => handleAddToCatalog(true)}
              loading={pendingAction === 'share'}
              disabled={isBusy}
            />
          </View>
        ) : null}

        {photoUri && phase !== 'identifying' && phase !== 'enriching' ? (
          <Pressable onPress={reset} style={({ pressed }) => [styles.resetLink, pressed && styles.pressed]}>
            <Text style={styles.resetText}>Start over</Text>
          </Pressable>
        ) : null}
      </ScrollView>

      <WatchDetailsEditor
        visible={editorOpen}
        initial={result?.attributes ?? null}
        previousValues={confirmedToFormValues(confirmed)}
        submitting={phase === 'enriching'}
        onCancel={() => setEditorOpen(false)}
        onSubmit={async (values) => {
          const outcome = await submitCorrection(values);
          if (outcome.ok) setEditorOpen(false);
          return outcome;
        }}
      />
    </Screen>
  );
}

function ReviewSection({
  resolvedWatch,
  confirmed,
  reviewAttributes,
  confirmOverwritePrice,
  onToggleOverwritePrice,
  onEdit,
  onBack,
}: {
  resolvedWatch: Watch | null;
  confirmed: ConfirmedWatchDetails | null;
  reviewAttributes: WatchIdentificationAttributes | null;
  confirmOverwritePrice: boolean;
  onToggleOverwritePrice: (v: boolean) => void;
  onEdit: () => void;
  onBack: () => void;
}) {
  return (
    <View style={styles.reviewCard}>
      <View style={styles.attributesHeader}>
        <Text style={styles.sectionTitle}>Review before adding</Text>
        <Pressable onPress={onBack} hitSlop={8}>
          <Text style={styles.refineLinkText}>Back</Text>
        </Pressable>
      </View>

      {resolvedWatch ? (
        <>
          <Text style={styles.sectionSub}>
            This matches an existing catalog watch — your photo will be added to it instead of
            creating a duplicate.
          </Text>
          <MatchRow watch={resolvedWatch} exact onSelect={onEdit} showEditHint />
          <PriceConflictNotice
            existingWatch={resolvedWatch}
            confirmed={confirmed}
            confirmOverwrite={confirmOverwritePrice}
            onToggleOverwrite={onToggleOverwritePrice}
          />
        </>
      ) : confirmed ? (
        <>
          <Text style={styles.sectionSub}>
            No existing catalog watch matched — this will be added as a new one with the details
            below.
          </Text>
          <View style={styles.attributeGrid}>
            <View style={styles.attributeItem}>
              <Text style={styles.attributeLabel}>Brand</Text>
              <Text style={styles.attributeValue}>{confirmed.brand}</Text>
            </View>
            {confirmed.collection ? (
              <View style={styles.attributeItem}>
                <Text style={styles.attributeLabel}>Collection</Text>
                <Text style={styles.attributeValue}>{confirmed.collection}</Text>
              </View>
            ) : null}
            <View style={styles.attributeItem}>
              <Text style={styles.attributeLabel}>Model</Text>
              <Text style={styles.attributeValue}>{confirmed.model}</Text>
            </View>
            {confirmed.reference ? (
              <View style={styles.attributeItem}>
                <Text style={styles.attributeLabel}>Reference</Text>
                <Text style={styles.attributeValue}>{confirmed.reference}</Text>
              </View>
            ) : null}
            {REVIEW_SPEC_LABELS.filter(({ key }) => {
              const v = reviewAttributes?.[key];
              return typeof v === 'number' || (typeof v === 'string' && v.trim().length > 0);
            }).map(({ key, label }) => (
              <View key={key} style={styles.attributeItem}>
                <Text style={styles.attributeLabel}>{label}</Text>
                <Text style={styles.attributeValue}>
                  {key === 'diameter' ? `${reviewAttributes?.[key]} mm` : String(reviewAttributes?.[key])}
                </Text>
              </View>
            ))}
          </View>

          {confirmed.priceUsd != null ? (
            <View style={styles.estimatePill}>
              <Ionicons name="pricetag-outline" size={12} color={colors.goldMuted} />
              <Text style={styles.estimatePillText}>
                Your price: {formatPrice(confirmed.priceUsd, confirmed.currency)}
              </Text>
            </View>
          ) : null}

          <Pressable onPress={onEdit} style={({ pressed }) => [styles.refineLink, pressed && styles.pressed]}>
            <Text style={styles.refineLinkText}>Edit these details</Text>
          </Pressable>
        </>
      ) : null}
    </View>
  );
}

/**
 * Shown only when the review screen resolved to an EXISTING catalog watch
 * AND the user typed a price into the correction form — i.e. exactly the
 * case where a price write is actually on the table. Matching an existing
 * watch by itself (no correction, or a correction with no price) renders
 * nothing here and addToCatalog() never touches the watch's price.
 */
function PriceConflictNotice({
  existingWatch,
  confirmed,
  confirmOverwrite,
  onToggleOverwrite,
}: {
  existingWatch: Watch;
  confirmed: ConfirmedWatchDetails | null;
  confirmOverwrite: boolean;
  onToggleOverwrite: (v: boolean) => void;
}) {
  if (!confirmed || confirmed.priceUsd == null) return null;

  const hasExistingPrice = existingWatch.price.marketPriceUsd > 0;
  const yourPrice = formatPrice(confirmed.priceUsd, confirmed.currency);

  if (!hasExistingPrice) {
    return (
      <View style={styles.priceNotice}>
        <Ionicons name="pricetag-outline" size={13} color={colors.goldMuted} />
        <Text style={styles.priceNoticeText}>
          This watch has no catalog value yet — your price ({yourPrice}) will be saved as its
          market value.
        </Text>
      </View>
    );
  }

  const existingPrice = formatPrice(
    existingWatch.price.msrp && existingWatch.price.msrp > 0
      ? existingWatch.price.msrp
      : existingWatch.price.marketPriceUsd,
    existingWatch.price.currency,
  );

  return (
    <View style={styles.priceConflict}>
      <Text style={styles.priceConflictRow}>Current catalog value: {existingPrice}</Text>
      <Text style={styles.priceConflictRow}>Your price: {yourPrice}</Text>
      <Pressable
        onPress={() => onToggleOverwrite(!confirmOverwrite)}
        style={({ pressed }) => [styles.overwriteRow, pressed && styles.pressed]}
      >
        <Ionicons
          name={confirmOverwrite ? 'checkbox' : 'square-outline'}
          size={18}
          color={confirmOverwrite ? colors.gold : colors.textMuted}
        />
        <Text style={styles.overwriteText}>Update catalog value to {yourPrice}</Text>
      </Pressable>
    </View>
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

      <Text style={styles.aiDisclaimer}>
        AI results and estimated prices may be inaccurate — check "Not quite right? Correct
        details" below if anything looks off.
      </Text>

      {typeof attributes.estimatedPriceUsd === 'number' && attributes.estimatedPriceUsd > 0 ? (
        <View style={styles.estimatePill}>
          <Ionicons name="pricetag-outline" size={12} color={colors.goldMuted} />
          <Text style={styles.estimatePillText}>
            Est. value {formatUsd(attributes.estimatedPriceUsd)}
          </Text>
        </View>
      ) : null}

      {visible.length > 0 ? (
        <View style={styles.attributeGrid}>
          {visible.map(({ key, label }) => (
            <View key={key} style={styles.attributeItem}>
              <Text style={styles.attributeLabel}>{label}</Text>
              <Text style={styles.attributeValue}>
                {typeof attributes[key] === 'number'
                  ? key === 'diameter'
                    ? `${attributes[key]} mm`
                    : String(attributes[key])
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
  exact,
  showEditHint,
}: {
  watch: Watch;
  onSelect: () => void;
  exact: boolean;
  showEditHint?: boolean;
}) {
  const imageUri = watch.community.communityPhotoUrl;
  const price = watch.price.msrp ?? watch.price.marketPriceUsd;

  return (
    <Pressable
      onPress={onSelect}
      style={({ pressed }) => [styles.matchRow, pressed && styles.pressed]}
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
        {!exact ? <Text style={styles.possibleTag}>Possible match — tap to select</Text> : null}
      </View>
      <Ionicons
        name={showEditHint ? 'chevron-forward' : exact ? 'checkmark-circle' : 'add-circle'}
        size={22}
        color={colors.gold}
      />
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
  attributesCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.md,
    ...shadows.sm,
  },
  reviewCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.goldBorder,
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
  aiDisclaimer: { ...typography.caption, color: colors.textMuted, lineHeight: 18 },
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
  refineLink: { paddingVertical: spacing.xs, paddingHorizontal: 2 },
  refineLinkText: { ...typography.caption, color: colors.goldMuted, textDecorationLine: 'underline' },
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
  possibleTag: { ...typography.caption, color: colors.goldMuted, marginTop: 2 },
  estimatePill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: spacing.sm,
    paddingVertical: 5,
    borderRadius: radius.pill,
    backgroundColor: colors.goldWash,
    borderWidth: 1,
    borderColor: colors.goldBorder,
  },
  estimatePillText: {
    fontFamily: 'Montserrat_600SemiBold',
    fontSize: 11,
    color: colors.goldMuted,
    letterSpacing: 0.4,
  },
  priceNotice: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.xs,
    backgroundColor: colors.goldWash,
    borderWidth: 1,
    borderColor: colors.goldBorder,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  priceNoticeText: { ...typography.caption, color: colors.textSecondary, flex: 1, lineHeight: 18 },
  priceConflict: {
    backgroundColor: colors.bgElevated,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: 4,
  },
  priceConflictRow: { ...typography.caption, color: colors.textSecondary },
  overwriteRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  overwriteText: { ...typography.caption, color: colors.textPrimary, flex: 1 },
  resultActions: { gap: spacing.sm },
  resetLink: { alignSelf: 'center', paddingVertical: spacing.sm },
  resetText: { ...typography.caption, color: colors.textMuted },
  pressed: { opacity: 0.75 },
});
