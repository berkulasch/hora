import { Image } from 'expo-image';
import { useEffect } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSpring,
} from 'react-native-reanimated';
import { Icon, IconName } from '@/components/Icon';
import { Aperture } from '@/components/Aperture';
import { AnimatedNumber } from '@/components/ui/AnimatedNumber';
import { Avatar } from '@/components/ui/Avatar';
import { Card } from '@/components/ui/Card';
import { FadeInView } from '@/components/ui/FadeInView';
import { PressableScale } from '@/components/ui/PressableScale';
import { colors, fonts, radius, spacing, springs, typography } from '@/theme';
import { CommunityPhoto, Review, Watch } from '@/types';
import { STAT_ICONS } from '@/components/watch/WatchStats';
import { formatRating } from '@/utils/format';

// ─── Section header ───────────────────────────────────────────────────────────

export function SectionHeader({ title, count }: { title: string; count?: number }) {
  return (
    <View style={styles.sectionHeader}>
      <View style={{ flex: 1 }}>
        <Text style={styles.sectionTitle}>{title}</Text>
      </View>
      {count != null && count > 0 ? <Text style={styles.sectionCount}>{count}</Text> : null}
    </View>
  );
}

// ─── Inline empty state ───────────────────────────────────────────────────────

export function InlineEmpty({
  icon,
  title,
  subtitle,
  actionLabel,
  onAction,
}: {
  icon: IconName;
  title: string;
  subtitle: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <Card style={styles.inlineEmpty}>
      <View style={styles.inlineEmptyRow}>
        <View style={styles.inlineEmptyIcon}>
          <Icon name={icon} size={18} color={colors.goldMuted} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={styles.inlineEmptyTitle}>{title}</Text>
          <Text style={styles.inlineEmptySubtitle}>{subtitle}</Text>
        </View>
      </View>
      {actionLabel && onAction ? (
        <PressableScale onPress={onAction} style={styles.linkBtn} accessibilityRole="button">
          <Text style={styles.linkBtnText}>{actionLabel}</Text>
          <Icon name="chevron-forward" size={13} color={colors.gold} />
        </PressableScale>
      ) : null}
    </Card>
  );
}

// ─── Stats ────────────────────────────────────────────────────────────────────

export function StatsRow({ community }: { community: Watch['community'] }) {
  // Same icon-and-number language as the cards, and always the same four
  // stats: an unrated watch shows 0 for its rating rather than dropping it.
  const items: { key: string; icon: IconName; label: string; value: number; decimals?: number; empty?: boolean }[] = [
    {
      key: 'rating',
      icon: STAT_ICONS.rating,
      label: 'Rating',
      value: community.ratingAverage,
      decimals: 1,
      empty: community.ratingCount === 0,
    },
    { key: 'wish', icon: STAT_ICONS.wishlists, label: 'Wishlists', value: community.wishlistCount },
    { key: 'own', icon: STAT_ICONS.owners, label: 'Owners', value: community.collectorsCount },
    { key: 'rev', icon: STAT_ICONS.reviews, label: 'Reviews', value: community.reviewCount },
  ];
  return (
    <View style={styles.stats}>
      {items.map((it, i) => (
        <View key={it.key} style={[styles.stat, i > 0 && styles.statDivided]}>
          <View style={styles.statTop}>
            <Icon name={it.icon} size={14} color={colors.gold} />
            <AnimatedNumber
              value={it.empty ? 0 : it.value}
              format={(n) => (it.decimals ? formatRating(n) : Math.round(n).toLocaleString())}
              style={styles.statValue}
            />
          </View>
          <Text style={styles.statLabel}>{it.label}</Text>
        </View>
      ))}
    </View>
  );
}

// ─── Action tiles ─────────────────────────────────────────────────────────────

export function ActionTile({
  label,
  icon,
  active = false,
  loading = false,
  onPress,
}: {
  label: string;
  icon: IconName;
  active?: boolean;
  loading?: boolean;
  onPress: () => void;
}) {
  return (
    <PressableScale
      onPress={onPress}
      disabled={loading}
      scaleTo={0.95}
      style={[styles.tile, active && styles.tileActive]}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      {loading ? (
        <Aperture size={18} motion="loading" />
      ) : (
        <Icon name={icon} size={20} color={active ? colors.gold : colors.textSecondary} />
      )}
      <Text style={[styles.tileLabel, active && styles.tileLabelActive]} numberOfLines={1}>
        {label}
      </Text>
    </PressableScale>
  );
}

// ─── Ownership notice ─────────────────────────────────────────────────────────

export function OwnershipNotice() {
  return (
    <View style={styles.notice}>
      <Icon name="lock-closed-outline" size={14} color={colors.goldMuted} style={{ marginTop: 2 }} />
      <Text style={styles.noticeText}>
        <Text style={styles.noticeStrong}>Owners only. </Text>
        Add this watch to your shelf to upload photos, rate and review it.
      </Text>
    </View>
  );
}

// ─── Community photos ─────────────────────────────────────────────────────────

/** Read-only: community photos only ever come from owners who scanned this
 *  exact watch in the Add by Photo flow — there is no upload from here. */
export function CommunityPhotosStrip({
  photos,
  selectedPhotoId,
  onSelectPhoto,
  onLongPressPhoto,
}: {
  photos: CommunityPhoto[];
  selectedPhotoId?: string;
  onSelectPhoto: (photo: CommunityPhoto) => void;
  /** Long-press: send this picture to a room. */
  onLongPressPhoto?: (photo: CommunityPhoto) => void;
}) {
  if (photos.length === 0) {
    return (
      <InlineEmpty
        icon="camera-outline"
        title="No community photos yet"
        subtitle="Photos from other owners of this watch will appear here."
      />
    );
  }

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.gallery}
      style={styles.galleryBleed}
      decelerationRate="fast"
      snapToInterval={PHOTO_W + spacing.md}
    >
      {photos.map((photo, i) => (
        <FadeInView key={photo.id} index={i} variant="fade">
          <PressableScale
            onPress={() => onSelectPhoto(photo)}
            onLongPress={onLongPressPhoto ? () => onLongPressPhoto(photo) : undefined}
            scaleTo={0.96} style={styles.photo} accessibilityRole="imagebutton">
            <Image source={photo.imageUrl} style={StyleSheet.absoluteFill} contentFit="cover" transition={250} />
            {photo.id === selectedPhotoId ? (
              <View style={styles.coverBadge}>
                <Icon name="checkmark-circle" size={12} color={colors.textInverse} />
                <Text style={styles.coverBadgeText}>Cover</Text>
              </View>
            ) : null}
          </PressableScale>
        </FadeInView>
      ))}
    </ScrollView>
  );
}

const PHOTO_W = 132;

// ─── Ratings ──────────────────────────────────────────────────────────────────

const BAR_MAX = 56;

function RatingBar({ ratio, dominant, index }: { ratio: number; dominant: boolean; index: number }) {
  const reducedMotion = useReducedMotion();
  const target = ratio > 0 ? Math.max(6, ratio * BAR_MAX) : 3;
  const h = useSharedValue(reducedMotion ? target : 3);

  useEffect(() => {
    h.set(reducedMotion ? target : withDelay(120 + index * 35, withSpring(target, springs.gentle)));
  }, [target, index, reducedMotion, h]);

  const style = useAnimatedStyle(() => ({ height: h.get() }));
  return (
    <Animated.View
      style={[
        styles.bar,
        ratio > 0 ? (dominant ? styles.barDominant : styles.barFilled) : styles.barEmpty,
        style,
      ]}
    />
  );
}

const SCORES = Array.from({ length: 11 }, (_, n) => n);

/**
 * Your score, set in place: eleven cells, 0 to 10. A tap saves at once; tapping
 * your current score again takes it back. Cells up to your score are washed
 * gold so the choice reads as an amount, not just a pick.
 */
function ScorePicker({
  value,
  busy,
  onSelect,
  onClear,
}: {
  value: number | null;
  busy: boolean;
  onSelect: (n: number) => void;
  onClear: () => void;
}) {
  return (
    <View style={[styles.picker, busy && { opacity: 0.6 }]}>
      <View style={styles.pickerHead}>
        <Text style={styles.pickerLabel}>{value != null ? 'Your score' : 'Tap to rate'}</Text>
        {value != null ? (
          <Text style={styles.pickerValue}>
            {value}
            <Text style={styles.pickerOf}> / 10</Text>
          </Text>
        ) : null}
      </View>
      <View style={styles.scale} accessibilityRole="radiogroup">
        {SCORES.map((n) => {
          const active = value === n;
          const filled = value != null && n <= value;
          return (
            <PressableScale
              key={n}
              onPress={() => (active ? onClear() : onSelect(n))}
              disabled={busy}
              haptic="select"
              scaleTo={0.88}
              hitSlop={{ top: 8, bottom: 8 }}
              accessibilityRole="radio"
              accessibilityLabel={active ? `${n} out of 10, your score. Tap to remove` : `${n} out of 10`}
              accessibilityState={{ selected: active, disabled: busy }}
              style={[styles.cell, filled && styles.cellFilled, active && styles.cellActive]}
            >
              <Text style={[styles.cellText, filled && styles.cellTextFilled, active && styles.cellTextActive]}>{n}</Text>
            </PressableScale>
          );
        })}
      </View>
    </View>
  );
}

export function RatingsPanel({
  community,
  canContribute,
  myRating,
  busy,
  onRate,
  onClear,
}: {
  community: Watch['community'];
  canContribute: boolean;
  myRating: number | null;
  busy: boolean;
  onRate: (n: number) => void;
  onClear: () => void;
}) {
  const total = community.ratingCount;
  const picker = canContribute ? (
    <ScorePicker value={myRating} busy={busy} onSelect={onRate} onClear={onClear} />
  ) : null;

  if (total === 0) {
    return (
      <View style={{ gap: spacing.lg }}>
        {picker}
        {canContribute ? null : (
          <InlineEmpty icon="star-outline" title="No ratings yet" subtitle="Add this watch to your shelf to rate it." />
        )}
      </View>
    );
  }

  const dist = community.ratingDistribution;
  const counts = Array.from({ length: 11 }, (_, k) => dist[String(k) as keyof typeof dist] ?? 0);
  const maxCount = Math.max(1, ...counts);

  return (
    <View style={{ gap: spacing.lg }}>
      {picker}
      <Card>
        <View style={styles.ratingTop}>
          <View style={styles.ratingHeadline}>
            <AnimatedNumber value={community.ratingAverage} format={formatRating} style={styles.ratingAvg} />
            <Text style={styles.ratingScale}>/ 10</Text>
          </View>
          <Text style={styles.ratingCount}>
            {total} rating{total !== 1 ? 's' : ''}
          </Text>
        </View>

        <View style={styles.bars}>
          {counts.map((c, i) => (
            <View key={i} style={styles.barCol}>
              <RatingBar ratio={c / maxCount} dominant={c === maxCount && c > 0} index={i} />
              <Text style={styles.barLabel}>{i}</Text>
            </View>
          ))}
        </View>
      </Card>
    </View>
  );
}

// ─── Specifications ───────────────────────────────────────────────────────────

/** Spec text without parentheses: "plating (two-tone)" reads "plating, two-tone". */
function plainSpec(value: string): string {
  return value
    .replace(/\s*[([]\s*([^)\]]*?)\s*[)\]]/g, (_, inner: string) => (inner ? `, ${inner}` : ''))
    .replace(/,\s*,/g, ',')
    .replace(/^,\s*/, '')
    .trim();
}

export function SpecsGrid({ watch }: { watch: Watch }) {
  const s = watch.specifications;
  const specs: { label: string; value: string }[] = [];
  if (s.movementType) specs.push({ label: 'Movement', value: s.movementType });
  if (s.caliber) specs.push({ label: 'Caliber', value: s.caliber });
  if (s.diameter) specs.push({ label: 'Case size', value: `${s.diameter} mm` });
  if (s.caseMaterial) specs.push({ label: 'Case', value: s.caseMaterial });
  if (s.crystal) specs.push({ label: 'Crystal', value: s.crystal });
  if (s.dialColor) specs.push({ label: 'Dial', value: s.dialColor });
  if (s.bracelet) specs.push({ label: 'Bracelet', value: s.bracelet });
  if (s.waterResistance) specs.push({ label: 'Water resistance', value: `${s.waterResistance} m` });
  if (s.powerReserve) specs.push({ label: 'Power reserve', value: `${s.powerReserve} h` });

  if (specs.length === 0) return null;

  return (
    <View style={styles.specs}>
      {specs.map((spec, i) => (
        <FadeInView key={spec.label} index={i} variant="fade" style={[styles.spec, i % 2 === 1 && styles.specRight]}>
          <Text style={styles.specLabel}>{spec.label}</Text>
          <Text style={styles.specValue} numberOfLines={2}>
            {plainSpec(spec.value)}
          </Text>
        </FadeInView>
      ))}
    </View>
  );
}

// ─── Reviews ──────────────────────────────────────────────────────────────────

function formatReviewDate(ms: number): string {
  return new Date(ms).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

export function ReviewsList({
  reviews,
  myReview,
  canContribute,
  onWrite,
}: {
  reviews: Review[];
  myReview: Review | null;
  canContribute: boolean;
  onWrite: () => void;
}) {
  const canWrite = canContribute || myReview != null;

  if (reviews.length === 0) {
    return (
      <InlineEmpty
        icon="chatbubble-outline"
        title="No reviews yet"
        subtitle={canContribute ? 'Share what it is like to live with this watch.' : 'Reviews from owners will appear here.'}
        {...(canContribute && { actionLabel: 'Write a review', onAction: onWrite })}
      />
    );
  }

  return (
    <View style={{ gap: spacing.md }}>
      {reviews.map((r, i) => {
        const isMine = myReview?.id === r.id;
        const name = r.authorDisplayName || r.authorUsername || 'Collector';
        return (
          <FadeInView key={r.id} index={i}>
            <Card highlighted={isMine}>
              <View style={styles.reviewTop}>
                <Avatar uri={r.authorPhotoURL} name={name} size={36} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.reviewName} numberOfLines={1}>
                    {name}
                    {isMine ? <Text style={styles.reviewYou}>  · You</Text> : null}
                  </Text>
                  <Text style={styles.reviewDate}>{formatReviewDate(r.createdAt)}</Text>
                </View>
              </View>
              {r.title ? <Text style={styles.reviewTitle}>{r.title}</Text> : null}
              <Text style={styles.reviewBody}>{r.review}</Text>
            </Card>
          </FadeInView>
        );
      })}
      {canWrite ? (
        <PressableScale onPress={onWrite} style={styles.linkBtn} accessibilityRole="button">
          <Text style={styles.linkBtnText}>{myReview ? 'Edit your review' : 'Write a review'}</Text>
          <Icon name="chevron-forward" size={13} color={colors.gold} />
        </PressableScale>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  picker: { gap: spacing.sm },
  pickerHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  pickerLabel: { ...typography.micro, color: colors.textMuted },
  pickerValue: { ...typography.money, fontSize: 15, lineHeight: 20, color: colors.goldLight },
  pickerOf: { ...typography.caption, color: colors.textMuted },
  scale: { flexDirection: 'row', gap: 4 },
  cell: {
    flex: 1,
    height: 40,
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

  sectionHeader: { flexDirection: 'row', alignItems: 'flex-end', marginBottom: spacing.lg },
  sectionTitle: { ...typography.title, color: colors.textPrimary },
  sectionCount: { ...typography.caption, color: colors.goldMuted, fontVariant: ['tabular-nums'], marginBottom: 6 },

  inlineEmpty: {},
  inlineEmptyRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  inlineEmptyIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.goldBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inlineEmptyTitle: { ...typography.bodyStrong, color: colors.textPrimary },
  inlineEmptySubtitle: { ...typography.caption, color: colors.textMuted },

  linkBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', marginTop: spacing.lg },
  linkBtnText: { ...typography.label, color: colors.gold },

  stats: {
    flexDirection: 'row',
    paddingVertical: spacing.lg,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  stat: { flex: 1, alignItems: 'center', gap: 4 },
  statDivided: { borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: colors.border },
  statTop: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  statValue: { ...typography.money, fontSize: 18, lineHeight: 24 },
  statLabel: { ...typography.caption, fontSize: 12, color: colors.textMuted },

  tile: {
    flex: 1,
    minHeight: 76,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  tileActive: { borderColor: colors.goldBorder, backgroundColor: colors.goldWash },
  tileLabel: { ...typography.captionStrong, fontSize: 12, color: colors.textSecondary, textAlign: 'center' },
  tileLabelActive: { color: colors.goldLight },

  notice: {
    flexDirection: 'row',
    gap: spacing.sm,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.md,
    backgroundColor: colors.goldWash,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.hairlineGold,
  },
  noticeText: { ...typography.caption, flex: 1, color: colors.textSecondary },
  noticeStrong: { fontFamily: fonts.bodySemiBold, color: colors.goldLight },

  galleryBleed: { marginHorizontal: -spacing.xl },
  gallery: { paddingHorizontal: spacing.xl, gap: spacing.md },
  photo: {
    width: PHOTO_W,
    height: PHOTO_W * 1.3,
    borderRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: colors.surfaceElevated,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  coverBadge: {
    position: 'absolute',
    left: spacing.sm,
    bottom: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: spacing.sm,
    height: 22,
    borderRadius: radius.pill,
    backgroundColor: colors.gold,
  },
  coverBadgeText: { ...typography.micro, fontSize: 9, color: colors.textInverse },

  ratingTop: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', marginBottom: spacing.lg },
  ratingHeadline: { flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  // Lining figures: the display serif's old-style "10" reads as "IO".
  ratingAvg: {
    fontFamily: fonts.bodyMedium,
    fontSize: 48,
    lineHeight: 54,
    letterSpacing: -1,
    fontVariant: ['lining-nums', 'tabular-nums'],
    color: colors.textPrimary,
  },
  ratingScale: { ...typography.body, color: colors.textMuted },
  ratingCount: { ...typography.caption, color: colors.textSecondary },
  ratingYours: { ...typography.caption, color: colors.goldLight },
  bars: { flexDirection: 'row', alignItems: 'flex-end', gap: 4 },
  barCol: { flex: 1, alignItems: 'center', gap: 6, justifyContent: 'flex-end', height: BAR_MAX + 20 },
  bar: { width: '100%', maxWidth: 14, borderRadius: 3 },
  barFilled: { backgroundColor: colors.goldMuted },
  barDominant: { backgroundColor: colors.gold },
  barEmpty: { backgroundColor: colors.border },
  barLabel: { ...typography.caption, fontSize: 10, color: colors.textMuted, fontVariant: ['tabular-nums'] },

  specs: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  spec: {
    width: '50%',
    paddingVertical: spacing.md + 2,
    paddingRight: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    gap: 4,
  },
  specRight: { paddingLeft: spacing.md, paddingRight: 0, borderLeftWidth: StyleSheet.hairlineWidth },
  specLabel: { ...typography.micro, fontSize: 9, color: colors.textMuted },
  specValue: { ...typography.bodyStrong, color: colors.textPrimary, fontVariant: ['lining-nums'] },

  reviewTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginBottom: spacing.md },
  reviewName: { ...typography.bodyStrong, color: colors.textPrimary },
  reviewYou: { ...typography.caption, color: colors.goldLight },
  reviewDate: { ...typography.caption, fontSize: 12, color: colors.textMuted },
  reviewTitle: { fontFamily: fonts.displaySemiBold, fontSize: 20, lineHeight: 24, color: colors.textPrimary, marginBottom: 6 },
  reviewBody: { ...typography.body, color: colors.textSecondary },
});
