import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useState } from 'react';
import { LayoutChangeEvent, Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  SharedValue,
  interpolate,
  interpolateColor,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { haptics } from '@/lib/haptics';
import { colors, gradients, radius, shadows, springs, typography } from '@/theme';

export type ShelfView = 'grid' | 'orbital';

const OPTIONS: { value: ShelfView; label: string }[] = [
  { value: 'grid', label: 'Grid' },
  { value: 'orbital', label: 'Orbit' },
];

const ICON = 18;
const ON = colors.textInverse;
const OFF = colors.textMuted;

/**
 * Two-way switch between the shelf grid and the orbit. The gold thumb
 * springs across with a little overshoot, and each glyph performs its view:
 * the grid's tiles snap into place, the orbit's watch circles its centre.
 */
export function ShelfViewSwitch({ value, onChange }: { value: ShelfView; onChange: (v: ShelfView) => void }) {
  const [width, setWidth] = useState(0);
  const index = OPTIONS.findIndex((o) => o.value === value);
  const pos = useSharedValue(index);
  const stretch = useSharedValue(0);
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    if (reducedMotion) {
      pos.set(index);
      return;
    }
    pos.set(withSpring(index, springs.bouncy));
    // The thumb stretches mid-flight, like liquid metal, then settles.
    stretch.set(withSequence(withTiming(1, { duration: 140 }), withSpring(0, springs.gentle)));
  }, [index, reducedMotion, pos, stretch]);

  const segment = width / OPTIONS.length;
  const thumbStyle = useAnimatedStyle(() => ({
    width: segment - 6,
    transform: [{ translateX: 3 + pos.get() * segment }, { scaleX: 1 + stretch.get() * 0.14 }, { scaleY: 1 - stretch.get() * 0.08 }],
  }));

  return (
    <View
      style={styles.track}
      onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}
      accessibilityRole="tablist"
    >
      {width > 0 ? (
        <Animated.View pointerEvents="none" style={[styles.thumb, shadows.gold, thumbStyle]}>
          <LinearGradient colors={gradients.goldSheen} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.thumbFill} />
        </Animated.View>
      ) : null}
      {OPTIONS.map((o, i) => {
        const selected = o.value === value;
        return (
          <Pressable
            key={o.value}
            style={styles.segment}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            accessibilityLabel={`${o.label} view`}
            onPress={() => {
              if (selected) return;
              haptics.select();
              onChange(o.value);
            }}
          >
            {o.value === 'grid' ? (
              <GridGlyph pos={pos} myIndex={i} selected={selected} />
            ) : (
              <OrbitGlyph pos={pos} myIndex={i} selected={selected} />
            )}
            <SegmentLabel pos={pos} myIndex={i} label={o.label} />
          </Pressable>
        );
      })}
    </View>
  );
}

/** 1 when the thumb sits on this segment, 0 when it's on the other. */
function activeAt(p: number, myIndex: number) {
  'worklet';
  return Math.max(0, 1 - Math.abs(p - myIndex));
}

function SegmentLabel({ pos, myIndex, label }: { pos: SharedValue<number>; myIndex: number; label: string }) {
  const style = useAnimatedStyle(() => ({ color: interpolateColor(activeAt(pos.get(), myIndex), [0, 1], [OFF, ON]) }));
  return <Animated.Text style={[styles.label, style]}>{label}</Animated.Text>;
}

// ─── Grid glyph: four tiles fly in from the corners and lock together ────────

const TILE = 7;
const TILE_GAP = 2;
const TILES = [
  { x: 0, y: 0, dx: -6, dy: -6, r: -45 },
  { x: TILE + TILE_GAP, y: 0, dx: 6, dy: -6, r: 45 },
  { x: 0, y: TILE + TILE_GAP, dx: -6, dy: 6, r: 45 },
  { x: TILE + TILE_GAP, y: TILE + TILE_GAP, dx: 6, dy: 6, r: -45 },
];

function GridGlyph({ pos, myIndex, selected }: { pos: SharedValue<number>; myIndex: number; selected: boolean }) {
  return (
    <View style={styles.glyph}>
      {TILES.map((t, i) => (
        <GridTile key={i} tile={t} order={i} pos={pos} myIndex={myIndex} selected={selected} />
      ))}
    </View>
  );
}

function GridTile({
  tile,
  order,
  pos,
  myIndex,
  selected,
}: {
  tile: (typeof TILES)[number];
  order: number;
  pos: SharedValue<number>;
  myIndex: number;
  selected: boolean;
}) {
  const assemble = useSharedValue(selected ? 1 : 0);
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    if (reducedMotion) {
      assemble.set(1);
      return;
    }
    if (selected) {
      assemble.set(0);
      assemble.set(withDelay(60 + order * 55, withSpring(1, springs.bouncy)));
    } else {
      assemble.set(withTiming(1, { duration: 200 }));
    }
  }, [selected, order, reducedMotion, assemble]);

  const style = useAnimatedStyle(() => {
    const a = assemble.get();
    return {
      backgroundColor: interpolateColor(activeAt(pos.get(), myIndex), [0, 1], [OFF, ON]),
      opacity: interpolate(a, [0, 1], [0, 1]),
      transform: [
        { translateX: tile.x + (1 - a) * tile.dx },
        { translateY: tile.y + (1 - a) * tile.dy },
        { rotate: `${(1 - a) * tile.r}deg` },
        { scale: 0.4 + 0.6 * a },
      ],
    };
  });

  return <Animated.View style={[styles.tile, style]} />;
}

// ─── Orbit glyph: a tilted ring with a watch circling, swelling in front ─────

function OrbitGlyph({ pos, myIndex, selected }: { pos: SharedValue<number>; myIndex: number; selected: boolean }) {
  const spin = useSharedValue(0);
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    if (reducedMotion) return;
    if (selected) {
      spin.set(0);
      // One fast lap on selection, then a steady idle orbit.
      spin.set(
        withSequence(
          withTiming(1, { duration: 700, easing: Easing.out(Easing.cubic) }),
          withRepeat(withSequence(withTiming(0, { duration: 0 }), withTiming(1, { duration: 2600, easing: Easing.linear })), -1),
        ),
      );
    } else {
      spin.set(withTiming(0.25, { duration: 300 }));
    }
  }, [selected, reducedMotion, spin]);

  const ringStyle = useAnimatedStyle(() => ({ borderColor: interpolateColor(activeAt(pos.get(), myIndex), [0, 1], [OFF, ON]) }));
  const coreStyle = useAnimatedStyle(() => ({ backgroundColor: interpolateColor(activeAt(pos.get(), myIndex), [0, 1], [OFF, ON]) }));
  const moonStyle = useAnimatedStyle(() => {
    const phase = spin.get() * Math.PI * 2;
    const depth = Math.cos(phase);
    return {
      backgroundColor: interpolateColor(activeAt(pos.get(), myIndex), [0, 1], [OFF, ON]),
      transform: [
        { translateX: Math.sin(phase) * 8 },
        { translateY: depth * 3.2 },
        { scale: 0.65 + 0.55 * ((depth + 1) / 2) },
      ],
      zIndex: depth > 0 ? 2 : 0,
    };
  });

  return (
    <View style={styles.glyph}>
      <Animated.View style={[styles.orbitRing, ringStyle]} />
      <Animated.View style={[styles.orbitCore, coreStyle]} />
      <Animated.View style={[styles.orbitMoon, moonStyle]} />
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    height: 46,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.goldBorder,
    alignItems: 'center',
  },
  thumb: { position: 'absolute', top: 3, bottom: 3, left: 0, borderRadius: radius.pill },
  thumbFill: { ...StyleSheet.absoluteFill, borderRadius: radius.pill },
  segment: { flex: 1, height: '100%', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  label: { ...typography.captionStrong, letterSpacing: 0.4 },
  glyph: { width: ICON, height: ICON, alignItems: 'center', justifyContent: 'center' },
  tile: { position: 'absolute', left: 0, top: 0, width: TILE, height: TILE, borderRadius: 2 },
  orbitRing: {
    position: 'absolute',
    width: ICON,
    height: ICON,
    borderRadius: ICON / 2,
    borderWidth: 1.25,
    transform: [{ scaleY: 0.42 }],
  },
  orbitCore: { position: 'absolute', width: 5, height: 5, borderRadius: 2.5, zIndex: 1 },
  orbitMoon: { position: 'absolute', width: 6, height: 6, borderRadius: 3 },
});
