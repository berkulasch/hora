import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import { Icon } from '@/components/Icon';
import { PressableScale } from '@/components/ui/PressableScale';
import { ShowcaseWatch } from '@/components/WatchShowcase';
import { usePressLift } from '@/components/ui/pressLift';
import { colors, radius, typography, watchType } from '@/theme';

type Props = {
  watches: ShowcaseWatch[];
  /** Full width available for the box (it sets its own inner padding). */
  width: number;
  onPressWatch?: (watchId: string) => void;
  /** Long-press a piece: e.g. send its picture to a room. */
  onLongPressWatch?: (watch: ShowcaseWatch) => void;
  /** Shown in the first empty slot, e.g. "add a watch". Owner only. */
  onAdd?: () => void;
};

// Same rhythm as the showcase: one signature curve, no overshoot.
const SIGNATURE = Easing.bezier(0.4, 0, 0.2, 1);
const LID_MS = 620;
const SETTLE_MS = 460;
const STAGGER = 38;
const MAX_STAGGERED = 12;
const SHEEN_MS = 1400;

const FRAME_PAD = 10;
const TRAY_PAD = 8;
const GAP = 8;
const SLOT_PAD = 12;

/**
 * The case grows with the collection, like real boxes do: a 4- or 6-slot case for
 * up to six pieces, a 9- or 12-slot case past that, and four across
 * once there are more than twelve. Fewer columns means larger cushions.
 */
function caseLayout(count: number) {
  if (count <= 6) return { cols: 2, minRows: 2, fill: 0.8, plateH: 46, settleMs: 540, lift: 0.1 };
  if (count <= 12) return { cols: 3, minRows: 2, fill: 0.84, plateH: 38, settleMs: SETTLE_MS, lift: 0.12 };
  return { cols: 4, minRows: 3, fill: 0.86, plateH: 32, settleMs: 400, lift: 0.14 };
}

/**
 * The shelf as a collector's watch box, seen from above: a leather case,
 * a velvet tray, and each watch resting on its own cushion. On arrival the
 * lid swings up on its hinge, the watches settle into their slots one after
 * another, and a single band of light crosses the velvet. Empty slots in the
 * last row stay visible: there is room for the next one.
 */
export function WatchBox({ watches, width, onPressWatch, onLongPressWatch, onAdd }: Props) {
  const reducedMotion = useReducedMotion();
  const lid = useSharedValue(reducedMotion ? 1 : 0);
  const sheen = useSharedValue(0);

  useEffect(() => {
    if (reducedMotion) {
      lid.set(1);
      return;
    }
    lid.set(0);
    lid.set(withDelay(120, withTiming(1, { duration: LID_MS, easing: SIGNATURE })));
    const lastSettle =
      120 + LID_MS * 0.55 + Math.min(watches.length, MAX_STAGGERED) * STAGGER + caseLayout(watches.length).settleMs;
    sheen.set(0);
    sheen.set(withDelay(lastSettle - 200, withTiming(1, { duration: SHEEN_MS, easing: Easing.inOut(Easing.sin) })));
    // Runs once per mount; the box is re-keyed when it should play again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reducedMotion]);

  // Hairline borders on frame and tray take a little width too.
  const layout = caseLayout(watches.length);
  const { cols } = layout;
  const inner = width - FRAME_PAD * 2 - TRAY_PAD * 2 - 2;
  const cell = Math.floor((inner - GAP * (cols - 1)) / cols);
  const diameter = Math.round(cell * layout.fill);
  const cellH = SLOT_PAD + diameter + layout.plateH;

  // Never fewer rows than the case has; the "+" only takes a free cushion
  // (the header has its own add button), it never adds a row by itself.
  const rows = Math.max(layout.minRows, Math.ceil(watches.length / cols));
  const total = rows * cols;
  const cells = Array.from({ length: total }, (_, i) => watches[i] ?? null);

  const lidStyle = useAnimatedStyle(() => {
    const p = lid.get();
    return {
      opacity: interpolate(p, [0, 0.7, 1], [1, 1, 0]),
      transform: [{ perspective: 900 }, { rotateX: `${-100 * p}deg` }],
    };
  });
  const sheenStyle = useAnimatedStyle(() => ({
    opacity: interpolate(sheen.get(), [0, 0.15, 0.85, 1], [0, 1, 1, 0]),
    transform: [{ translateX: interpolate(sheen.get(), [0, 1], [-width * 0.6, width * 1.1]) }, { rotate: '18deg' }],
  }));

  let addShown = false;

  return (
    <View style={[styles.frame, { width }]}>
      <View style={styles.hinges} pointerEvents="none">
        <View style={styles.hinge} />
        <View style={styles.hinge} />
      </View>

      <LinearGradient colors={['#0C0C0E', '#141417']} style={styles.tray}>
        <View style={styles.grid}>
          {cells.map((w, i) => {
            const isAdd = !w && !!onAdd && !addShown;
            if (isAdd) addShown = true;
            return (
              <Slot
                key={w ? w.id : `empty-${i}`}
                watch={w}
                index={i}
                width={cell}
                height={cellH}
                diameter={diameter}
                cols={cols}
                settleMs={layout.settleMs}
                lift={layout.lift}
                lid={lid}
                reducedMotion={reducedMotion}
                onPress={w ? () => onPressWatch?.(w.watchId) : isAdd ? onAdd : undefined}
                onLongPress={w && onLongPressWatch ? () => onLongPressWatch(w) : undefined}
                isAdd={isAdd}
              />
            );
          })}
        </View>

        <Animated.View
          pointerEvents="none"
          style={[styles.sheen, { height: rows * (cellH + GAP) + 80, width: cell * 1.1 }, sheenStyle]}
        >
          <LinearGradient
            colors={['transparent', 'rgba(232, 205, 150, 0.07)', 'transparent']}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={StyleSheet.absoluteFill}
          />
        </Animated.View>
      </LinearGradient>

      {/* The lid, hinged at the top edge, swings up and away. */}
      <Animated.View pointerEvents="none" style={[styles.lid, { transformOrigin: 'top' }, lidStyle]}>
        <LinearGradient colors={[colors.surfaceElevated, colors.surface]} style={styles.lidFace}>
          <Text style={styles.lidMark}>HORA</Text>
        </LinearGradient>
      </Animated.View>
    </View>
  );
}

function Slot({
  watch,
  index,
  width,
  height,
  lid,
  reducedMotion,
  onPress,
  onLongPress,
  isAdd,
  diameter,
  cols,
  settleMs,
  lift,
}: {
  watch: ShowcaseWatch | null;
  index: number;
  width: number;
  height: number;
  diameter: number;
  cols: number;
  settleMs: number;
  /** How far above the cushion the piece starts, as a share of its size. */
  lift: number;
  lid: ReturnType<typeof useSharedValue<number>>;
  reducedMotion: boolean;
  onPress?: () => void;
  onLongPress?: () => void;
  isAdd: boolean;
}) {
  const settle = useSharedValue(reducedMotion || !watch ? 1 : 0);

  useEffect(() => {
    if (reducedMotion || !watch) return;
    settle.set(0);
    const delay = 120 + LID_MS * 0.55 + Math.min(index, MAX_STAGGERED) * STAGGER;
    // Bigger pieces travel further, so they take a little longer to land.
    settle.set(withDelay(delay, withTiming(1, { duration: settleMs, easing: SIGNATURE })));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reducedMotion]);

  const drop = diameter * lift;
  const press = usePressLift();
  const big = cols === 2;
  const small = cols === 4;

  // The watch is lowered onto its cushion: from slightly above and larger,
  // its shadow tightening as it lands.
  const pieceStyle = useAnimatedStyle(() => {
    const s = settle.get();
    return {
      opacity: interpolate(s, [0, 0.35, 1], [0, 1, 1]),
      transform: [
        // Settling in, then lifting off the cushion while a finger rests on it.
        { translateY: interpolate(s, [0, 1], [-drop, 0]) - press.lift.get() * diameter * 0.05 },
        { scale: interpolate(s, [0, 1], [1.06, 1]) + press.lift.get() * 0.04 },
      ],
    };
  });
  // A rim of gold light while held.
  const rimStyle = useAnimatedStyle(() => ({ opacity: press.lift.get() }));
  const shadowStyle = useAnimatedStyle(() => {
    const s = settle.get();
    const l = press.lift.get();
    // Lifted pieces cast a wider, softer shadow.
    return {
      opacity: interpolate(s, [0, 1], [0, 0.55]) * (1 - l * 0.35),
      transform: [{ scaleX: interpolate(s, [0, 1], [1.3, 1]) + l * 0.18 }],
    };
  });
  const emptyStyle = useAnimatedStyle(() => ({ opacity: interpolate(lid.get(), [0, 0.6, 1], [0, 0, 1]) }));

  const content = (
    <View style={[styles.slot, { width, height }]}>
      <View
        style={[
          styles.cushion,
          { width: diameter * 1.08, height: diameter * 1.08, borderRadius: diameter, top: SLOT_PAD - diameter * 0.04 },
        ]}
      />

      {watch ? (
        <>
          <Animated.View
            style={[
              styles.landShadow,
              { width: diameter * 0.7, left: (width - diameter * 0.7) / 2, top: SLOT_PAD + diameter * 0.9 },
              shadowStyle,
            ]}
          />
          <Animated.View style={[{ width: diameter, height: diameter }, pieceStyle]}>
            <View style={[styles.piece, { width: diameter, height: diameter, borderRadius: diameter / 2 }]}>
              {watch.imageUri ? (
                <Image source={watch.imageUri} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} />
              ) : (
                <View style={styles.noPhoto}>
                  <Icon name="watch-outline" size={diameter * 0.36} color={colors.textMuted} />
                </View>
              )}
            </View>
            <Animated.View
              pointerEvents="none"
              style={[styles.rim, { width: diameter, height: diameter, borderRadius: diameter / 2 }, rimStyle]}
            />
          </Animated.View>
          <View style={[styles.plate, small && styles.plateSmall]}>
            <Text style={[watchType.sm.brand, small && styles.brandSmall]} numberOfLines={1}>
              {watch.brand}
            </Text>
            <Text style={[watchType.sm.model, styles.model, big && styles.modelBig, small && styles.modelSmall]} numberOfLines={1}>
              {watch.model}
            </Text>
          </View>
        </>
      ) : (
        <Animated.View style={[styles.emptyWrap, { width: diameter, height: diameter }, emptyStyle]}>
          {isAdd ? <Icon name="add" size={big ? 26 : 20} color={colors.goldMuted} /> : null}
        </Animated.View>
      )}
    </View>
  );

  if (!onPress) return content;
  return (
    <PressableScale
      onPress={onPress}
      onLongPress={onLongPress}
      onPressIn={watch ? press.onPressIn : undefined}
      onPressOut={watch ? press.onPressOut : undefined}
      scaleTo={watch ? 1 : 0.96}
      haptic="tap"
      accessibilityRole="button"
      accessibilityLabel={watch ? `${watch.brand} ${watch.model}` : 'Add a watch'}
    >
      {content}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  frame: {
    alignSelf: 'center',
    padding: FRAME_PAD,
    paddingTop: FRAME_PAD + 6,
    borderRadius: radius.xl,
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.goldBorder,
  },
  hinges: {
    position: 'absolute',
    top: -2,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: '22%',
  },
  hinge: { width: 26, height: 5, borderRadius: 3, backgroundColor: colors.goldMuted, opacity: 0.7 },
  tray: {
    borderRadius: radius.lg,
    padding: TRAY_PAD,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(0, 0, 0, 0.6)',
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: GAP },
  slot: {
    alignItems: 'center',
    paddingTop: SLOT_PAD,
    borderRadius: radius.md,
    backgroundColor: 'rgba(0, 0, 0, 0.28)',
    borderTopWidth: 1,
    borderTopColor: 'rgba(0, 0, 0, 0.55)',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(255, 255, 255, 0.05)',
  },
  cushion: {
    position: 'absolute',
    backgroundColor: '#18181B',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255, 255, 255, 0.04)',
  },
  landShadow: {
    position: 'absolute',
    height: 8,
    borderRadius: 8,
    backgroundColor: 'rgba(0, 0, 0, 0.9)',
    shadowColor: '#000',
    shadowOpacity: 0.9,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
  },
  piece: {
    overflow: 'hidden',
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.goldBorder,
  },
  rim: {
    position: 'absolute',
    top: 0,
    left: 0,
    borderWidth: 1.5,
    borderColor: colors.gold,
    shadowColor: colors.gold,
    shadowOpacity: 0.55,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 0 },
  },
  noPhoto: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  plate: { alignItems: 'center', paddingHorizontal: 6, marginTop: 8, gap: 1, alignSelf: 'stretch' },
  model: { fontSize: 12, lineHeight: 15, textAlign: 'center' },
  modelBig: { fontSize: 14, lineHeight: 18 },
  modelSmall: { fontSize: 10.5, lineHeight: 13 },
  plateSmall: { marginTop: 6, paddingHorizontal: 3 },
  brandSmall: { fontSize: 9, lineHeight: 11 },
  emptyWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255, 255, 255, 0.06)',
    borderStyle: 'dashed',
  },
  sheen: { position: 'absolute', top: -40, left: 0 },
  lid: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  lidFace: {
    flex: 1,
    borderRadius: radius.xl,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.goldBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lidMark: { ...typography.micro, color: colors.goldMuted, letterSpacing: 4 },
});
