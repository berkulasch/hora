import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import { Icon } from '@/components/Icon';
import { PrimaryButton } from '@/components/PrimaryButton';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Card } from '@/components/ui/Card';
import { FadeInView } from '@/components/ui/FadeInView';
import { PressableScale } from '@/components/ui/PressableScale';
import { watchCardTitle } from '@/components/WatchCard';
import { WatchDetailsEditor, WatchDetailsFormValues } from '@/components/WatchDetailsEditor';
import { ConfidenceRing, CornerFrame, ScanOverlay, Viewfinder } from '@/features/add/ScanVisuals';
import { useAuth } from '@/hooks/useAuth';
import { useWatchIdentification } from '@/hooks/useWatchIdentification';
import { haptics } from '@/lib/haptics';
import { colors, fonts, radius, shadows, spacing, springs, typography } from '@/theme';
import { ConfirmedWatchDetails, Watch, WatchIdentificationAttributes } from '@/types';
import { formatPrice, formatUsd } from '@/utils/format';

const SPEC_LABELS: { key: keyof WatchIdentificationAttributes; label: string }[] = [
  { key: 'movementType', label: 'Movement' },
  { key: 'diameter', label: 'Diameter' },
  { key: 'dialColor', label: 'Dial' },
  { key: 'caseMaterial', label: 'Case' },
  { key: 'bezelType', label: 'Bezel' },
];

function hasValue(v: unknown): boolean {
  return typeof v === 'number' || (typeof v === 'string' && v.trim().length > 0);
}

function formatAttr(key: keyof WatchIdentificationAttributes, v: unknown): string {
  return key === 'diameter' && typeof v === 'number' ? `${v} mm` : String(v);
}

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

  // Celebrate (or commiserate) the moment the AI answers.
  const lastPhase = useRef(phase);
  useEffect(() => {
    if (lastPhase.current === 'identifying' && phase === 'results') {
      if (result?.attributes?.brand) haptics.success();
      else haptics.warning();
    }
    if (error && lastPhase.current === 'identifying') haptics.error();
    lastPhase.current = phase;
  }, [phase, error, result]);

  async function handleAddToCatalog(shareToCommunity: boolean) {
    setPendingAction(shareToCommunity ? 'share' : 'add');
    try {
      const watch = await addToCatalog(shareToCommunity);
      if (!watch) return;
      haptics.success();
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
  const showResults = phase !== 'reviewing' && phase !== 'enriching';

  return (
    <Screen padded={false}>
      <ScreenHeader
        eyebrow="Identify"
        title="Add by Photo"
        onBack={() => router.back()}
      />

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* ── Photo stage ── */}
        <View style={[styles.stage, shadows.lg]}>
          {photoUri ? (
            <Animated.View entering={FadeIn.duration(400)} style={StyleSheet.absoluteFill}>
              <Image source={photoUri} style={StyleSheet.absoluteFill} contentFit="cover" transition={300} />
              {phase === 'identifying' || phase === 'enriching' ? (
                <ScanOverlay mode={phase} />
              ) : (
                <CornerFrame inset={18} size={28} color="rgba(242,238,230,0.5)" />
              )}
            </Animated.View>
          ) : (
            <PressableScale
              onPress={showPhotoPicker}
              disabled={isBusy}
              scaleTo={0.985}
              style={StyleSheet.absoluteFill}
              accessibilityRole="button"
              accessibilityLabel="Add a photo of your watch"
            >
              <Viewfinder />
            </PressableScale>
          )}
        </View>

        {photoUri && showResults ? (
          <View style={styles.photoActions}>
            <PressableScale onPress={() => choosePhoto('camera')} disabled={isBusy} style={styles.ghostAction}>
              <Icon name="camera-outline" size={15} color={colors.goldLight} />
              <Text style={styles.ghostActionText}>Retake</Text>
            </PressableScale>
            <View style={styles.actionDivider} />
            <PressableScale onPress={() => choosePhoto('library')} disabled={isBusy} style={styles.ghostAction}>
              <Icon name="images-outline" size={15} color={colors.goldLight} />
              <Text style={styles.ghostActionText}>Choose another</Text>
            </PressableScale>
          </View>
        ) : null}

        {!photoUri ? (
          <FadeInView index={1} style={styles.captureRow}>
            <PrimaryButton
              label="Take photo"
              icon={<Icon name="camera-outline" size={18} color={colors.textInverse} />}
              onPress={() => choosePhoto('camera')}
              style={{ flex: 1 }}
            />
            <PrimaryButton
              label="Library"
              variant="secondary"
              icon={<Icon name="images-outline" size={17} color={colors.textPrimary} />}
              onPress={() => choosePhoto('library')}
              style={{ flex: 0.8 }}
            />
          </FadeInView>
        ) : null}

        {phase === 'idle' && !photoUri ? (
          <FadeInView index={2}>
            <View style={styles.steps}>
              {[
                { n: 'I', t: 'Photograph', d: 'A clear, well-lit shot of the dial.' },
                { n: 'II', t: 'Identify', d: 'We read the brand, model and reference.' },
                { n: 'III', t: 'Shelve', d: 'Add it to your shelf in one tap.' },
              ].map((s) => (
                <View key={s.n} style={styles.step}>
                  <Text style={styles.stepNum}>{s.n}</Text>
                  <Text style={styles.stepTitle}>{s.t}</Text>
                  <Text style={styles.stepDesc}>{s.d}</Text>
                </View>
              ))}
            </View>
          </FadeInView>
        ) : null}

        {error ? (
          <Animated.View entering={FadeInDown.springify().damping(springs.gentle.damping)}>
            <Card style={styles.errorCard}>
              <View style={styles.errorRow}>
                <Icon name="alert-circle-outline" size={20} color={colors.danger} />
                <View style={{ flex: 1, gap: 4 }}>
                  <Text style={styles.errorTitle}>We couldn’t identify it</Text>
                  <Text style={styles.errorBody}>{error}</Text>
                </View>
              </View>
              <PrimaryButton label="Try again" variant="secondary" size="sm" onPress={retryIdentification} style={styles.retryBtn} />
            </Card>
          </Animated.View>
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

        {showResults && result?.attributes ? (
          <IdentityCard attributes={result.attributes} />
        ) : null}

        {showResults && result?.attributes && !error ? (
          <PressableScale onPress={() => setEditorOpen(true)} disabled={isBusy} style={styles.refineLink}>
            <Icon name="create-outline" size={13} color={colors.goldMuted} />
            <Text style={styles.refineLinkText}>Not quite right? Correct the details</Text>
          </PressableScale>
        ) : null}

        {/* Catalog Matches — only ever the *same exact watch*, never a visually
            similar one. Purely informational: "Add to Shelf" below already
            resolves to this exact record instead of creating a duplicate. */}
        {showResults && result && result.matches.length > 0 ? (
          <View style={styles.matches}>
            <SectionTitle eyebrow="In the catalogue" title="We know this one" sub="This exact watch is already on WristShelf." />
            {result.matches.map((watch, i) => (
              <FadeInView key={watch.id} index={i}>
                <MatchRow watch={watch} exact onSelect={() => selectMatch(watch)} />
              </FadeInView>
            ))}
          </View>
        ) : null}

        {/* Possible matches — same-brand-ish suggestions that are NOT proven
            to be the same watch. Never auto-applied; tapping one is the
            explicit selection the product spec requires. */}
        {showResults && result && result.matches.length === 0 && result.possibleMatches.length > 0 ? (
          <View style={styles.matches}>
            <SectionTitle
              eyebrow="Similar references"
              title="Possible matches"
              sub="Not confirmed as the same watch. Tap one only if it’s really yours."
            />
            {result.possibleMatches.map((watch, i) => (
              <FadeInView key={watch.id} index={i}>
                <MatchRow watch={watch} exact={false} onSelect={() => selectMatch(watch)} />
              </FadeInView>
            ))}
          </View>
        ) : null}

        {phase === 'results' && result && !error ? (
          <FadeInView index={2} style={styles.resultActions}>
            {result.matches.length > 0 ? (
              <>
                <PrimaryButton
                  label="Add to Shelf"
                  onPress={() => handleAddToCatalog(false)}
                  loading={pendingAction === 'add'}
                  disabled={isBusy}
                />
                <PrimaryButton
                  label="Add & share with the community"
                  variant="secondary"
                  onPress={() => handleAddToCatalog(true)}
                  loading={pendingAction === 'share'}
                  disabled={isBusy}
                />
              </>
            ) : (
              // No confirmed exact match yet — never create a catalog watch
              // straight from uncertain AI data. Route through the
              // correction/review form first.
              <PrimaryButton label="Add as a new watch" onPress={() => setEditorOpen(true)} disabled={isBusy} />
            )}
            <PrimaryButton
              label="Explore watches"
              variant="ghost"
              onPress={() => router.push('/(tabs)/explore')}
              disabled={isBusy}
            />
          </FadeInView>
        ) : null}

        {phase === 'reviewing' ? (
          <View style={styles.resultActions}>
            <PrimaryButton
              label="Add to Shelf"
              onPress={() => handleAddToCatalog(false)}
              loading={pendingAction === 'add'}
              disabled={isBusy}
            />
            <PrimaryButton
              label="Add & share with the community"
              variant="secondary"
              onPress={() => handleAddToCatalog(true)}
              loading={pendingAction === 'share'}
              disabled={isBusy}
            />
          </View>
        ) : null}

        {photoUri && phase !== 'identifying' && phase !== 'enriching' ? (
          <PressableScale onPress={reset} style={styles.resetLink} accessibilityRole="button">
            <Text style={styles.resetText}>Start over</Text>
          </PressableScale>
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

function SectionTitle({ eyebrow, title, sub }: { eyebrow: string; title: string; sub?: string }) {
  return (
    <View style={{ marginBottom: spacing.sm }}>
      <Text style={styles.eyebrow}>{eyebrow}</Text>
      <Text style={styles.sectionTitle}>{title}</Text>
      {sub ? <Text style={styles.sectionSub}>{sub}</Text> : null}
    </View>
  );
}

function AttrGrid({ items }: { items: { label: string; value: string }[] }) {
  return (
    <View style={styles.attrGrid}>
      {items.map((it, i) => (
        <View key={it.label} style={[styles.attr, i % 2 === 1 && styles.attrRight]}>
          <Text style={styles.attrLabel}>{it.label}</Text>
          <Text style={styles.attrValue} numberOfLines={2}>
            {it.value}
          </Text>
        </View>
      ))}
    </View>
  );
}

/** The AI's answer, presented as a catalogue entry. */
function IdentityCard({ attributes }: { attributes: WatchIdentificationAttributes }) {
  const specs = SPEC_LABELS.filter(({ key }) => hasValue(attributes[key])).map(({ key, label }) => ({
    label,
    value: formatAttr(key, attributes[key]),
  }));
  if (hasValue(attributes.reference)) specs.unshift({ label: 'Reference', value: String(attributes.reference) });
  const complications = attributes.complications?.filter(Boolean) ?? [];
  const title = [attributes.collection, attributes.model].filter(hasValue).join(' ');

  return (
    <Animated.View entering={FadeInDown.springify().damping(springs.bouncy.damping).stiffness(springs.bouncy.stiffness)}>
      <Card highlighted>
        <View style={styles.idTop}>
          <View style={{ flex: 1 }}>
            <View style={styles.aiBadge}>
              <Icon name="sparkles" size={10} color={colors.gold} />
              <Text style={styles.aiBadgeText}>AI identification</Text>
            </View>
            <Text style={styles.idBrand}>{attributes.brand ?? 'Unknown maker'}</Text>
            <Text style={styles.idModel}>{title || 'Model not recognised'}</Text>
          </View>
          {attributes.confidence != null ? (
            <View style={{ alignItems: 'center', gap: 4 }}>
              <ConfidenceRing value={attributes.confidence} />
              <Text style={styles.ringLabel}>Confidence</Text>
            </View>
          ) : null}
        </View>

        {typeof attributes.estimatedPriceUsd === 'number' && attributes.estimatedPriceUsd > 0 ? (
          <View style={styles.estimate}>
            <Text style={styles.estimateLabel}>Estimated value</Text>
            <Text style={styles.estimateValue}>{formatUsd(attributes.estimatedPriceUsd)}</Text>
          </View>
        ) : null}

        {specs.length > 0 ? (
          <AttrGrid items={specs} />
        ) : (
          <Text style={styles.muted}>No further details could be read from this photo.</Text>
        )}

        {complications.length > 0 ? (
          <View style={styles.complications}>
            {complications.map((item) => (
              <View key={item} style={styles.complication}>
                <Text style={styles.complicationText}>{item}</Text>
              </View>
            ))}
          </View>
        ) : null}

        {attributes.notes ? <Text style={styles.notes}>“{attributes.notes}”</Text> : null}

        <Text style={styles.disclaimer}>
          AI results and estimated prices may be inaccurate — correct anything that looks off.
        </Text>
      </Card>
    </Animated.View>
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
    <Animated.View entering={FadeInDown.springify().damping(springs.gentle.damping)}>
      <Card highlighted>
        <View style={styles.reviewHeader}>
          <View style={{ flex: 1 }}>
            <Text style={styles.eyebrow}>Final check</Text>
            <Text style={styles.sectionTitle}>Review before adding</Text>
          </View>
          <PressableScale onPress={onBack} hitSlop={8} style={styles.backPill}>
            <Icon name="chevron-back" size={12} color={colors.goldLight} />
            <Text style={styles.backPillText}>Back</Text>
          </PressableScale>
        </View>

        {resolvedWatch ? (
          <>
            <Text style={styles.sectionSub}>
              We already know this watch — your photo joins it instead of creating a duplicate.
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
              A new reference for WristShelf — it will be added with the details below.
            </Text>
            <Text style={styles.idBrand}>{confirmed.brand}</Text>
            <Text style={[styles.idModel, { marginBottom: spacing.md }]}>
              {[confirmed.collection, confirmed.model].filter(Boolean).join(' ')}
            </Text>
            <AttrGrid
              items={[
                ...(confirmed.reference ? [{ label: 'Reference', value: confirmed.reference }] : []),
                ...SPEC_LABELS.filter(({ key }) => hasValue(reviewAttributes?.[key])).map(({ key, label }) => ({
                  label,
                  value: formatAttr(key, reviewAttributes?.[key]),
                })),
              ]}
            />
            {confirmed.priceUsd != null ? (
              <View style={styles.estimate}>
                <Text style={styles.estimateLabel}>Your price</Text>
                <Text style={styles.estimateValue}>{formatPrice(confirmed.priceUsd, confirmed.currency)}</Text>
              </View>
            ) : null}
            <PressableScale onPress={onEdit} style={styles.refineLink}>
              <Icon name="create-outline" size={13} color={colors.goldMuted} />
              <Text style={styles.refineLinkText}>Edit these details</Text>
            </PressableScale>
          </>
        ) : null}
      </Card>
    </Animated.View>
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
      <View style={styles.notice}>
        <Icon name="pricetag-outline" size={13} color={colors.goldMuted} />
        <Text style={styles.noticeText}>
          This watch has no known market value yet — your price ({yourPrice}) will be saved as its market value.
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
    <View style={styles.conflict}>
      <View style={styles.conflictRow}>
        <Text style={styles.conflictLabel}>Current market value</Text>
        <Text style={styles.conflictValue}>{existingPrice}</Text>
      </View>
      <View style={styles.conflictRow}>
        <Text style={styles.conflictLabel}>Your price</Text>
        <Text style={[styles.conflictValue, { color: colors.goldLight }]}>{yourPrice}</Text>
      </View>
      <PressableScale
        onPress={() => onToggleOverwrite(!confirmOverwrite)}
        haptic="select"
        style={styles.overwriteRow}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: confirmOverwrite }}
      >
        <View style={[styles.checkbox, confirmOverwrite && styles.checkboxOn]}>
          {confirmOverwrite ? <Icon name="checkmark" size={12} color={colors.textInverse} /> : null}
        </View>
        <Text style={styles.overwriteText}>Update market value to {yourPrice}</Text>
      </PressableScale>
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
    <PressableScale
      onPress={onSelect}
      scaleTo={0.98}
      style={[styles.matchRow, exact && styles.matchRowExact]}
      accessibilityRole="button"
      accessibilityLabel={`${watch.brand} ${watchCardTitle(watch)}`}
    >
      <View style={styles.matchImage}>
        {imageUri ? (
          <Image source={imageUri} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} />
        ) : (
          <Icon name="watch-outline" size={20} color={colors.textMuted} />
        )}
      </View>
      <View style={{ flex: 1, gap: 1 }}>
        <Text style={styles.matchBrand}>{watch.brand}</Text>
        <Text style={styles.matchModel} numberOfLines={2}>
          {watchCardTitle(watch)}
        </Text>
        <Text style={styles.matchRef}>
          {watch.reference}
          {price > 0 ? `  ·  ${formatUsd(price)}` : ''}
        </Text>
        {!exact ? <Text style={styles.possibleTag}>Tap to select if it’s yours</Text> : null}
      </View>
      <Icon
        name={showEditHint ? 'chevron-forward' : exact ? 'checkmark-circle' : 'add-circle-outline'}
        size={22}
        color={colors.gold}
      />
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xxxl * 2, gap: spacing.xl },

  stage: {
    width: '100%',
    aspectRatio: 0.9,
    borderRadius: radius.xxl,
    overflow: 'hidden',
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.hairlineGold,
  },
  photoActions: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginTop: -spacing.sm },
  ghostAction: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: spacing.sm, paddingHorizontal: spacing.lg },
  ghostActionText: { ...typography.label, color: colors.goldLight },
  actionDivider: { width: StyleSheet.hairlineWidth, height: 16, backgroundColor: colors.border },
  captureRow: { flexDirection: 'row', gap: spacing.sm, marginTop: -spacing.sm },

  steps: {
    flexDirection: 'row',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  step: { flex: 1, paddingVertical: spacing.lg, paddingRight: spacing.sm, gap: 4 },
  stepNum: { fontFamily: fonts.displayItalic, fontSize: 20, color: colors.gold },
  stepTitle: { ...typography.bodyStrong, color: colors.textPrimary },
  stepDesc: { ...typography.caption, fontSize: 12, color: colors.textMuted },

  errorCard: { borderColor: colors.danger },
  errorRow: { flexDirection: 'row', gap: spacing.md },
  errorTitle: { ...typography.bodyStrong, color: colors.textPrimary },
  errorBody: { ...typography.caption, color: colors.textSecondary },
  retryBtn: { alignSelf: 'flex-start', marginTop: spacing.lg },

  eyebrow: { ...typography.eyebrow, marginBottom: 4 },
  sectionTitle: { ...typography.title, color: colors.textPrimary },
  sectionSub: { ...typography.caption, color: colors.textMuted, marginTop: 4, marginBottom: spacing.sm },
  muted: { ...typography.caption, color: colors.textMuted },

  idTop: { flexDirection: 'row', gap: spacing.lg, alignItems: 'flex-start', marginBottom: spacing.lg },
  aiBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 4,
    paddingHorizontal: spacing.sm,
    height: 22,
    borderRadius: radius.pill,
    backgroundColor: colors.goldWash,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.goldBorder,
    marginBottom: spacing.md,
  },
  aiBadgeText: { ...typography.micro, fontSize: 9, color: colors.goldLight },
  idBrand: { ...typography.eyebrow, marginBottom: 4 },
  idModel: { fontFamily: fonts.displaySemiBold, fontSize: 30, lineHeight: 33, color: colors.textPrimary },
  ringLabel: { ...typography.micro, fontSize: 8, color: colors.textMuted },

  estimate: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    paddingVertical: spacing.md,
    marginBottom: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairlineGold,
  },
  estimateLabel: { ...typography.micro, color: colors.textMuted },
  estimateValue: { fontFamily: fonts.displaySemiBold, fontSize: 26, color: colors.goldLight, fontVariant: ['tabular-nums'] },

  attrGrid: { flexDirection: 'row', flexWrap: 'wrap', borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  attr: {
    width: '50%',
    paddingVertical: spacing.md,
    paddingRight: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    gap: 3,
  },
  attrRight: { paddingLeft: spacing.md, paddingRight: 0, borderLeftWidth: StyleSheet.hairlineWidth },
  attrLabel: { ...typography.micro, fontSize: 9, color: colors.textMuted },
  attrValue: { fontFamily: fonts.displaySemiBold, fontSize: 17, lineHeight: 21, color: colors.textPrimary },

  complications: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, marginTop: spacing.md },
  complication: {
    paddingHorizontal: spacing.sm + 2,
    height: 26,
    justifyContent: 'center',
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.goldBorder,
  },
  complicationText: { ...typography.caption, fontSize: 12, color: colors.goldLight, textTransform: 'capitalize' },
  notes: { fontFamily: fonts.displayItalic, fontSize: 17, lineHeight: 23, color: colors.textSecondary, marginTop: spacing.lg },
  disclaimer: { ...typography.caption, fontSize: 11, color: colors.textMuted, marginTop: spacing.lg },

  refineLink: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'center', paddingVertical: spacing.xs, marginTop: -spacing.sm },
  refineLinkText: { ...typography.caption, color: colors.goldMuted },

  matches: { gap: spacing.sm },
  matchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    padding: spacing.md,
  },
  matchRowExact: { borderColor: colors.goldBorder },
  matchImage: {
    width: 64,
    height: 64,
    borderRadius: radius.md,
    overflow: 'hidden',
    backgroundColor: colors.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  matchBrand: { ...typography.eyebrow, fontSize: 10, letterSpacing: 1.6 },
  matchModel: { fontFamily: fonts.displaySemiBold, fontSize: 19, lineHeight: 22, color: colors.textPrimary },
  matchRef: { ...typography.caption, fontSize: 12, color: colors.textMuted, fontVariant: ['tabular-nums'] },
  possibleTag: { ...typography.caption, fontSize: 12, color: colors.goldMuted, marginTop: 2 },

  reviewHeader: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: spacing.xs },
  backPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    height: 28,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.goldBorder,
  },
  backPillText: { ...typography.micro, fontSize: 10, color: colors.goldLight },

  notice: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.md,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.goldWash,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.hairlineGold,
  },
  noticeText: { ...typography.caption, color: colors.textSecondary, flex: 1 },
  conflict: {
    marginTop: spacing.md,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.bgElevated,
    gap: spacing.sm,
  },
  conflictRow: { flexDirection: 'row', justifyContent: 'space-between' },
  conflictLabel: { ...typography.caption, color: colors.textMuted },
  conflictValue: { ...typography.captionStrong, color: colors.textPrimary, fontVariant: ['tabular-nums'] },
  overwriteRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.xs },
  checkbox: {
    width: 20,
    height: 20,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxOn: { backgroundColor: colors.gold, borderColor: colors.gold },
  overwriteText: { ...typography.caption, color: colors.textPrimary, flex: 1 },

  resultActions: { gap: spacing.sm },
  resetLink: { alignSelf: 'center', paddingVertical: spacing.sm },
  resetText: { ...typography.label, color: colors.textMuted },
});
