import { BlurView } from 'expo-blur';
import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import {
  LayoutChangeEvent,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, {
  FadeIn,
  FadeInDown,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  ZoomIn,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Aperture } from '@/components/Aperture';
import { Icon, IconName } from '@/components/Icon';
import { PrimaryButton } from '@/components/PrimaryButton';
import { HeaderIconButton } from '@/components/ScreenHeader';
import { PressableScale } from '@/components/ui/PressableScale';
import { Sheet } from '@/components/ui/Sheet';
import { collectionIcon } from '@/constants/collectionStyles';
import { ToastViewport } from '@/components/ui/Toast';
import { haptics } from '@/lib/haptics';
import { colors, fonts, radius, spacing, springs, typography } from '@/theme';
import { CommunityPhoto, UserCollection } from '@/types';

// ─── Select collection ────────────────────────────────────────────────────────

function OptionRow({
  label,
  icon,
  tint,
  selected,
  onPress,
}: {
  label: string;
  icon: IconName;
  tint: string;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <PressableScale
      onPress={onPress}
      haptic="select"
      scaleTo={0.98}
      style={[styles.option, selected && styles.optionActive]}
      accessibilityRole="radio"
      accessibilityState={{ selected }}
    >
      <View style={[styles.optionIcon, { borderColor: tint }]}>
        <Icon name={icon} size={16} color={tint} />
      </View>
      <Text style={styles.optionName}>{label}</Text>
      {selected ? (
        <Animated.View entering={ZoomIn.springify().damping(springs.bouncy.damping)}>
          <Icon name="checkmark-circle" size={20} color={colors.gold} />
        </Animated.View>
      ) : (
        <View style={styles.radio} />
      )}
    </PressableScale>
  );
}

export function SelectCollectionSheet({
  visible,
  collections,
  selected,
  onSelect,
  onConfirm,
  onClose,
  onCreateNew,
}: {
  visible: boolean;
  collections: UserCollection[];
  selected: string | null;
  onSelect: (id: string | null) => void;
  onConfirm: (collectionId: string | null) => void;
  onClose: () => void;
  onCreateNew: () => void;
}) {
  return (
    <Sheet visible={visible} onClose={onClose} eyebrow="Your shelf" title="Add to Shelf">
      <Text style={styles.sub}>Always added to All Watches. Optionally place it in a collection.</Text>
      <ScrollView style={styles.list} showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm }}>
        <OptionRow
          label="All Watches"
          icon="apps-outline"
          tint={colors.textSecondary}
          selected={selected === null}
          onPress={() => onSelect(null)}
        />
        {collections.map((c) => (
          <OptionRow
            key={c.id}
            label={c.name}
            icon={collectionIcon(c.icon)}
            tint={c.color}
            selected={selected === c.id}
            onPress={() => onSelect(c.id)}
          />
        ))}
        <PressableScale onPress={onCreateNew} style={styles.createRow} accessibilityRole="button">
          <Icon name="add-circle-outline" size={18} color={colors.gold} />
          <Text style={styles.createText}>Create a new collection</Text>
        </PressableScale>
      </ScrollView>
      <PrimaryButton label="Add to my shelf" onPress={() => onConfirm(selected)} style={{ marginTop: spacing.lg }} />
    </Sheet>
  );
}

// ─── Rate (scrub 0–10) ────────────────────────────────────────────────────────

const THUMB = 34;

function RatingScrubber({ value, onChange, disabled }: { value: number | null; onChange: (v: number) => void; disabled: boolean }) {
  const [width, setWidth] = useState(0);
  const x = useSharedValue(0);
  const last = useSharedValue(value ?? -1);
  const usable = Math.max(1, width - THUMB);

  useEffect(() => {
    if (!width) return;
    x.set(withSpring(((value ?? 0) / 10) * usable, springs.snappy));
    last.set(value ?? -1);
  }, [value, width, usable, x, last]);

  const emit = (v: number) => {
    haptics.select();
    onChange(v);
  };

  const update = (px: number) => {
    'worklet';
    const clamped = Math.min(Math.max(px - THUMB / 2, 0), usable);
    const v = Math.round((clamped / usable) * 10);
    x.set(clamped);
    if (v !== last.get()) {
      last.set(v);
      runOnJS(emit)(v);
    }
  };

  const settle = () => {
    'worklet';
    x.set(withSpring((Math.max(0, last.get()) / 10) * usable, springs.snappy));
  };

  const pan = Gesture.Pan()
    .enabled(!disabled)
    .onBegin((e) => update(e.x))
    .onUpdate((e) => update(e.x))
    .onFinalize(() => settle());

  const thumbStyle = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }] }));
  const fillStyle = useAnimatedStyle(() => ({ width: x.get() + THUMB / 2 }));

  return (
    <GestureDetector gesture={pan}>
      <View
        style={styles.scrubber}
        onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}
        accessibilityRole="adjustable"
        accessibilityValue={{ min: 0, max: 10, now: value ?? undefined }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) => {
          const cur = value ?? 0;
          if (e.nativeEvent.actionName === 'increment') onChange(Math.min(10, cur + 1));
          if (e.nativeEvent.actionName === 'decrement') onChange(Math.max(0, cur - 1));
        }}
      >
        <View style={styles.track}>
          <Animated.View style={[styles.trackFill, fillStyle]} />
        </View>
        <View style={styles.ticks} pointerEvents="none">
          {Array.from({ length: 11 }, (_, k) => (
            <View key={k} style={[styles.tick, value != null && k <= value && styles.tickOn]} />
          ))}
        </View>
        {width > 0 && <Animated.View style={[styles.thumb, thumbStyle]} pointerEvents="none" />}
      </View>
    </GestureDetector>
  );
}

export function RateWatchSheet({
  visible,
  current,
  busy,
  onSelect,
  onClear,
  onClose,
}: {
  visible: boolean;
  current: number | null;
  busy: boolean;
  onSelect: (v: number) => void;
  onClear: () => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState<number | null>(current);
  // Reset the draft each time the sheet opens (adjust-state-on-prop-change).
  const [wasVisible, setWasVisible] = useState(visible);
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible) setDraft(current);
  }

  return (
    <Sheet visible={visible} onClose={onClose} dismissible={!busy} eyebrow="Your verdict" title="Rate this watch">
      <View style={styles.scoreWrap}>
        <Animated.Text key={draft ?? 'none'} entering={FadeInDown.duration(180)} style={styles.score}>
          {draft ?? '–'}
        </Animated.Text>
        <Text style={styles.scoreOf}>/ 10</Text>
      </View>
      <Text style={styles.scrubHint}>Slide to choose a score</Text>
      <RatingScrubber value={draft} onChange={setDraft} disabled={busy} />
      <View style={styles.actions}>
        {current != null ? (
          <PrimaryButton label="Remove" variant="secondary" onPress={onClear} disabled={busy} style={{ flex: 1 }} />
        ) : null}
        <PrimaryButton
          label={current != null ? 'Update rating' : 'Save rating'}
          onPress={() => {
            if (draft != null) onSelect(draft);
          }}
          loading={busy}
          disabled={draft == null}
          style={{ flex: current != null ? 1.4 : 1 }}
        />
      </View>
    </Sheet>
  );
}

// ─── Edit market price ────────────────────────────────────────────────────────

export function EditMarketPriceSheet({
  visible,
  currentPrice,
  currency,
  busy,
  onSubmit,
  onClose,
}: {
  visible: boolean;
  currentPrice: number;
  currency: string;
  busy: boolean;
  onSubmit: (priceUsd: number) => void;
  onClose: () => void;
}) {
  const [raw, setRaw] = useState(currentPrice > 0 ? String(currentPrice) : '');
  const [focused, setFocused] = useState(false);
  const [wasVisible, setWasVisible] = useState(visible);
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible) setRaw(currentPrice > 0 ? String(currentPrice) : '');
  }

  const parsed = Number(raw.replace(/[^0-9.]/g, ''));
  const valid = Number.isFinite(parsed) && parsed > 0 && parsed < 10_000_000;

  return (
    <Sheet visible={visible} onClose={onClose} dismissible={!busy} eyebrow="Market value" title="Edit price">
      <Text style={styles.sub}>
        Everyone sees this as the shared market value for this reference. Your update stays attributed to you.
      </Text>
      <View style={[styles.priceField, focused && styles.priceFieldFocused]}>
        <Text style={styles.priceCurrency}>{currency}</Text>
        <TextInput
          value={raw}
          onChangeText={setRaw}
          placeholder="0"
          placeholderTextColor={colors.textMuted}
          keyboardType="numeric"
          style={styles.priceInput}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          autoFocus
          selectionColor={colors.gold}
        />
      </View>
      <View style={styles.actions}>
        <PrimaryButton label="Cancel" variant="secondary" onPress={onClose} disabled={busy} style={{ flex: 1 }} />
        <PrimaryButton
          label="Save price"
          onPress={() => {
            if (valid) onSubmit(Math.round(parsed));
          }}
          loading={busy}
          disabled={!valid}
          style={{ flex: 1.4 }}
        />
      </View>
    </Sheet>
  );
}

// ─── Photo viewer ─────────────────────────────────────────────────────────────

export function PhotoViewerModal({
  visible,
  photo,
  isCover,
  canSetCover,
  settingCover,
  viewerUid,
  onClose,
  onSetCover,
  onHide,
  onReport,
}: {
  visible: boolean;
  photo: CommunityPhoto | null;
  isCover: boolean;
  canSetCover: boolean;
  settingCover: boolean;
  viewerUid: string | undefined;
  onClose: () => void;
  onSetCover: () => void;
  onHide: (photoId: string) => void;
  onReport: (photoId: string) => void;
}) {
  const insets = useSafeAreaInsets();
  const [menuOpen, setMenuOpen] = useState(false);
  const [wasVisible, setWasVisible] = useState(visible);
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (!visible) setMenuOpen(false);
  }

  if (!photo) return null;

  const isForeignPhoto = viewerUid != null && photo.userId !== viewerUid;
  const showMenu = canSetCover || isForeignPhoto;

  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <GestureHandlerRootView style={styles.viewer}>
        {Platform.OS === 'ios' ? <BlurView intensity={60} tint="dark" style={StyleSheet.absoluteFill} /> : null}
        <View style={[StyleSheet.absoluteFill, styles.viewerDim]} />
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close photo" />

        <Animated.View entering={ZoomIn.springify().damping(springs.gentle.damping)} style={styles.viewerImageWrap} pointerEvents="none">
          <Image source={photo.imageUrl} style={styles.viewerImage} contentFit="contain" transition={200} />
        </Animated.View>

        <View style={[styles.viewerTop, { top: insets.top + spacing.sm }]}>
          <HeaderIconButton icon="close" variant="glass" onPress={onClose} accessibilityLabel="Close" />
          {isCover ? (
            <View style={styles.viewerCover}>
              <Icon name="checkmark-circle" size={12} color={colors.textInverse} />
              <Text style={styles.viewerCoverText}>Current cover</Text>
            </View>
          ) : (
            <View style={{ flex: 1 }} />
          )}
          {showMenu ? (
            <HeaderIconButton
              icon="ellipsis-horizontal"
              variant="glass"
              onPress={() => setMenuOpen((v) => !v)}
              accessibilityLabel="Photo options"
            />
          ) : null}
        </View>

        {menuOpen ? (
          <Animated.View entering={FadeIn.duration(160)} style={[styles.menu, { top: insets.top + 64 }]}>
            {canSetCover ? (
              <PressableScale
                onPress={() => {
                  setMenuOpen(false);
                  onSetCover();
                }}
                disabled={isCover || settingCover}
                style={styles.menuItem}
              >
                {settingCover ? (
                  <Aperture size={16} motion="loading" />
                ) : (
                  <Icon name={isCover ? 'checkmark-circle' : 'image-outline'} size={16} color={isCover ? colors.gold : colors.textPrimary} />
                )}
                <Text style={styles.menuText}>{isCover ? 'Current cover' : 'Set as shelf cover'}</Text>
              </PressableScale>
            ) : null}
            {isForeignPhoto ? (
              <>
                <PressableScale
                  onPress={() => {
                    setMenuOpen(false);
                    onHide(photo.id);
                    onClose();
                  }}
                  style={styles.menuItem}
                >
                  <Icon name="close" size={16} color={colors.textPrimary} />
                  <Text style={styles.menuText}>Hide this photo</Text>
                </PressableScale>
                <PressableScale
                  onPress={() => {
                    setMenuOpen(false);
                    onReport(photo.id);
                  }}
                  haptic="warning"
                  style={styles.menuItem}
                >
                  <Icon name="alert-circle-outline" size={16} color={colors.danger} />
                  <Text style={[styles.menuText, { color: colors.danger }]}>Report</Text>
                </PressableScale>
              </>
            ) : null}
          </Animated.View>
        ) : null}
        <ToastViewport />
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  sub: { ...typography.body, color: colors.textSecondary, marginTop: -spacing.sm, marginBottom: spacing.lg },
  list: { maxHeight: 340 },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  optionActive: { borderColor: colors.goldBorder, backgroundColor: colors.goldWash },
  optionIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionName: { ...typography.bodyStrong, flex: 1, color: colors.textPrimary },
  radio: { width: 20, height: 20, borderRadius: 10, borderWidth: 1, borderColor: colors.border },
  createRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.md, paddingHorizontal: spacing.xs },
  createText: { ...typography.label, color: colors.gold },

  scoreWrap: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'center', gap: 6, marginTop: spacing.sm },
  score: { fontFamily: fonts.displaySemiBold, fontSize: 88, lineHeight: 92, color: colors.textPrimary, minWidth: 80, textAlign: 'center' },
  scoreOf: { ...typography.heading, color: colors.textMuted },
  scrubHint: { ...typography.micro, color: colors.textMuted, textAlign: 'center', marginBottom: spacing.lg },
  scrubber: { height: 48, justifyContent: 'center', marginBottom: spacing.xl },
  track: {
    position: 'absolute',
    left: THUMB / 2,
    right: THUMB / 2,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.border,
    overflow: 'hidden',
  },
  trackFill: { position: 'absolute', left: -THUMB / 2, top: 0, bottom: 0, backgroundColor: colors.gold },
  ticks: {
    position: 'absolute',
    left: THUMB / 2,
    right: THUMB / 2,
    top: 34,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  tick: { width: 1, height: 6, backgroundColor: colors.border },
  tickOn: { backgroundColor: colors.goldMuted },
  thumb: {
    position: 'absolute',
    left: 0,
    width: THUMB,
    height: THUMB,
    borderRadius: THUMB / 2,
    backgroundColor: colors.goldLight,
    borderWidth: 3,
    borderColor: colors.bgElevated,
    shadowColor: colors.gold,
    shadowOpacity: 0.5,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 0 },
    elevation: 4,
  },
  actions: { flexDirection: 'row', gap: spacing.md },

  priceField: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: spacing.md,
    paddingBottom: spacing.sm,
    marginBottom: spacing.xl,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  priceFieldFocused: { borderBottomColor: colors.gold },
  priceCurrency: { ...typography.label, color: colors.goldMuted },
  priceInput: {
    flex: 1,
    fontFamily: fonts.displaySemiBold,
    fontSize: 44,
    color: colors.textPrimary,
    paddingVertical: 0,
    fontVariant: ['tabular-nums'],
  },

  viewer: { flex: 1, justifyContent: 'center' },
  viewerDim: { backgroundColor: Platform.OS === 'ios' ? 'rgba(6,6,7,0.6)' : 'rgba(6,6,7,0.94)' },
  viewerImageWrap: { width: '100%', height: '72%' },
  viewerImage: { width: '100%', height: '100%' },
  viewerTop: { position: 'absolute', left: spacing.lg, right: spacing.lg, flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  viewerCover: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    alignSelf: 'center',
    marginHorizontal: 'auto',
    paddingHorizontal: spacing.md,
    height: 28,
    borderRadius: radius.pill,
    backgroundColor: colors.gold,
  },
  viewerCoverText: { ...typography.micro, fontSize: 10, color: colors.textInverse },
  menu: {
    position: 'absolute',
    right: spacing.lg,
    minWidth: 220,
    padding: spacing.xs,
    borderRadius: radius.lg,
    backgroundColor: colors.surfaceOverlay,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.goldBorder,
  },
  menuItem: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md, paddingHorizontal: spacing.md },
  menuText: { ...typography.body, color: colors.textPrimary },
});
