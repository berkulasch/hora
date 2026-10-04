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
import { formatPrice } from '@/utils/format';

// ─── Section header ───────────────────────────────────────────────────────────

export function SectionHeader({ eyebrow, title, count }: { eyebrow?: string; title: string; count?: number }) {
  return (
    <View style={styles.sectionHeader}>
      <View style={{ flex: 1 }}>
        {eyebrow ? <Text style={styles.sectionEyebrow}>{eyebrow}</Text> : null}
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
  const items: { label: string; value: number | null; decimals?: number }[] = [
    {
      label: 'Rating',
      value: community.ratingCount > 0 ? community.ratingAverage : null,
      decimals: 1,
    },
    { label: 'Collectors', value: community.collectorsCount },
    { label: 'Wishlists', value: community.wishlistCount },
    { label: 'Reviews', value: community.reviewCount },
  ];
  return (
    <View style={styles.stats}>
      {items.map((it, i) => (
        <View key={it.label} style={[styles.stat, i > 0 && styles.statDivided]}>
          {it.value == null ? (
            <Text style={styles.statValue}>—</Text>
          ) : (
            <AnimatedNumber
              value={it.value}
              format={(n) => (it.decimals ? n.toFixed(it.decimals) : Math.round(n).toLocaleString())}
              style={styles.statValue}
            />
          )}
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

// ─── Market value ─────────────────────────────────────────────────────────────

export function MarketValueCard({
  watch,
  canEdit,
  onEdit,
}: {
  watch: Watch;
  canEdit: boolean;
  onEdit: () => void;
}) {
  // msrp is a distinct official-retail slot nothing populates yet;
  // marketPriceUsd holds both AI estimates and owner corrections
  // (price.source says which). Prefer msrp only if it's actually set.
  const hasMsrp = !!watch.price.msrp && watch.price.msrp > 0;
  const value = hasMsrp ? watch.price.msrp! : watch.price.marketPriceUsd;
  const currency = watch.price.currency ?? 'USD';
  const label = hasMsrp
    ? 'Estimated market value'
    : watch.price.source === 'user'
      ? 'Owner-submitted value'
      : 'Estimated market value';
  const caption = hasMsrp
    ? "Manufacturer's suggested retail price"
    : watch.price.source === 'user'
      ? 'Entered by the collector who added this watch'
      : 'AI estimate from the submitted photo';

  return (
    <Card highlighted>
      <View style={styles.valueTop}>
        <Text style={styles.valueEyebrow}>{label}</Text>
        {canEdit ? (
          <PressableScale onPress={onEdit} hitSlop={8} style={styles.valueEdit} accessibilityRole="button" accessibilityLabel="Edit market value">
            <Icon name="create-outline" size={12} color={colors.goldLight} />
            <Text style={styles.valueEditText}>Edit</Text>
          </PressableScale>
        ) : null}
      </View>
      {value > 0 ? (
        <AnimatedNumber
          value={value}
          duration={1200}
          format={(n) => formatPrice(Math.round(n), currency)}
          style={styles.valuePrice}
          numberOfLines={1}
        />
      ) : (
        <Text style={styles.valuePrice}>—</Text>
      )}
      <View style={styles.valueRule} />
      <Text style={styles.valueCaption}>{caption}</Text>
    </Card>
  );
}

// ─── Community photos ─────────────────────────────────────────────────────────

export function CommunityPhotosStrip({
  photos,
  canContribute,
  selectedPhotoId,
  onSelectPhoto,
  onUpload,
}: {
  photos: CommunityPhoto[];
  canContribute: boolean;
  selectedPhotoId?: string;
  onSelectPhoto: (photo: CommunityPhoto) => void;
  onUpload: () => void;
}) {
  if (photos.length === 0) {
    return (
      <InlineEmpty
        icon="camera-outline"
        title="No community photos yet"
        subtitle={canContribute ? 'Be the first to photograph this reference.' : 'Photos from owners will appear here.'}
        {...(canContribute && { actionLabel: 'Upload a photo', onAction: onUpload })}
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
          <PressableScale onPress={() => onSelectPhoto(photo)} scaleTo={0.96} style={styles.photo} accessibilityRole="imagebutton">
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
      {canContribute ? (
        <PressableScale onPress={onUpload} scaleTo={0.96} style={[styles.photo, styles.photoAdd]} accessibilityRole="button" accessibilityLabel="Upload photo">
          <Icon name="add" size={22} color={colors.gold} />
          <Text style={styles.photoAddText}>Add photo</Text>
        </PressableScale>
      ) : null}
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

export function RatingsPanel({
  community,
  canContribute,
  myRating,
  onRate,
}: {
  community: Watch['community'];
  canContribute: boolean;
  myRating: number | null;
  onRate: () => void;
}) {
  const total = community.ratingCount;
  if (total === 0) {
    return (
      <InlineEmpty
        icon="star-outline"
        title="No ratings yet"
        subtitle={canContribute ? 'You own this watch — give it a score out of 10.' : 'Add this watch to your shelf to rate it.'}
        {...(canContribute && { actionLabel: 'Rate this watch', onAction: onRate })}
      />
    );
  }

  const dist = community.ratingDistribution;
  const counts = Array.from({ length: 11 }, (_, k) => dist[String(k) as keyof typeof dist] ?? 0);
  const maxCount = Math.max(1, ...counts);

  return (
    <Card>
      <View style={styles.ratingTop}>
        <View style={styles.ratingHeadline}>
          <AnimatedNumber value={community.ratingAverage} format={(n) => n.toFixed(1)} style={styles.ratingAvg} />
          <Text style={styles.ratingScale}>/ 10</Text>
        </View>
        <View style={{ alignItems: 'flex-end', gap: 2 }}>
          <Text style={styles.ratingCount}>
            {total} rating{total !== 1 ? 's' : ''}
          </Text>
          {canContribute && myRating != null ? <Text style={styles.ratingYours}>Your score · {myRating}</Text> : null}
        </View>
      </View>

      <View style={styles.bars}>
        {counts.map((c, i) => (
          <View key={i} style={styles.barCol}>
            <RatingBar ratio={c / maxCount} dominant={c === maxCount && c > 0} index={i} />
            <Text style={styles.barLabel}>{i}</Text>
          </View>
        ))}
      </View>

      {canContribute ? (
        <PressableScale onPress={onRate} style={styles.linkBtn} accessibilityRole="button">
          <Text style={styles.linkBtnText}>{myRating != null ? 'Edit your rating' : 'Rate this watch'}</Text>
          <Icon name="chevron-forward" size={13} color={colors.gold} />
        </PressableScale>
      ) : null}
    </Card>
  );
}

// ─── Specifications ───────────────────────────────────────────────────────────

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
            {spec.value}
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
                <Avatar name={name} size={36} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.reviewName} numberOfLines={1}>
                    {name}
                    {isMine ? <Text style={styles.reviewYou}>  · You</Text> : null}
                  </Text>
                  <Text style={styles.reviewDate}>{formatReviewDate(r.createdAt)}</Text>
                </View>
                <View style={styles.reviewScore}>
                  <Text style={styles.reviewScoreNum}>{r.rating}</Text>
                  <Text style={styles.reviewScoreOf}>/10</Text>
                </View>
              </View>
              <Text style={styles.reviewTitle}>{r.title}</Text>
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
  sectionHeader: { flexDirection: 'row', alignItems: 'flex-end', marginBottom: spacing.lg },
  sectionEyebrow: { ...typography.eyebrow, marginBottom: 4 },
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
  statValue: { fontFamily: fonts.displaySemiBold, fontSize: 26, lineHeight: 30, color: colors.textPrimary },
  statLabel: { ...typography.micro, fontSize: 9, color: colors.textMuted },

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

  valueTop: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.sm },
  valueEyebrow: { ...typography.eyebrow, flex: 1 },
  valueEdit: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: spacing.sm + 2,
    height: 26,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.goldBorder,
  },
  valueEditText: { ...typography.micro, fontSize: 10, color: colors.goldLight },
  valuePrice: { fontFamily: fonts.displaySemiBold, fontSize: 44, lineHeight: 50, color: colors.textPrimary },
  valueRule: { height: StyleSheet.hairlineWidth, backgroundColor: colors.hairlineGold, marginVertical: spacing.md },
  valueCaption: { ...typography.caption, color: colors.textMuted },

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
  photoAdd: { alignItems: 'center', justifyContent: 'center', gap: spacing.sm, borderStyle: 'dashed', borderColor: colors.goldBorder },
  photoAddText: { ...typography.micro, fontSize: 10, color: colors.gold },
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
  ratingAvg: { fontFamily: fonts.displaySemiBold, fontSize: 52, lineHeight: 54, color: colors.textPrimary },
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
  specValue: { fontFamily: fonts.displaySemiBold, fontSize: 18, lineHeight: 22, color: colors.textPrimary },

  reviewTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginBottom: spacing.md },
  reviewName: { ...typography.bodyStrong, color: colors.textPrimary },
  reviewYou: { ...typography.caption, color: colors.goldLight },
  reviewDate: { ...typography.caption, fontSize: 12, color: colors.textMuted },
  reviewScore: { flexDirection: 'row', alignItems: 'baseline' },
  reviewScoreNum: { fontFamily: fonts.displaySemiBold, fontSize: 26, color: colors.gold },
  reviewScoreOf: { ...typography.caption, color: colors.textMuted },
  reviewTitle: { fontFamily: fonts.displaySemiBold, fontSize: 20, lineHeight: 24, color: colors.textPrimary, marginBottom: 6 },
  reviewBody: { ...typography.body, color: colors.textSecondary },
});
