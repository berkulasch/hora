import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { ZoomIn } from 'react-native-reanimated';
import { Icon, IconName } from '@/components/Icon';
import { ConfirmSheet, MessageSheet } from '@/components/ConfirmSheet';
import { PrimaryButton } from '@/components/PrimaryButton';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { TextField } from '@/components/TextField';
import { Card } from '@/components/ui/Card';
import { FadeInView } from '@/components/ui/FadeInView';
import { PressableScale } from '@/components/ui/PressableScale';
import { Sheet } from '@/components/ui/Sheet';
import { COLLECTION_COLORS, COLLECTION_ICONS, collectionIcon } from '@/constants/collectionStyles';
import { useAuth } from '@/hooks/useAuth';
import { useCollection } from '@/hooks/useCollection';
import { useUserCollections } from '@/hooks/useUserCollections';
import {
  deleteUserCollection,
  setCollectionVisibility,
  updateUserCollection,
} from '@/services/userCollections';
import { colors, fonts, radius, spacing, springs, typography } from '@/theme';
import { UserCollection } from '@/types';

/**
 * Keeps the last non-null value around so a sheet's content stays rendered
 * while it animates closed (its target is already null by then).
 */
function useRetained<T>(value: T | null): T | null {
  const [kept, setKept] = useState(value);
  if (value != null && value !== kept) setKept(value);
  return value ?? kept;
}

function watchCount(n: number) {
  return `${n} watch${n !== 1 ? 'es' : ''}`;
}

export default function ManageCollectionsScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const { items: collectionItems } = useCollection();
  const { items: userCollections, loading } = useUserCollections();

  // Menu sheet state
  const [menuTarget, setMenuTarget] = useState<UserCollection | null>(null);

  // Action sub-sheet states
  const [renameTarget, setRenameTarget] = useState<UserCollection | null>(null);
  const [iconTarget, setIconTarget] = useState<UserCollection | null>(null);
  const [colorTarget, setColorTarget] = useState<UserCollection | null>(null);

  // Rename input buffer
  const [renameInput, setRenameInput] = useState('');

  // Optimistic delete tracking — hides a collection immediately while the
  // Firestore delete is in flight, and reverts if it fails.
  const [deletingIds, setDeletingIds] = useState<Set<string>>(new Set());
  const [deleteTarget, setDeleteTarget] = useState<UserCollection | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Visual-only: reflect a tapped icon/colour immediately while the update
  // is in flight. Cleared whenever a picker opens for a new target.
  const [pickedIcon, setPickedIcon] = useState<string | null>(null);
  const [pickedColor, setPickedColor] = useState<string | null>(null);
  const [lastIconTarget, setLastIconTarget] = useState(iconTarget);
  if (iconTarget !== lastIconTarget) {
    setLastIconTarget(iconTarget);
    setPickedIcon(null);
  }
  const [lastColorTarget, setLastColorTarget] = useState(colorTarget);
  if (colorTarget !== lastColorTarget) {
    setLastColorTarget(colorTarget);
    setPickedColor(null);
  }

  const shownMenu = useRetained(menuTarget);
  const shownIcon = useRetained(iconTarget);
  const shownColor = useRetained(colorTarget);

  function countForCollection(colId: string) {
    return collectionItems.filter((i) => i.collectionId === colId).length;
  }

  function openMenu(col: UserCollection) {
    setMenuTarget(col);
  }

  function closeMenu() {
    setMenuTarget(null);
  }

  function openRename(col: UserCollection) {
    setRenameInput(col.name);
    setRenameTarget(col);
    closeMenu();
  }

  function openIconPicker(col: UserCollection) {
    setIconTarget(col);
    closeMenu();
  }

  function openColorPicker(col: UserCollection) {
    setColorTarget(col);
    closeMenu();
  }

  async function handleTogglePin(col: UserCollection) {
    if (!user) return;
    closeMenu();
    await updateUserCollection(user.uid, col.id, { pinned: !col.pinned } as never);
  }

  async function handleToggleVisibility(col: UserCollection) {
    if (!user) return;
    closeMenu();
    await setCollectionVisibility(user.uid, col.id, !col.isPublic);
  }

  function handleDeletePrompt(col: UserCollection) {
    closeMenu();
    setDeleteTarget(col);
  }

  async function handleDeleteConfirm() {
    if (!user || !deleteTarget) return;
    const col = deleteTarget;
    setDeleteTarget(null);
    setDeletingIds((prev) => new Set(prev).add(col.id));
    try {
      await deleteUserCollection(user.uid, col.id);
    } catch (e) {
      setDeletingIds((prev) => {
        const next = new Set(prev);
        next.delete(col.id);
        return next;
      });
      setErrorMessage(e instanceof Error ? e.message : 'Could not delete collection.');
    }
  }

  async function handleRenameConfirm() {
    if (!user || !renameTarget) return;
    const trimmed = renameInput.trim();
    if (!trimmed) return;
    await updateUserCollection(user.uid, renameTarget.id, { name: trimmed });
    setRenameTarget(null);
  }

  async function handleIconSelect(col: UserCollection, iconKey: string) {
    if (!user) return;
    await updateUserCollection(user.uid, col.id, { icon: iconKey });
    setIconTarget(null);
  }

  async function handleColorSelect(col: UserCollection, color: string) {
    if (!user) return;
    await updateUserCollection(user.uid, col.id, { color });
    setColorTarget(null);
  }

  // Pinned collections first, then by createdAt
  const sorted = [...userCollections]
    .filter((c) => !deletingIds.has(c.id))
    .sort((a, b) => {
      if (a.pinned && !b.pinned) return -1;
      if (!a.pinned && b.pinned) return 1;
      return a.createdAt - b.createdAt;
    });

  const activeIcon = pickedIcon ?? shownIcon?.icon;
  const activeColor = pickedColor ?? shownColor?.color;

  return (
    <Screen padded={false}>
      <ScreenHeader
        eyebrow="Your shelf"
        title="Collections"
        onBack={() => router.back()}
        actions={[
          {
            icon: 'add',
            onPress: () => router.push('/collections/create' as never),
            accessibilityLabel: 'Create collection',
          },
        ]}
      />

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* All Watches (system collection, cannot be deleted) */}
        <FadeInView index={0}>
          <Card>
            <View style={styles.row}>
              <View style={[styles.ring, { borderColor: colors.goldBorder, backgroundColor: colors.goldWash }]}>
                <Icon name="grid-outline" size={20} color={colors.gold} />
              </View>
              <View style={styles.rowText}>
                <Text style={styles.rowName} numberOfLines={1}>
                  All Watches
                </Text>
                <Text style={styles.rowMeta}>{watchCount(collectionItems.length)}</Text>
              </View>
              <View style={styles.systemTag}>
                <Icon name="lock-closed-outline" size={11} color={colors.textMuted} />
                <Text style={styles.systemTagText}>Default</Text>
              </View>
            </View>
          </Card>
        </FadeInView>

        {sorted.length > 0 && !loading ? (
          <FadeInView index={1}>
            <Text style={styles.sectionEyebrow}>Your collections</Text>
          </FadeInView>
        ) : null}

        {/* User-created collections */}
        {loading ? null : sorted.map((col, i) => {
          const count = countForCollection(col.id);
          return (
            <FadeInView key={col.id} index={i + 2}>
              <Card onPress={() => openMenu(col)} highlighted={col.pinned}>
                <View style={styles.row}>
                  <View style={[styles.ring, { borderColor: col.color, backgroundColor: col.color + '1A' }]}>
                    <Icon name={collectionIcon(col.icon)} size={20} color={col.color} />
                  </View>
                  <View style={styles.rowText}>
                    <Text style={styles.rowName} numberOfLines={1}>
                      {col.name}
                    </Text>
                    <View style={styles.metaRow}>
                      <View style={[styles.dot, { backgroundColor: col.color }]} />
                      <Text style={styles.rowMeta}>{watchCount(count)}</Text>
                      {col.pinned && (
                        <>
                          <View style={styles.metaSep} />
                          <Icon name="pin" size={11} color={colors.gold} />
                          <Text style={[styles.rowMeta, styles.metaGold]}>Pinned</Text>
                        </>
                      )}
                      {col.isPublic && (
                        <>
                          <View style={styles.metaSep} />
                          <Icon name="globe-outline" size={11} color={colors.textMuted} />
                          <Text style={styles.rowMeta}>Public</Text>
                        </>
                      )}
                    </View>
                  </View>
                  <PressableScale
                    onPress={() => openMenu(col)}
                    scaleTo={0.88}
                    hitSlop={8}
                    style={styles.menuBtn}
                    accessibilityRole="button"
                    accessibilityLabel={`Options for ${col.name}`}
                  >
                    <Icon name="ellipsis-horizontal" size={18} color={colors.goldLight} />
                  </PressableScale>
                </View>
              </Card>
            </FadeInView>
          );
        })}

        {/* Create button */}
        <FadeInView index={sorted.length + 2}>
          <PressableScale
            onPress={() => router.push('/collections/create' as never)}
            scaleTo={0.98}
            style={styles.createBtn}
            accessibilityRole="button"
          >
            <Icon name="add-circle-outline" size={18} color={colors.gold} />
            <Text style={styles.createBtnText}>Create new collection</Text>
          </PressableScale>
        </FadeInView>
      </ScrollView>

      {/* ── Main options sheet ── */}
      <Sheet
        visible={menuTarget != null}
        onClose={closeMenu}
        eyebrow="Collection"
        title={shownMenu?.name}
      >
        {shownMenu && (
          <View style={styles.optionList}>
            <ActionRow
              icon="pencil-outline"
              label="Rename"
              onPress={() => openRename(shownMenu)}
            />
            <ActionRow
              icon="shapes-outline"
              label="Change icon"
              onPress={() => openIconPicker(shownMenu)}
            />
            <ActionRow
              icon="color-palette-outline"
              label="Change colour"
              onPress={() => openColorPicker(shownMenu)}
            />
            <ActionRow
              icon={shownMenu.pinned ? 'pin' : 'pin-outline'}
              label={shownMenu.pinned ? 'Unpin collection' : 'Pin collection'}
              onPress={() => handleTogglePin(shownMenu)}
            />
            <ActionRow
              icon={shownMenu.isPublic ? 'globe' : 'globe-outline'}
              label={shownMenu.isPublic ? 'Make private' : 'Make public'}
              onPress={() => handleToggleVisibility(shownMenu)}
            />
            <ActionRow
              icon="trash-outline"
              label="Delete collection"
              destructive
              onPress={() => handleDeletePrompt(shownMenu)}
            />
          </View>
        )}
      </Sheet>

      {/* ── Rename sheet ── */}
      <Sheet
        visible={renameTarget != null}
        onClose={() => setRenameTarget(null)}
        eyebrow="Collection"
        title="Rename"
      >
        <TextField
          label="Name"
          value={renameInput}
          onChangeText={(t) => setRenameInput(t.slice(0, 30))}
          placeholder="Collection name"
          autoFocus
          maxLength={30}
          returnKeyType="done"
          onSubmitEditing={handleRenameConfirm}
        />
        <Text style={styles.charCount}>{renameInput.length}/30</Text>
        <PrimaryButton
          label="Save"
          onPress={handleRenameConfirm}
          disabled={!renameInput.trim()}
          style={styles.sheetButton}
        />
      </Sheet>

      {/* ── Icon picker sheet ── */}
      <Sheet
        visible={iconTarget != null}
        onClose={() => setIconTarget(null)}
        eyebrow={shownIcon?.name}
        title="Change icon"
      >
        <View style={styles.swatchRow}>
          {COLLECTION_ICONS.map(({ key, icon }) => {
            const active = activeIcon === key;
            const tint = shownIcon?.color ?? colors.gold;
            return (
              <PressableScale
                key={key}
                onPress={() => {
                  if (!iconTarget) return;
                  setPickedIcon(key);
                  handleIconSelect(iconTarget, key);
                }}
                haptic="select"
                scaleTo={0.9}
                accessibilityRole="radio"
                accessibilityLabel={key}
                accessibilityState={{ selected: active }}
                style={[styles.swatchRing, active && styles.swatchRingActive]}
              >
                <View style={[styles.iconSwatch, active && { backgroundColor: tint + '1F', borderColor: tint }]}>
                  <Icon name={icon} size={22} color={active ? tint : colors.textSecondary} />
                </View>
                {active ? (
                  <Animated.View
                    entering={ZoomIn.springify().damping(springs.bouncy.damping)}
                    style={styles.swatchCheck}
                  >
                    <Icon name="checkmark" size={10} color={colors.textInverse} />
                  </Animated.View>
                ) : null}
              </PressableScale>
            );
          })}
        </View>
      </Sheet>

      {/* ── Color picker sheet ── */}
      <Sheet
        visible={colorTarget != null}
        onClose={() => setColorTarget(null)}
        eyebrow={shownColor?.name}
        title="Change colour"
      >
        <View style={styles.swatchRow}>
          {COLLECTION_COLORS.map((color) => {
            const active = activeColor === color;
            return (
              <PressableScale
                key={color}
                onPress={() => {
                  if (!colorTarget) return;
                  setPickedColor(color);
                  handleColorSelect(colorTarget, color);
                }}
                haptic="select"
                scaleTo={0.9}
                accessibilityRole="radio"
                accessibilityLabel={`Colour ${color}`}
                accessibilityState={{ selected: active }}
                style={[styles.swatchRing, active && styles.swatchRingActive]}
              >
                <View style={[styles.colorSwatch, { backgroundColor: color }]}>
                  {active ? (
                    <Animated.View entering={ZoomIn.springify().damping(springs.bouncy.damping)}>
                      <Icon name="checkmark" size={16} color={colors.textInverse} />
                    </Animated.View>
                  ) : null}
                </View>
              </PressableScale>
            );
          })}
        </View>
      </Sheet>

      {/* ── Delete confirmation ── */}
      <ConfirmSheet
        visible={deleteTarget != null}
        title="Delete collection?"
        message={
          deleteTarget
            ? `"${deleteTarget.name}" will be deleted. Watches in it will remain in your All Watches.`
            : undefined
        }
        confirmLabel="Delete"
        destructive
        onConfirm={handleDeleteConfirm}
        onCancel={() => setDeleteTarget(null)}
      />

      {/* ── Error notice ── */}
      <MessageSheet
        visible={errorMessage != null}
        title="Delete failed"
        message={errorMessage ?? undefined}
        onClose={() => setErrorMessage(null)}
      />
    </Screen>
  );
}

function ActionRow({
  icon,
  label,
  destructive = false,
  onPress,
}: {
  icon: IconName;
  label: string;
  destructive?: boolean;
  onPress: () => void;
}) {
  const tint = destructive ? colors.danger : colors.goldLight;
  return (
    <PressableScale
      onPress={onPress}
      haptic={destructive ? 'warning' : 'tap'}
      scaleTo={0.98}
      accessibilityRole="button"
      style={[styles.option, destructive && styles.optionDestructive]}
    >
      <View style={[styles.optionIcon, { borderColor: destructive ? colors.danger : colors.goldBorder }]}>
        <Icon name={icon} size={16} color={tint} />
      </View>
      <Text style={[styles.optionLabel, destructive && styles.optionLabelDestructive]}>{label}</Text>
      {destructive ? null : <Icon name="chevron-forward" size={16} color={colors.textMuted} />}
    </PressableScale>
  );
}

const SWATCH_RING = 54;

const styles = StyleSheet.create({
  content: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xxxl, gap: spacing.md },

  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  ring: {
    width: 46,
    height: 46,
    borderRadius: 23,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowText: { flex: 1, gap: 3 },
  rowName: { fontFamily: fonts.displaySemiBold, fontSize: 22, lineHeight: 26, color: colors.textPrimary },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  dot: { width: 6, height: 6, borderRadius: 3 },
  metaSep: { width: 2, height: 2, borderRadius: 1, backgroundColor: colors.textMuted, marginHorizontal: 3 },
  rowMeta: { ...typography.caption, fontSize: 12, color: colors.textMuted },
  metaGold: { color: colors.goldLight },
  systemTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: spacing.sm,
    height: 24,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  systemTagText: { ...typography.micro, fontSize: 9, color: colors.textMuted },
  menuBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.goldBorder,
    backgroundColor: colors.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionEyebrow: { ...typography.eyebrow, marginTop: spacing.md },
  createBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    borderWidth: 1,
    borderColor: colors.goldBorder,
    borderStyle: 'dashed',
    borderRadius: radius.lg,
    padding: spacing.lg,
    marginTop: spacing.sm,
    backgroundColor: colors.goldWash,
  },
  createBtnText: { ...typography.label, color: colors.gold },

  // Sheets
  optionList: { gap: spacing.sm },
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
  optionDestructive: { backgroundColor: colors.dangerSubtle, borderColor: colors.dangerSubtle },
  optionIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionLabel: { ...typography.bodyStrong, flex: 1, color: colors.textPrimary },
  optionLabelDestructive: { color: colors.danger },
  charCount: { ...typography.micro, color: colors.textMuted, textAlign: 'right', marginTop: spacing.xs },
  sheetButton: { marginTop: spacing.xl },

  swatchRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: spacing.md },
  swatchRing: {
    width: SWATCH_RING,
    height: SWATCH_RING,
    borderRadius: SWATCH_RING / 2,
    borderWidth: 1.5,
    borderColor: colors.transparent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  swatchRingActive: { borderColor: colors.gold },
  iconSwatch: {
    width: SWATCH_RING - 10,
    height: SWATCH_RING - 10,
    borderRadius: (SWATCH_RING - 10) / 2,
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  swatchCheck: {
    position: 'absolute',
    top: -1,
    right: -1,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: colors.gold,
    borderWidth: 2,
    borderColor: colors.bgElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  colorSwatch: {
    width: SWATCH_RING - 12,
    height: SWATCH_RING - 12,
    borderRadius: (SWATCH_RING - 12) / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
