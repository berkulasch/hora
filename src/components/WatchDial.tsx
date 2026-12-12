import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  Easing,
  FadeIn,
  FadeOut,
  SharedValue,
  cancelAnimation,
  runOnJS,
  useAnimatedReaction,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Defs, Line, Path, RadialGradient, Stop, Text as SvgText } from 'react-native-svg';
import { Icon } from '@/components/Icon';
import { ShowcaseWatch } from '@/components/WatchShowcase';
import { usePressLift } from '@/components/ui/pressLift';
import { haptics } from '@/lib/haptics';
import { colors, typography, watchType } from '@/theme';
import { formatPriceRange } from '@/utils/format';

type Props = {
  watches: ShowcaseWatch[];
  width: number;
  height: number;
  onPressWatch?: (watchId: string) => void;
  /** Long-press a piece: e.g. send its picture to a room. */
  onLongPressWatch?: (watch: ShowcaseWatch) => void;
};

// Same rhythm as the showcase: one signature curve, no overshoot.
const SIGNATURE = Easing.bezier(0.4, 0, 0.2, 1);
const SNAP_MS = 460;
const ENTER_MS = 900;
const CAPTION_H = 96;
const BEZEL = 0.13; // bezel ring thickness as a share of the dial diameter

/**
 * The shelf as a dive watch seen face-on. The watches sit on the bezel's
 * inner track; turning the bezel with a finger clicks from piece to piece
 * (a haptic detent on each one), and whichever watch reaches the lume pip
 * at 12 fills the dial. Tap a piece on the track to turn it to 12; tap the
 * dial to open the watch. A seconds hand keeps sweeping the minute track.
 */
export function WatchDial({ watches, width, height, onPressWatch, onLongPressWatch }: Props) {
  const reducedMotion = useReducedMotion();
  // Held, the photo in the aperture leans in a touch.
  const face = usePressLift();
  const faceZoom = useAnimatedStyle(() => ({ transform: [{ scale: 1 + face.lift.get() * 0.06 }] }));
  const count = watches.length;
  const step = count > 0 ? 360 / count : 360;

  const D = Math.max(160, Math.min(width - 40, height - CAPTION_H - 24));
  const R = D / 2;
  const bezelW = D * BEZEL;
  const trackR = R - bezelW - D * 0.07; // centre line of the watch track
  const thumb = Math.max(18, Math.min(D * 0.12, ((2 * Math.PI * trackR) / Math.max(count, 1)) * 0.8));
  const faceR = trackR - thumb / 2 - D * 0.022;
  // The photo sits in an aperture about half the dial, not across all of it.
  const photoR = faceR * 0.58;
  const dateW = Math.max(22, faceR * 0.2);

  const [selected, setSelected] = useState(0);
  const rotation = useSharedValue(reducedMotion ? 0 : -48);
  const startRot = useSharedValue(0);
  const startAngle = useSharedValue(0);
  const sweep = useSharedValue(0);

  // Entrance: the bezel is wound into place.
  useEffect(() => {
    if (reducedMotion) return;
    rotation.set(withTiming(0, { duration: ENTER_MS, easing: SIGNATURE }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Ambient: a seconds hand sweeping the minute track, once a minute.
  useEffect(() => {
    if (reducedMotion) return;
    const now = new Date();
    const start = (now.getSeconds() + now.getMilliseconds() / 1000) / 60;
    sweep.set(start);
    sweep.set(
      withTiming(1, { duration: (1 - start) * 60000, easing: Easing.linear }, (done) => {
        if (!done) return;
        sweep.set(0);
        sweep.set(withRepeat(withTiming(1, { duration: 60000, easing: Easing.linear }), -1, false));
      }),
    );
    return () => cancelAnimation(sweep);
  }, [reducedMotion, sweep]);

  // One detent per watch: the haptic tick and the face follow the bezel live.
  useAnimatedReaction(
    () => {
      const raw = Math.round(-rotation.get() / step);
      return ((raw % count) + count) % count;
    },
    (idx, prev) => {
      if (prev === null || idx === prev || count === 0) return;
      runOnJS(setSelected)(idx);
      runOnJS(haptics.select)();
    },
    [count, step],
  );

  function turnTo(index: number) {
    const current = rotation.get();
    const target = -index * step;
    // Shortest way round.
    let delta = (target - current) % 360;
    if (delta > 180) delta -= 360;
    if (delta < -180) delta += 360;
    rotation.set(withTiming(current + delta, { duration: SNAP_MS, easing: SIGNATURE }));
  }

  const cx = width / 2;
  const cy = R;

  const pan = Gesture.Pan()
    .minDistance(6)
    .onBegin((e) => {
      cancelAnimation(rotation);
      startRot.set(rotation.get());
      startAngle.set(Math.atan2(e.y - cy, e.x - cx));
    })
    .onUpdate((e) => {
      const a = Math.atan2(e.y - cy, e.x - cx);
      let diff = ((a - startAngle.get()) * 180) / Math.PI;
      // Unwrap across the ±180° seam so a long turn keeps going.
      if (diff > 180) diff -= 360;
      if (diff < -180) diff += 360;
      startAngle.set(a);
      startRot.set(startRot.get() + diff);
      rotation.set(startRot.get());
    })
    .onFinalize(() => {
      const snapped = Math.round(rotation.get() / step) * step;
      rotation.set(withTiming(snapped, { duration: SNAP_MS, easing: SIGNATURE }));
    });

  const bezelStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${rotation.get()}deg` }] }));
  const sweepStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${sweep.get() * 360}deg` }] }));

  if (count === 0) return null;
  const watch = watches[Math.min(selected, count - 1)];

  return (
    <View style={{ width, height }}>
      <GestureDetector gesture={pan}>
        <View style={{ width, height: D }}>
          <View style={[styles.dial, { left: cx - R, width: D, height: D, borderRadius: R }]}>
            {/* Turning parts: the bezel ring and the watch track. */}
            <Animated.View style={[StyleSheet.absoluteFill, bezelStyle]}>
              <BezelRing size={D} thickness={bezelW} />
              {watches.map((w, i) => {
                const a = ((i * step - 90) * Math.PI) / 180;
                return (
                  <TrackPiece
                    key={w.id}
                    watch={w}
                    size={thumb}
                    left={R + trackR * Math.cos(a) - thumb / 2}
                    top={R + trackR * Math.sin(a) - thumb / 2}
                    rotation={rotation}
                    active={i === selected}
                    onPress={() => (i === selected ? onPressWatch?.(w.watchId) : turnTo(i))}
                    onLongPress={onLongPressWatch ? () => onLongPressWatch(w) : undefined}
                  />
                );
              })}
            </Animated.View>

            {/* Fixed parts: the face showing the selected piece, the seconds hand. */}
            <View
              pointerEvents="box-none"
              style={[styles.plate, { left: R - faceR, top: R - faceR, width: faceR * 2, height: faceR * 2, borderRadius: faceR }]}
            >
              <DialPlate radius={faceR} />

              {/* The piece on show, set into the dial like an aperture. */}
              <Pressable
                onPress={() => onPressWatch?.(watch.watchId)}
                onLongPress={onLongPressWatch ? () => onLongPressWatch(watch) : undefined}
                onPressIn={face.onPressIn}
                onPressOut={face.onPressOut}
                accessibilityRole="button"
                accessibilityLabel={`Open ${watch.brand} ${watch.model}`}
                style={[
                  styles.aperture,
                  { left: faceR - photoR, top: faceR - photoR, width: photoR * 2, height: photoR * 2, borderRadius: photoR },
                ]}
              >
                <Animated.View
                  key={watch.id}
                  entering={FadeIn.duration(320).easing(SIGNATURE)}
                  exiting={FadeOut.duration(200)}
                  style={[StyleSheet.absoluteFill, faceZoom]}
                >
                  {watch.imageUri ? (
                    <Image source={watch.imageUri} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} />
                  ) : (
                    <View style={styles.noPhoto}>
                      <Icon name="watch-outline" size={photoR * 0.8} color={colors.textMuted} />
                    </View>
                  )}
                </Animated.View>
              </Pressable>

              {/* Date window at 3: which piece of the shelf this is. */}
              {count > 1 ? (
                <View
                  pointerEvents="none"
                  style={[
                    styles.dateWindow,
                    {
                      left: faceR + photoR + (faceR * 0.74 - photoR) / 2 - dateW / 2,
                      top: faceR - dateW * 0.36,
                      width: dateW,
                      height: dateW * 0.72,
                    },
                  ]}
                >
                  <Text style={[styles.dateText, { fontSize: dateW * 0.4 }]}>{selected + 1}</Text>
                </View>
              ) : null}
            </View>

            <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, sweepStyle]}>
              <View style={[styles.secondsTip, { left: R - 2, top: bezelW + D * 0.012 }]} />
            </Animated.View>
          </View>

          {/* Lume pip at 12: the watch under it is the one on show. */}
          <View pointerEvents="none" style={[styles.pip, { left: cx - 7, top: -9 }]}>
            <Svg width={14} height={12}>
              <Path d="M1 1 L13 1 L7 11 Z" fill={colors.gold} />
            </Svg>
          </View>
        </View>
      </GestureDetector>

      <View style={styles.caption} key={watch.id}>
        <Animated.Text entering={FadeIn.duration(320).easing(SIGNATURE)} style={styles.brand} numberOfLines={1}>
          {watch.brand}
        </Animated.Text>
        <Animated.Text entering={FadeIn.delay(60).duration(380).easing(SIGNATURE)} style={styles.model} numberOfLines={1}>
          {watch.model}
        </Animated.Text>
        <View style={styles.metaRow}>
          {watch.price != null && watch.price > 0 ? (
            <Animated.Text entering={FadeIn.delay(120).duration(380).easing(SIGNATURE)} style={styles.price}>
              {formatPriceRange(watch.price)}
            </Animated.Text>
          ) : null}
        </View>
      </View>
    </View>
  );
}

/** The fixed dial: a sunburst plate with applied hour indices. */
function DialPlate({ radius: r }: { radius: number }) {
  const rays = Array.from({ length: 90 }, (_, i) => i);
  const hours = Array.from({ length: 12 }, (_, i) => i);
  return (
    <Svg width={r * 2} height={r * 2} style={StyleSheet.absoluteFill}>
      <Defs>
        <RadialGradient id="plate" cx="50%" cy="42%" r="62%">
          <Stop offset="0" stopColor="#24242A" />
          <Stop offset="1" stopColor="#0D0D0F" />
        </RadialGradient>
      </Defs>
      <Circle cx={r} cy={r} r={r} fill="url(#plate)" />
      {/* Sunburst: fine rays that catch the light unevenly. */}
      {rays.map((i) => {
        const a = (i * 4 * Math.PI) / 180;
        return (
          <Line
            key={i}
            x1={r}
            y1={r}
            x2={r + r * Math.cos(a)}
            y2={r + r * Math.sin(a)}
            stroke="#FFFFFF"
            strokeOpacity={0.012 + 0.018 * Math.abs(Math.sin(a + 0.6))}
            strokeWidth={r * 0.03}
          />
        );
      })}
      {hours.map((h) => {
        if (h === 3) return null; // the date window takes 3 o'clock
        const a = ((h * 30 - 90) * Math.PI) / 180;
        const r1 = r * 0.93;
        const r2 = h % 3 === 0 ? r * 0.76 : r * 0.82;
        const w = h % 3 === 0 ? 3 : 2;
        const pts = h === 0 ? [-0.045, 0.045] : [0];
        return pts.map((off, k) => (
          <Line
            key={`${h}-${k}`}
            x1={r + r1 * Math.cos(a + off)}
            y1={r + r1 * Math.sin(a + off)}
            x2={r + r2 * Math.cos(a + off)}
            y2={r + r2 * Math.sin(a + off)}
            stroke={colors.gold}
            strokeOpacity={0.85}
            strokeWidth={w}
            strokeLinecap="round"
          />
        ));
      })}
      <Circle cx={r} cy={r} r={r - 0.5} stroke="rgba(0,0,0,0.7)" strokeWidth={1} fill="none" />
    </Svg>
  );
}

/** Dive bezel: 60 minute marks, batons at the hours, 15/30/45 numerals. */
function BezelRing({ size, thickness }: { size: number; thickness: number }) {
  const r = size / 2;
  const outer = r - 1;
  const ticks = Array.from({ length: 60 }, (_, i) => i);
  const numeralR = r - thickness / 2;
  const fs = Math.max(9, thickness * 0.36);
  return (
    <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
      <Circle cx={r} cy={r} r={r - thickness / 2} stroke={colors.surfaceElevated} strokeWidth={thickness} fill="none" />
      <Circle cx={r} cy={r} r={outer} stroke={colors.goldBorder} strokeWidth={1} fill="none" />
      <Circle cx={r} cy={r} r={r - thickness} stroke="rgba(0,0,0,0.6)" strokeWidth={1} fill="none" />
      {ticks.map((i) => {
        if (i % 15 === 0) return null;
        const a = ((i * 6 - 90) * Math.PI) / 180;
        const hour = i % 5 === 0;
        const len = hour ? thickness * 0.42 : thickness * 0.2;
        const r1 = outer - 3;
        const r2 = r1 - len;
        return (
          <Line
            key={i}
            x1={r + r1 * Math.cos(a)}
            y1={r + r1 * Math.sin(a)}
            x2={r + r2 * Math.cos(a)}
            y2={r + r2 * Math.sin(a)}
            stroke={hour ? colors.gold : colors.textMuted}
            strokeOpacity={hour ? 0.75 : 0.45}
            strokeWidth={hour ? 2 : 1}
            strokeLinecap="round"
          />
        );
      })}
      {['15', '30', '45'].map((n, k) => {
        const deg = (k + 1) * 90;
        const a = ((deg - 90) * Math.PI) / 180;
        const x = r + numeralR * Math.cos(a);
        const y = r + numeralR * Math.sin(a);
        return (
          <SvgText
            key={n}
            x={x}
            y={y + fs * 0.36}
            fontSize={fs}
            fontWeight="600"
            fill={colors.gold}
            fillOpacity={0.8}
            textAnchor="middle"
            transform={`rotate(${deg} ${x} ${y})`}
          >
            {n}
          </SvgText>
        );
      })}
      {/* The bezel's own zero marker. */}
      <Circle cx={r} cy={r - outer + thickness * 0.42} r={thickness * 0.14} fill={colors.gold} />
    </Svg>
  );
}

function TrackPiece({
  watch,
  size,
  left,
  top,
  rotation,
  active,
  onPress,
  onLongPress,
}: {
  watch: ShowcaseWatch;
  size: number;
  left: number;
  top: number;
  rotation: SharedValue<number>;
  active: boolean;
  onPress: () => void;
  onLongPress?: () => void;
}) {
  const press = usePressLift();
  // Counter-rotate so each photo stays upright while the bezel turns; held,
  // the piece rises a little off the track.
  const upright = useAnimatedStyle(() => ({
    transform: [{ rotate: `${-rotation.get()}deg` }, { scale: 1 + press.lift.get() * 0.12 }],
  }));
  const rimStyle = useAnimatedStyle(() => ({ opacity: press.lift.get() }));
  return (
    <Animated.View style={[{ position: 'absolute', left, top, width: size, height: size }, upright]}>
      <Pressable
        onPress={onPress}
        onLongPress={onLongPress}
        onPressIn={press.onPressIn}
        onPressOut={press.onPressOut}
        hitSlop={4}
        accessibilityRole="button"
        accessibilityLabel={`${watch.brand} ${watch.model}`}
        style={[
          styles.piece,
          { width: size, height: size, borderRadius: size / 2 },
          active && styles.pieceActive,
        ]}
      >
        {watch.imageUri ? (
          <Image source={watch.imageUri} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} />
        ) : (
          <View style={styles.noPhoto}>
            <Icon name="watch-outline" size={size * 0.5} color={colors.textMuted} />
          </View>
        )}
      </Pressable>
      <Animated.View
        pointerEvents="none"
        style={[styles.rim, { width: size, height: size, borderRadius: size / 2 }, rimStyle]}
      />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  rim: {
    position: 'absolute',
    top: 0,
    left: 0,
    borderWidth: 1.5,
    borderColor: colors.gold,
    shadowColor: colors.gold,
    shadowOpacity: 0.6,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 0 },
  },
  dial: {
    position: 'absolute',
    top: 0,
    backgroundColor: '#0E0E10',
    shadowColor: '#000',
    shadowOpacity: 0.6,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 10 },
  },
  plate: { position: 'absolute', overflow: 'hidden', backgroundColor: '#121214' },
  aperture: {
    position: 'absolute',
    overflow: 'hidden',
    backgroundColor: colors.surface,
    borderWidth: 1.5,
    borderColor: colors.gold,
    shadowColor: '#000',
    shadowOpacity: 0.8,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
  },
  dateWindow: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 3,
    backgroundColor: '#E9E4D8',
    borderWidth: 1,
    borderColor: colors.goldMuted,
  },
  dateText: { ...typography.money, color: '#141414', lineHeight: undefined, includeFontPadding: false },
  noPhoto: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  piece: {
    overflow: 'hidden',
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.12)',
    opacity: 0.72,
  },
  pieceActive: { opacity: 1, borderWidth: 1.5, borderColor: colors.gold },
  secondsTip: { position: 'absolute', width: 4, height: 4, borderRadius: 2, backgroundColor: colors.gold },
  pip: { position: 'absolute' },
  caption: { alignItems: 'center', marginTop: 18, gap: 2, paddingHorizontal: 24 },
  brand: { ...watchType.lg.brand, textAlign: 'center' },
  model: { ...watchType.lg.model, fontSize: 22, lineHeight: 27, textAlign: 'center' },
  metaRow: { flexDirection: 'row', alignItems: 'baseline', gap: 10, marginTop: 2 },
  price: { ...typography.money, fontSize: 15, lineHeight: 20 },
});
