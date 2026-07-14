import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { ConfirmSheet, MessageSheet } from '@/components/ConfirmSheet';
import { Screen } from '@/components/Screen';
import { useAuth } from '@/hooks/useAuth';
import { useCollection } from '@/hooks/useCollection';
import { useUserCollections } from '@/hooks/useUserCollections';
import {
  deleteUserCollection,
  setCollectionVisibility,
  updateUserCollection,
} from '@/services/userCollections';
import { colors, radius, spacing, typography } from '@/theme';
import { UserCollection } from '@/types';

const ICONS = [
  { key: 'watch', icon: 'watch-outline' as const },
  { key: 'star', icon: 'star-outline' as const },
  { key: 'diamond', icon: 'diamond-outline' as const },
  { key: 'ring', icon: 'ellipse-outline' as const },
  { key: 'crown', icon: 'trophy-outline' as const },
];

const COLORS = ['#D4AF37', '#3DD68C', '#38BEC9', '#1E90FF', '#9B5DE5', '#E5484D'];

const ICON_MAP: Record<string, keyof typeof Ionicons.glyphMap> = {
  watch: 'watch-outline',
  star: 'star-outline',
  diamond: 'diamond-outline',
  ring: 'ellipse-outline',
  crown: 'trophy-outline',
};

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

  return (
    <Screen padded={false}>
      {/* Header */}
      <View style={styles.header}>
        <Pressable
          onPress={() => router.back()}
          style={({ pressed }) => [styles.back, pressed && styles.pressed]}
          hitSlop={8}
        >
          <Ionicons name="chevron-back" size={22} color={colors.textPrimary} />
        </Pressable>
        <Text style={styles.title}>Manage Collections</Text>
        <Pressable
          onPress={() => router.push('/collections/create' as never)}
          style={({ pressed }) => [styles.addButton, pressed && styles.pressed]}
          hitSlop={8}
        >
          <Ionicons name="add" size={22} color={colors.gold} />
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        {/* All Watches (system collection, cannot be deleted) */}
        <View style={styles.row}>
          <View style={[styles.iconWrap, { backgroundColor: colors.gold + '22' }]}>
            <Ionicons name="grid-outline" size={20} color={colors.gold} />
          </View>
          <View style={styles.rowText}>
            <Text style={styles.rowName}>All Watches</Text>
            <Text style={styles.rowMeta}>
              {collectionItems.length} watch{collectionItems.length !== 1 ? 'es' : ''}
            </Text>
          </View>
        </View>

        {/* User-created collections */}
        {loading ? null : sorted.map((col) => {
          const count = countForCollection(col.id);
          return (
            <View key={col.id} style={styles.row}>
              <View style={[styles.iconWrap, { backgroundColor: col.color + '22' }]}>
                <Ionicons
                  name={ICON_MAP[col.icon] ?? 'watch-outline'}
                  size={20}
                  color={col.color}
                />
              </View>
              <View style={styles.rowText}>
                <View style={styles.rowNameRow}>
                  <Text style={styles.rowName}>{col.name}</Text>
                  {col.pinned && (
                    <Ionicons name="pin" size={12} color={colors.gold} />
                  )}
                  {col.isPublic && (
                    <Ionicons name="globe-outline" size={12} color={colors.textMuted} />
                  )}
                </View>
                <Text style={styles.rowMeta}>
                  {count} watch{count !== 1 ? 'es' : ''}
                </Text>
              </View>
              <Pressable
                onPress={() => openMenu(col)}
                style={({ pressed }) => [styles.menuBtn, pressed && styles.pressed]}
                hitSlop={8}
              >
                <Ionicons name="ellipsis-horizontal" size={18} color={colors.textMuted} />
              </Pressable>
            </View>
          );
        })}

        {/* Create button */}
        <Pressable
          onPress={() => router.push('/collections/create' as never)}
          style={({ pressed }) => [styles.createBtn, pressed && styles.pressed]}
        >
          <Ionicons name="add-circle-outline" size={20} color={colors.gold} />
          <Text style={styles.createBtnText}>Create New Collection</Text>
        </Pressable>
      </ScrollView>

      {/* ── Main options sheet ── */}
      <Modal
        visible={menuTarget != null}
        transparent
        animationType="slide"
        onRequestClose={closeMenu}
      >
        <View style={sheet.overlay}>
          <Pressable style={{ flex: 1 }} onPress={closeMenu} />
          <View style={sheet.panel}>
            <View style={sheet.handle} />
            {menuTarget && (
              <>
                <View style={sheet.colHeader}>
                  <View style={[sheet.colIcon, { backgroundColor: menuTarget.color + '22' }]}>
                    <Ionicons
                      name={ICON_MAP[menuTarget.icon] ?? 'watch-outline'}
                      size={20}
                      color={menuTarget.color}
                    />
                  </View>
                  <Text style={sheet.colName}>{menuTarget.name}</Text>
                </View>

                <MenuAction
                  icon="pencil-outline"
                  label="Rename Collection"
                  onPress={() => openRename(menuTarget)}
                />
                <MenuAction
                  icon="shapes-outline"
                  label="Change Icon"
                  onPress={() => openIconPicker(menuTarget)}
                />
                <MenuAction
                  icon="color-palette-outline"
                  label="Change Color"
                  onPress={() => openColorPicker(menuTarget)}
                />
                <MenuAction
                  icon={menuTarget.pinned ? 'pin' : 'pin-outline'}
                  label={menuTarget.pinned ? 'Unpin Collection' : 'Pin Collection'}
                  onPress={() => handleTogglePin(menuTarget)}
                />
                <MenuAction
                  icon={menuTarget.isPublic ? 'globe' : 'globe-outline'}
                  label={menuTarget.isPublic ? 'Make Private' : 'Make Public'}
                  onPress={() => handleToggleVisibility(menuTarget)}
                />
                <MenuAction
                  icon="trash-outline"
                  label="Delete Collection"
                  destructive
                  onPress={() => handleDeletePrompt(menuTarget)}
                />
              </>
            )}
          </View>
        </View>
      </Modal>

      {/* ── Rename sheet ── */}
      <Modal
        visible={renameTarget != null}
        transparent
        animationType="slide"
        onRequestClose={() => setRenameTarget(null)}
      >
        <View style={sheet.overlay}>
          <Pressable style={{ flex: 1 }} onPress={() => setRenameTarget(null)} />
          <View style={sheet.panel}>
            <View style={sheet.handle} />
            <Text style={sheet.sheetTitle}>Rename Collection</Text>
            <View style={sheet.renameWrap}>
              <TextInput
                value={renameInput}
                onChangeText={(t) => setRenameInput(t.slice(0, 30))}
                placeholder="Collection name"
                placeholderTextColor={colors.textMuted}
                style={sheet.renameInput}
                autoFocus
                maxLength={30}
                returnKeyType="done"
                onSubmitEditing={handleRenameConfirm}
              />
              <Text style={sheet.charCount}>{renameInput.length}/30</Text>
            </View>
            <Pressable
              onPress={handleRenameConfirm}
              style={({ pressed }) => [sheet.confirmBtn, pressed && styles.pressed]}
            >
              <Text style={sheet.confirmBtnText}>Save</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* ── Icon picker sheet ── */}
      <Modal
        visible={iconTarget != null}
        transparent
        animationType="slide"
        onRequestClose={() => setIconTarget(null)}
      >
        <View style={sheet.overlay}>
          <Pressable style={{ flex: 1 }} onPress={() => setIconTarget(null)} />
          <View style={sheet.panel}>
            <View style={sheet.handle} />
            <Text style={sheet.sheetTitle}>Change Icon</Text>
            <View style={sheet.iconRow}>
              {ICONS.map(({ key, icon }) => {
                const active = iconTarget?.icon === key;
                return (
                  <Pressable
                    key={key}
                    onPress={() => iconTarget && handleIconSelect(iconTarget, key)}
                    style={({ pressed }) => [
                      sheet.iconOption,
                      active && sheet.iconOptionActive,
                      pressed && styles.pressed,
                    ]}
                  >
                    <Ionicons
                      name={icon}
                      size={24}
                      color={active ? colors.textInverse : colors.textPrimary}
                    />
                  </Pressable>
                );
              })}
            </View>
          </View>
        </View>
      </Modal>

      {/* ── Color picker sheet ── */}
      <Modal
        visible={colorTarget != null}
        transparent
        animationType="slide"
        onRequestClose={() => setColorTarget(null)}
      >
        <View style={sheet.overlay}>
          <Pressable style={{ flex: 1 }} onPress={() => setColorTarget(null)} />
          <View style={sheet.panel}>
            <View style={sheet.handle} />
            <Text style={sheet.sheetTitle}>Change Color</Text>
            <View style={sheet.colorRow}>
              {COLORS.map((color) => {
                const active = colorTarget?.color === color;
                return (
                  <Pressable
                    key={color}
                    onPress={() => colorTarget && handleColorSelect(colorTarget, color)}
                    style={({ pressed }) => [
                      sheet.colorSwatch,
                      { backgroundColor: color },
                      active && sheet.colorSwatchActive,
                      pressed && styles.pressed,
                    ]}
                  >
                    {active && <Ionicons name="checkmark" size={18} color={colors.textInverse} />}
                  </Pressable>
                );
              })}
            </View>
          </View>
        </View>
      </Modal>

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

function MenuAction({
  icon,
  label,
  destructive = false,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  destructive?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [sheet.menuAction, pressed && styles.pressed]}
    >
      <Ionicons
        name={icon}
        size={20}
        color={destructive ? colors.danger : colors.textPrimary}
      />
      <Text style={[sheet.menuActionText, destructive && sheet.menuActionDestructive]}>
        {label}
      </Text>
      <Ionicons name="chevron-forward" size={16} color={colors.border} />
    </Pressable>
  );
}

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
  title: { ...typography.heading, color: colors.textPrimary, flex: 1, textAlign: 'center' },
  addButton: { padding: spacing.xs },
  content: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xxxl, gap: spacing.sm },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
  },
  iconWrap: {
    width: 44,
    height: 44,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowText: { flex: 1, gap: 2 },
  rowNameRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  rowName: { ...typography.bodyStrong, color: colors.textPrimary },
  rowMeta: { ...typography.caption, color: colors.textMuted },
  menuBtn: { padding: spacing.xs },
  createBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
    borderStyle: 'dashed',
    borderRadius: radius.lg,
    padding: spacing.lg,
    marginTop: spacing.sm,
  },
  createBtnText: { ...typography.bodyStrong, color: colors.gold },
  pressed: { opacity: 0.75 },
});

const sheet = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'flex-end',
  },
  panel: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    paddingTop: spacing.sm,
    paddingBottom: spacing.xxxl,
    paddingHorizontal: spacing.lg,
  },
  handle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.border,
    alignSelf: 'center',
    marginBottom: spacing.lg,
  },
  colHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginBottom: spacing.md,
    paddingBottom: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  colIcon: {
    width: 40,
    height: 40,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  colName: { ...typography.bodyStrong, color: colors.textPrimary },
  menuAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  menuActionText: { ...typography.body, color: colors.textPrimary, flex: 1 },
  menuActionDestructive: { color: colors.danger },
  sheetTitle: {
    ...typography.heading,
    color: colors.textPrimary,
    marginBottom: spacing.lg,
  },
  renameWrap: { gap: spacing.xs, marginBottom: spacing.lg },
  renameInput: {
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    color: colors.textPrimary,
    ...typography.body,
  },
  charCount: { ...typography.micro, color: colors.textMuted, textAlign: 'right' },
  confirmBtn: {
    backgroundColor: colors.gold,
    borderRadius: radius.pill,
    paddingVertical: spacing.md,
    alignItems: 'center',
  },
  confirmBtnText: { ...typography.bodyStrong, color: colors.textInverse },
  iconRow: {
    flexDirection: 'row',
    gap: spacing.md,
    justifyContent: 'center',
    marginBottom: spacing.lg,
  },
  iconOption: {
    width: 56,
    height: 56,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconOptionActive: { backgroundColor: colors.gold, borderColor: colors.gold },
  colorRow: {
    flexDirection: 'row',
    gap: spacing.md,
    justifyContent: 'center',
    marginBottom: spacing.lg,
  },
  colorSwatch: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  colorSwatchActive: {
    borderWidth: 3,
    borderColor: colors.textPrimary,
  },
});
