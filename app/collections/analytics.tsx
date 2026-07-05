import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Screen } from '@/components/Screen';
import { useCollection } from '@/hooks/useCollection';
import { usePortfolioSnapshots } from '@/hooks/usePortfolioSnapshots';
import { fetchWatchesByIds } from '@/services/watches';
import { colors, radius, spacing, typography } from '@/theme';
import { PortfolioSnapshot, Watch } from '@/types';
import { formatUsd } from '@/utils/format';

type Range = '1W' | '1M' | '3M' | '6M' | '1Y' | '3Y' | 'ALL';
const RANGES: Range[] = ['1W', '1M', '3M', '6M', '1Y', '3Y', 'ALL'];

const RANGE_DAYS: Record<Range, number> = {
  '1W': 7,
  '1M': 30,
  '3M': 90,
  '6M': 180,
  '1Y': 365,
  '3Y': 1095,
  'ALL': Infinity,
};

const STATS_ITEMS = [
  'Highest Value',
  'Lowest Value',
  'Current Value',
  'Total Gain / Loss',
] as const;

export default function AnalyticsScreen() {
  const router = useRouter();
  const { items } = useCollection();
  const { snapshots, loading } = usePortfolioSnapshots();
  const [selectedRange, setSelectedRange] = useState<Range>('1Y');
  const [selectedBar, setSelectedBar] = useState<number | null>(null);
  const [watches, setWatches] = useState<Record<string, Watch>>({});

  useEffect(() => {
    const ids = items.map((i) => i.watchId);
    if (ids.length === 0) return;
    fetchWatchesByIds(ids)
      .then((list) => {
        const map: Record<string, Watch> = {};
        for (const w of list) map[w.id] = w;
        setWatches(map);
      })
      .catch(() => {});
  }, [items]);

  // ── Brand allocation ────────────────────────────────────────────────────────
  const brandAllocation = useMemo(() => {
    const brandValue: Record<string, number> = {};
    let total = 0;
    for (const item of items) {
      const watch = watches[item.watchId];
      if (!watch) continue;
      const val = watch.price.msrp ?? watch.price.marketPriceUsd ?? 0;
      brandValue[watch.brand] = (brandValue[watch.brand] ?? 0) + val;
      total += val;
    }
    if (total === 0) return [];
    return Object.entries(brandValue)
      .map(([brand, value]) => ({ brand, value, pct: (value / total) * 100 }))
      .sort((a, b) => b.value - a.value);
  }, [items, watches]);

  // ── Filter snapshots to selected range ──────────────────────────────────────
  const filtered = useMemo<PortfolioSnapshot[]>(() => {
    const days = RANGE_DAYS[selectedRange];
    if (days === Infinity) return snapshots;
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - days);
    const cutoffStr = cutoff.toISOString().slice(0, 10);
    return snapshots.filter((s) => s.date >= cutoffStr);
  }, [snapshots, selectedRange]);

  // ── Daily change ────────────────────────────────────────────────────────────
  const { currentValue, dailyChange, dailyChangePct } = useMemo(() => {
    const last = snapshots[snapshots.length - 1];
    const prev = snapshots[snapshots.length - 2];
    const currentValue = last?.value ?? 0;
    const previousValue = prev?.value ?? null;
    const dailyChange = previousValue != null ? currentValue - previousValue : null;
    const dailyChangePct =
      previousValue != null && previousValue > 0
        ? ((currentValue - previousValue) / previousValue) * 100
        : null;
    return { currentValue, dailyChange, dailyChangePct };
  }, [snapshots]);

  // ── Chart bar heights ───────────────────────────────────────────────────────
  const maxValue = useMemo(
    () => (filtered.length > 0 ? Math.max(...filtered.map((s) => s.value)) : 1),
    [filtered],
  );

  // ── Brand allocation ────────────────────────────────────────────────────────
  // items only have watchId; we need watches resolved — pass them in via useCollection watches
  // We compute brand allocation from the resolved watch brand strings stored in snapshot history.
  // Since the analytics screen doesn't load watches directly we show a placeholder count.

  const watchCount = items.length;

  // ── Tooltip date format ─────────────────────────────────────────────────────
  function formatBarDate(date: string): string {
    const [, month, day] = date.split('-');
    return `${month}/${day}`;
  }

  function formatBarYear(date: string): string {
    const [year] = date.split('-');
    return year;
  }

  const showYear = selectedRange === '3Y' || selectedRange === 'ALL';

  const tooltipSnap = selectedBar != null ? filtered[selectedBar] : null;

  return (
    <Screen padded={false}>
      {/* ── Header ── */}
      <View style={styles.header}>
        <Pressable
          onPress={() => router.back()}
          style={({ pressed }) => [styles.back, pressed && styles.pressed]}
          hitSlop={8}
        >
          <Ionicons name="chevron-back" size={22} color={colors.textPrimary} />
        </Pressable>
        <Text style={styles.headerTitle}>Collection Analytics</Text>
        <View style={styles.headerSpacer} />
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {/* ── Value hero ── */}
        <View style={styles.heroCard}>
          <Text style={styles.heroLabel}>COLLECTION VALUE</Text>
          <Text style={styles.heroValue}>
            {currentValue > 0 ? formatUsd(currentValue) : '—'}
          </Text>
          {dailyChange != null ? (
            <View style={styles.changeRow}>
              <Ionicons
                name={dailyChange >= 0 ? 'arrow-up' : 'arrow-down'}
                size={13}
                color={dailyChange >= 0 ? colors.success : colors.danger}
              />
              <Text
                style={[
                  styles.changeText,
                  { color: dailyChange >= 0 ? colors.success : colors.danger },
                ]}
              >
                {dailyChange >= 0 ? '+' : ''}
                {formatUsd(Math.abs(dailyChange))}
                {'  '}
                {dailyChangePct != null
                  ? `${dailyChangePct >= 0 ? '+' : ''}${dailyChangePct.toFixed(1)}%`
                  : ''}
                {' today'}
              </Text>
            </View>
          ) : (
            <Text style={styles.changeHint}>
              Daily change will appear after your second day of tracking.
            </Text>
          )}
          <Text style={styles.watchCountText}>
            {watchCount} {watchCount === 1 ? 'watch' : 'watches'} in collection
          </Text>
        </View>

        {/* ── Chart card ── */}
        <View style={styles.chartCard}>
          {/* Range tabs */}
          <View style={styles.rangeTabs}>
            {RANGES.map((r) => (
              <Pressable
                key={r}
                onPress={() => { setSelectedRange(r); setSelectedBar(null); }}
                style={({ pressed }) => [
                  styles.rangeTab,
                  selectedRange === r && styles.rangeTabActive,
                  pressed && styles.pressed,
                ]}
              >
                <Text
                  style={[
                    styles.rangeTabText,
                    selectedRange === r && styles.rangeTabTextActive,
                  ]}
                >
                  {r}
                </Text>
              </Pressable>
            ))}
          </View>

          {/* Tooltip */}
          {tooltipSnap ? (
            <View style={styles.tooltip}>
              <Text style={styles.tooltipValue}>{formatUsd(tooltipSnap.value)}</Text>
              <Text style={styles.tooltipDate}>{tooltipSnap.date}</Text>
            </View>
          ) : (
            <View style={styles.tooltip}>
              <Text style={styles.tooltipValue}>
                {currentValue > 0 ? formatUsd(currentValue) : '—'}
              </Text>
              <Text style={styles.tooltipDate}>Current value</Text>
            </View>
          )}

          {/* Bar chart */}
          {loading ? (
            <View style={styles.chartLoading}>
              <ActivityIndicator color={colors.gold} />
            </View>
          ) : filtered.length === 0 ? (
            <View style={styles.chartEmpty}>
              <Ionicons name="bar-chart-outline" size={32} color={colors.border} />
              <Text style={styles.chartEmptyText}>
                No data for this range yet.{'\n'}Value history grows over time.
              </Text>
            </View>
          ) : (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.barsContainer}
            >
              {filtered.map((snap, i) => {
                const heightPct = maxValue > 0 ? snap.value / maxValue : 0;
                const isSelected = selectedBar === i;
                const barH = Math.max(Math.round(heightPct * CHART_HEIGHT), 4);

                return (
                  <Pressable
                    key={snap.date}
                    onPress={() => setSelectedBar(isSelected ? null : i)}
                    style={styles.barCol}
                  >
                    <View style={[styles.barTrack, { height: CHART_HEIGHT }]}>
                      {isSelected ? (
                        <LinearGradient
                          colors={[colors.gold, colors.goldMuted]}
                          style={[styles.bar, { height: barH }]}
                        />
                      ) : (
                        <View
                          style={[
                            styles.bar,
                            { height: barH, backgroundColor: colors.surfaceElevated },
                          ]}
                        />
                      )}
                    </View>
                    <Text style={[styles.barLabel, isSelected && styles.barLabelActive]}>
                      {showYear ? formatBarYear(snap.date) : formatBarDate(snap.date)}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          )}
        </View>

        {/* ── Portfolio allocation ── */}
        <AllocationSection allocation={brandAllocation} />

        {/* ── Portfolio statistics ── */}
        <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>Portfolio Statistics</Text>
          {STATS_ITEMS.map((label, i) => {
            const isCurrentValue = label === 'Current Value';
            return (
              <View
                key={label}
                style={[
                  styles.statRow,
                  i === STATS_ITEMS.length - 1 && styles.statRowLast,
                ]}
              >
                <Text style={styles.statLabel}>{label}</Text>
                {isCurrentValue ? (
                  <Text style={styles.statValue}>
                    {currentValue > 0 ? formatUsd(currentValue) : '—'}
                  </Text>
                ) : (
                  <Text style={styles.statComingSoon}>Coming soon</Text>
                )}
              </View>
            );
          })}
        </View>
      </ScrollView>
    </Screen>
  );
}

// ── AllocationSection ─────────────────────────────────────────────────────────

const BRAND_COLORS = [
  colors.gold,
  colors.blue,
  colors.success,
  '#9B5DE5',
  '#38BEC9',
  '#E5484D',
];

function AllocationSection({
  allocation,
}: {
  allocation: Array<{ brand: string; value: number; pct: number }>;
}) {
  return (
    <View style={styles.sectionCard}>
      <Text style={styles.sectionTitle}>Portfolio Allocation</Text>
      {allocation.length === 0 ? (
        <View style={styles.allocationPlaceholder}>
          <Ionicons name="pie-chart-outline" size={28} color={colors.border} />
          <Text style={styles.allocationPlaceholderText}>
            Brand allocation will appear once you have watches in your collection.
          </Text>
        </View>
      ) : (
        allocation.map(({ brand, value, pct }, i) => (
          <View key={brand} style={styles.allocationRow}>
            <Text style={styles.allocationBrand} numberOfLines={1}>
              {brand}
            </Text>
            <View style={styles.allocationBarTrack}>
              <View
                style={[
                  styles.allocationBar,
                  {
                    width: `${Math.max(pct, 1)}%` as `${number}%`,
                    backgroundColor: BRAND_COLORS[i % BRAND_COLORS.length],
                  },
                ]}
              />
            </View>
            <Text style={styles.allocationPct}>{Math.round(pct)}%</Text>
          </View>
        ))
      )}
    </View>
  );
}

// ─── Constants ────────────────────────────────────────────────────────────────

const CHART_HEIGHT = 120;

// ─── Styles ──────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xl,
    paddingBottom: spacing.md,
    gap: spacing.md,
  },
  back: { padding: spacing.xs },
  headerTitle: { ...typography.heading, color: colors.textPrimary, flex: 1, textAlign: 'center' },
  headerSpacer: { width: 30 },

  content: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xxxl, gap: spacing.lg },

  // Hero card
  heroCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.xl,
    gap: spacing.sm,
  },
  heroLabel: {
    ...typography.micro,
    color: colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 1.5,
  },
  heroValue: {
    ...typography.display,
    color: colors.gold,
    fontSize: 36,
    lineHeight: 44,
  },
  changeRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  changeText: { ...typography.bodyStrong, fontSize: 14 },
  changeHint: { ...typography.caption, color: colors.textMuted },
  watchCountText: { ...typography.caption, color: colors.textMuted, marginTop: spacing.xs },

  // Chart card
  chartCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.md,
    overflow: 'hidden',
  },
  rangeTabs: {
    flexDirection: 'row',
    gap: spacing.xs,
  },
  rangeTab: {
    flex: 1,
    paddingVertical: spacing.sm,
    borderRadius: radius.sm,
    alignItems: 'center',
  },
  rangeTabActive: { backgroundColor: colors.surfaceElevated },
  rangeTabText: { ...typography.micro, color: colors.textMuted, fontWeight: '600' },
  rangeTabTextActive: { color: colors.textPrimary, fontWeight: '700' },

  // Tooltip
  tooltip: { paddingVertical: spacing.xs },
  tooltipValue: { ...typography.bodyStrong, color: colors.textPrimary, fontSize: 18 },
  tooltipDate: { ...typography.caption, color: colors.textMuted },

  // Bar chart
  chartLoading: { height: CHART_HEIGHT, alignItems: 'center', justifyContent: 'center' },
  chartEmpty: {
    height: CHART_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  chartEmptyText: {
    ...typography.caption,
    color: colors.textMuted,
    textAlign: 'center',
  },
  barsContainer: {
    alignItems: 'flex-end',
    gap: 3,
    paddingBottom: spacing.xs,
  },
  barCol: { alignItems: 'center', gap: 4 },
  barTrack: { justifyContent: 'flex-end' },
  bar: { width: 12, borderRadius: 3 },
  barLabel: { ...typography.micro, color: colors.border, fontSize: 8 },
  barLabelActive: { color: colors.gold },

  // Section card (allocation + stats)
  sectionCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.md,
  },
  sectionTitle: {
    ...typography.bodyStrong,
    color: colors.textPrimary,
    marginBottom: spacing.xs,
  },

  // Allocation
  allocationPlaceholder: {
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.lg,
  },
  allocationPlaceholderText: {
    ...typography.caption,
    color: colors.textMuted,
    textAlign: 'center',
  },
  allocationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.xs,
  },
  allocationBrand: {
    ...typography.caption,
    color: colors.textSecondary,
    width: 90,
  },
  allocationBarTrack: {
    flex: 1,
    height: 6,
    backgroundColor: colors.surfaceElevated,
    borderRadius: radius.pill,
    overflow: 'hidden',
  },
  allocationBar: {
    height: '100%',
    borderRadius: radius.pill,
  },
  allocationPct: {
    ...typography.caption,
    color: colors.textMuted,
    width: 32,
    textAlign: 'right',
  },

  // Stat rows
  statRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  statRowLast: { borderBottomWidth: 0 },
  statLabel: { ...typography.body, color: colors.textMuted },
  statValue: { ...typography.bodyStrong, color: colors.textPrimary },
  statComingSoon: { ...typography.caption, color: colors.border },

  pressed: { opacity: 0.75 },
});
