import { BlurView } from 'expo-blur';
import { Image } from 'expo-image';
import { useState } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, {
  FadeIn,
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
import { colors, radius, spacing, springs, typography } from '@/theme';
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
    <Sheet visible={visible} onClose={onClose} title="Add to Shelf">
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
  onSend,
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
  /** Sends this picture to one of the viewer's rooms. */
  onSend?: (photo: CommunityPhoto) => void;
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
  const showMenu = canSetCover || isForeignPhoto || onSend != null;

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
            {onSend ? (
              <PressableScale
                onPress={() => {
                  setMenuOpen(false);
                  onSend(photo);
                }}
                style={styles.menuItem}
              >
                <Icon name="send-outline" size={16} color={colors.textPrimary} />
                <Text style={styles.menuText}>Send to a room</Text>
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
