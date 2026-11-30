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
import { ConfidenceRing, CornerFrame, ScanOverlay, Viewfinder } from '@/features/add/ScanVisuals';
import { useAuth } from '@/hooks/useAuth';
import { useWatchIdentification } from '@/hooks/useWatchIdentification';
import { haptics } from '@/lib/haptics';
import { colors, fonts, radius, shadows, spacing, springs, typography } from '@/theme';
import { canSubmitToCatalog } from '@/services/watchVision';
import { Watch, WatchIdentificationAttributes } from '@/types';
import { formatUsd } from '@/utils/format';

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

export default function AddWatchScreen() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const { phase, photoUri, result, error, reset, choosePhoto, retryIdentification, addToCatalog } =
    useWatchIdentification(user?.uid);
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

  const isBusy = phase === 'identifying' || phase === 'picking' || phase === 'submitting';
  // The AI answer is final — it can be added only if it named a brand and
  // model, or matched a watch already in the catalogue.
  const canAdd = Boolean(result && (result.matches.length > 0 || canSubmitToCatalog(result.attributes)));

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
              {phase === 'identifying' ? (
                <ScanOverlay mode="identifying" />
              ) : (
                <CornerFrame inset={18} size={28} color="rgba(242,238,230,0.5)" />
              )}
            </Animated.View>
          ) : (
            <PressableScale
              onPress={choosePhoto}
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

        {photoUri ? (
          <View style={styles.photoActions}>
            <PressableScale onPress={choosePhoto} disabled={isBusy} style={styles.ghostAction}>
              <Icon name="camera-outline" size={15} color={colors.goldLight} />
              <Text style={styles.ghostActionText}>Retake</Text>
            </PressableScale>
          </View>
        ) : null}

        {!photoUri ? (
          <FadeInView index={1} style={styles.captureRow}>
            <PrimaryButton
              label="Take photo"
              icon={<Icon name="camera-outline" size={18} color={colors.textInverse} />}
              onPress={choosePhoto}
              style={{ flex: 1 }}
            />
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

        {result?.attributes ? <IdentityCard attributes={result.attributes} /> : null}

        {/* Catalog Matches — only ever the *same exact watch*, never a visually
            similar one. Purely informational: "Add to Shelf" below already
            resolves to this exact record instead of creating a duplicate. */}
        {result && result.matches.length > 0 ? (
          <View style={styles.matches}>
            <SectionTitle eyebrow="In the catalogue" title="We know this one" sub="This exact watch is already on Hora." />
            {result.matches.map((watch, i) => (
              <FadeInView key={watch.id} index={i}>
                <MatchRow watch={watch} />
              </FadeInView>
            ))}
          </View>
        ) : null}

        {(phase === 'results' || phase === 'submitting') && result && !error ? (
          <FadeInView index={2} style={styles.resultActions}>
            {canAdd ? (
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
              <Text style={styles.cantAdd}>
                We couldn’t read the brand and model from this photo. Retake it with the dial clearly visible.
              </Text>
            )}
            <PrimaryButton
              label="Explore watches"
              variant="ghost"
              onPress={() => router.push('/(tabs)/explore')}
              disabled={isBusy}
            />
          </FadeInView>
        ) : null}

        {photoUri && phase !== 'identifying' ? (
          <PressableScale onPress={reset} style={styles.resetLink} accessibilityRole="button">
            <Text style={styles.resetText}>Start over</Text>
          </PressableScale>
        ) : null}
      </ScrollView>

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
          AI results and estimated prices may be inaccurate.
        </Text>
      </Card>
    </Animated.View>
  );
}

/** The catalogue watch this photo will be added to — informational only. */
function MatchRow({ watch }: { watch: Watch }) {
  const imageUri = watch.community.communityPhotoUrl;
  const price = watch.price.msrp ?? watch.price.marketPriceUsd;

  return (
    <View
      style={[styles.matchRow, styles.matchRowExact]}
      accessible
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
      </View>
      <Icon name="checkmark-circle" size={22} color={colors.gold} />
    </View>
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
  captureRow: { flexDirection: 'row', gap: spacing.sm, marginTop: -spacing.sm },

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

  resultActions: { gap: spacing.sm },
  cantAdd: { ...typography.caption, color: colors.textSecondary, textAlign: 'center' },
  resetLink: { alignSelf: 'center', paddingVertical: spacing.sm },
  resetText: { ...typography.label, color: colors.textMuted },
});
