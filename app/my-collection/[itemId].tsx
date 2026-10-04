import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Icon } from '@/components/Icon';
import { PhotoGallery } from '@/components/PhotoGallery';
import { useAuth } from '@/hooks/useAuth';
import { useCollection } from '@/hooks/useCollection';
import {
  addWatchPhoto,
  removeWatchPhoto,
  removeCollectionItem,
  setCoverPhoto,
  updateOwnershipDetails,
  OwnershipDetails,
} from '@/services/collection';
import { watchPhotoPath, uploadPhoto, deletePhoto } from '@/services/storage';
import { fetchWatch } from '@/services/watches';
import { colors, radius, spacing, typography } from '@/theme';
import { CollectionItem, Watch, WatchCondition, WarrantyStatus } from '@/types';
import { formatUsd } from '@/utils/format';

const CONDITIONS: { key: WatchCondition; label: string }[] = [
  { key: 'new', label: 'New' },
  { key: 'excellent', label: 'Excellent' },
  { key: 'good', label: 'Good' },
  { key: 'fair', label: 'Fair' },
  { key: 'poor', label: 'Poor' },
];

const WARRANTY: { key: WarrantyStatus; label: string }[] = [
  { key: 'active', label: 'Active' },
  { key: 'expired', label: 'Expired' },
  { key: 'none', label: 'None' },
];

export default function OwnershipDetailScreen() {
  const { itemId } = useLocalSearchParams<{ itemId: string }>();
  const router = useRouter();
  const { user } = useAuth();
  const { items } = useCollection();

  const item = useMemo(
    () => items.find((i) => i.id === itemId) as CollectionItem | undefined,
    [items, itemId],
  );

  // Catalog watch tagged with the id it was loaded for; loading is derived.
  const [watchState, setWatchState] = useState<{ id: string; watch: Watch | null } | null>(null);
  const watchFresh = !!item && watchState?.id === item.watchId;
  const watch = watchFresh ? watchState.watch : null;
  const watchLoading = !!item && !watchFresh;
  const [uploading, setUploading] = useState(false);

  // Local editable state for ownership fields
  const [purchaseDate, setPurchaseDate] = useState('');
  const [purchasePrice, setPurchasePrice] = useState('');
  const [condition, setCondition] = useState<WatchCondition | undefined>(undefined);
  const [warrantyStatus, setWarrantyStatus] = useState<WarrantyStatus | undefined>(undefined);
  const [hasBoxAndPapers, setHasBoxAndPapers] = useState(false);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);

  // Populate fields when the item first becomes available or changes —
  // adjusted during render, not in an effect, and only on item change.
  const [populatedFor, setPopulatedFor] = useState<string | null>(null);
  if (item && populatedFor !== item.id) {
    setPopulatedFor(item.id);
    setPurchaseDate(item.purchaseDate ? formatDateInput(item.purchaseDate) : '');
    setPurchasePrice(item.purchasePriceUsd ? String(item.purchasePriceUsd) : '');
    setCondition(item.condition);
    setWarrantyStatus(item.warrantyStatus);
    setHasBoxAndPapers(item.hasBoxAndPapers ?? false);
    setNotes(item.notes ?? '');
  }

  const catalogWatchId = item?.watchId;
  useEffect(() => {
    if (!catalogWatchId) return;
    let cancelled = false;
    fetchWatch(catalogWatchId)
      .then((w) => {
        if (!cancelled) setWatchState({ id: catalogWatchId, watch: w });
      })
      .catch(() => {
        if (!cancelled) setWatchState({ id: catalogWatchId, watch: null });
      });
    return () => {
      cancelled = true;
    };
  }, [catalogWatchId]);

  const markDirty = useCallback(() => setDirty(true), []);

  async function handleAddPhoto(localUri: string) {
    if (!user || !item) return;
    setUploading(true);
    try {
      const photoId = `${Date.now()}`;
      const path = watchPhotoPath(user.uid, item.id, photoId);
      const downloadUrl = await uploadPhoto(localUri, path);
      await addWatchPhoto(user.uid, item.id, {
        id: photoId,
        uri: downloadUrl,
        addedAt: Date.now(),
      });
    } catch (e) {
      Alert.alert('Upload failed', e instanceof Error ? e.message : 'Could not upload photo.');
    } finally {
      setUploading(false);
    }
  }

  async function handleDeletePhoto(photoId: string) {
    if (!user || !item) return;
    try {
      await deletePhoto(watchPhotoPath(user.uid, item.id, photoId));
      await removeWatchPhoto(user.uid, item.id, photoId);
    } catch (e) {
      Alert.alert('Error', e instanceof Error ? e.message : 'Could not delete photo.');
    }
  }

  async function handleSetCover(photoId: string) {
    if (!user || !item) return;
    await setCoverPhoto(user.uid, item.id, photoId);
  }

  async function handleSave() {
    if (!user || !item) return;
    setSaving(true);
    try {
      const details: OwnershipDetails = {
        purchaseDate: purchaseDate ? parseDateInput(purchaseDate) : undefined,
        purchasePriceUsd: purchasePrice ? Number(purchasePrice) : undefined,
        condition,
        warrantyStatus,
        hasBoxAndPapers,
        notes: notes.trim() || undefined,
      };
      await updateOwnershipDetails(user.uid, item.id, details);
      setDirty(false);
    } catch (e) {
      Alert.alert('Error', e instanceof Error ? e.message : 'Could not save details.');
    } finally {
      setSaving(false);
    }
  }

  async function handleRemoveFromCollection() {
    if (!user || !item || !watch) return;
    Alert.alert(
      'Remove watch?',
      `Remove ${watch.brand} ${watch.model} from your shelf?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: async () => {
            await removeCollectionItem(user.uid, item.id);
            router.back();
          },
        },
      ],
    );
  }

  if (!item || watchLoading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.gold} />
      </View>
    );
  }

  if (!watch) {
    return (
      <View style={styles.center}>
        <Text style={styles.notFound}>Watch not found.</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
        {/* Back button */}
        <View style={styles.navRow}>
          <Pressable
            onPress={() => router.back()}
            style={({ pressed }) => [styles.backBtn, pressed && styles.pressed]}
            hitSlop={8}
          >
            <Icon name="chevron-back" size={22} color={colors.textPrimary} />
          </Pressable>
          <View style={styles.navRight}>
            {dirty && (
              <Pressable
                onPress={saving ? undefined : handleSave}
                style={({ pressed }) => [styles.saveBtn, pressed && styles.pressed]}
              >
                <Text style={styles.saveBtnText}>{saving ? 'Saving…' : 'Save'}</Text>
              </Pressable>
            )}
          </View>
        </View>

        {/* Photo gallery */}
        <PhotoGallery
          photos={item.photos}
          coverPhotoId={item.coverPhotoId}
          onAddPhoto={handleAddPhoto}
          onSetCover={handleSetCover}
          onDeletePhoto={handleDeletePhoto}
          uploading={uploading}
          editable
        />

        <View style={styles.body}>
          {/* Watch identity (from catalog) */}
          <View style={styles.identity}>
            <Text style={styles.brand}>{watch.brand}</Text>
            <Text style={styles.model}>{watch.model}</Text>
            <Text style={styles.reference}>Ref. {watch.reference}</Text>
          </View>

          {/* Market price (catalog data) */}
          <View style={styles.priceCard}>
            <Text style={styles.priceLabel}>Average market price</Text>
            <Text style={styles.priceValue}>{formatUsd(watch.price.marketPriceUsd)}</Text>
          </View>

          {/* ── Private ownership fields ────────────────────────────────── */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Ownership Details</Text>
            <View style={styles.privateNote}>
              <Icon name="lock-closed" size={12} color={colors.textMuted} />
              <Text style={styles.privateText}>Private, only visible to you</Text>
            </View>

            {/* Purchase price */}
            <View style={styles.field}>
              <Text style={styles.fieldLabel}>Purchase Price (USD)</Text>
              <TextInput
                value={purchasePrice}
                onChangeText={(t) => { setPurchasePrice(t.replace(/[^0-9.]/g, '')); markDirty(); }}
                placeholder="0.00"
                placeholderTextColor={colors.textMuted}
                keyboardType="decimal-pad"
                style={styles.input}
              />
            </View>

            {/* Purchase date */}
            <View style={styles.field}>
              <Text style={styles.fieldLabel}>Purchase Date</Text>
              <TextInput
                value={purchaseDate}
                onChangeText={(t) => { setPurchaseDate(t); markDirty(); }}
                placeholder="YYYY-MM-DD"
                placeholderTextColor={colors.textMuted}
                style={styles.input}
              />
            </View>

            {/* Condition */}
            <View style={styles.field}>
              <Text style={styles.fieldLabel}>Condition</Text>
              <View style={styles.chipRow}>
                {CONDITIONS.map((c) => (
                  <Pressable
                    key={c.key}
                    onPress={() => { setCondition(c.key); markDirty(); }}
                    style={({ pressed }) => [
                      styles.chip,
                      condition === c.key && styles.chipActive,
                      pressed && styles.pressed,
                    ]}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        condition === c.key && styles.chipTextActive,
                      ]}
                    >
                      {c.label}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>

            {/* Warranty */}
            <View style={styles.field}>
              <Text style={styles.fieldLabel}>Warranty Status</Text>
              <View style={styles.chipRow}>
                {WARRANTY.map((w) => (
                  <Pressable
                    key={w.key}
                    onPress={() => { setWarrantyStatus(w.key); markDirty(); }}
                    style={({ pressed }) => [
                      styles.chip,
                      warrantyStatus === w.key && styles.chipActive,
                      pressed && styles.pressed,
                    ]}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        warrantyStatus === w.key && styles.chipTextActive,
                      ]}
                    >
                      {w.label}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>

            {/* Box & Papers */}
            <View style={styles.toggleRow}>
              <View>
                <Text style={styles.fieldLabel}>Box & Papers</Text>
                <Text style={styles.toggleSub}>Original packaging included</Text>
              </View>
              <Switch
                value={hasBoxAndPapers}
                onValueChange={(v) => { setHasBoxAndPapers(v); markDirty(); }}
                trackColor={{ false: colors.border, true: colors.gold }}
                thumbColor={colors.textPrimary}
              />
            </View>

            {/* Notes */}
            <View style={styles.field}>
              <Text style={styles.fieldLabel}>Personal Notes</Text>
              <TextInput
                value={notes}
                onChangeText={(t) => { setNotes(t); markDirty(); }}
                placeholder="Service history, sentimental value, story…"
                placeholderTextColor={colors.textMuted}
                multiline
                numberOfLines={4}
                style={[styles.input, styles.inputMultiline]}
              />
            </View>

            {/* Save button */}
            {dirty && (
              <Pressable
                onPress={saving ? undefined : handleSave}
                style={({ pressed }) => [styles.savePrimary, pressed && styles.pressed]}
              >
                <Text style={styles.savePrimaryText}>{saving ? 'Saving…' : 'Save Changes'}</Text>
              </Pressable>
            )}
          </View>

          {/* Catalog specs */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Watch Details</Text>
            <View style={styles.specGrid}>
              {watch.specifications.movementType ? (
                <Spec label="Movement" value={watch.specifications.movementType} />
              ) : null}
              {watch.specifications.diameter ? (
                <Spec label="Case size" value={`${watch.specifications.diameter} mm`} />
              ) : null}
              {watch.specifications.caseMaterial ? (
                <Spec label="Material" value={watch.specifications.caseMaterial} />
              ) : null}
              {watch.specifications.crystal ? (
                <Spec label="Crystal" value={watch.specifications.crystal} />
              ) : null}
              <Spec label="Reference" value={watch.reference} />
              <Spec label="Market price" value={formatUsd(watch.price.marketPriceUsd)} gold />
            </View>
          </View>

          {/* Remove */}
          <Pressable
            onPress={handleRemoveFromCollection}
            style={({ pressed }) => [styles.removeBtn, pressed && styles.pressed]}
          >
            <Icon name="trash-outline" size={16} color={colors.danger} />
            <Text style={styles.removeBtnText}>Remove from Collection</Text>
          </Pressable>
        </View>
      </ScrollView>
    </View>
  );
}

function Spec({ label, value, gold }: { label: string; value: string; gold?: boolean }) {
  return (
    <View style={specStyles.wrap}>
      <Text style={specStyles.label}>{label}</Text>
      <Text style={[specStyles.value, gold && specStyles.gold]}>{value}</Text>
    </View>
  );
}

function formatDateInput(ms: number): string {
  const d = new Date(ms);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function parseDateInput(s: string): number {
  const d = new Date(s);
  return isNaN(d.getTime()) ? Date.now() : d.getTime();
}

const specStyles = StyleSheet.create({
  wrap: {
    width: '47%',
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.xs,
  },
  label: { ...typography.micro, color: colors.textMuted, textTransform: 'uppercase' },
  value: { ...typography.bodyStrong, color: colors.textPrimary, fontSize: 13 },
  gold: { color: colors.gold },
});

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  scroll: { paddingBottom: spacing.xxxl },
  center: { flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' },
  notFound: { ...typography.body, color: colors.textMuted },
  navRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xl,
    paddingBottom: spacing.sm,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  navRight: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  saveBtn: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    backgroundColor: colors.gold,
    borderRadius: radius.pill,
  },
  saveBtnText: { ...typography.caption, color: colors.textInverse, fontWeight: '700' },
  body: { paddingHorizontal: spacing.lg, paddingTop: spacing.lg, gap: spacing.xl },
  identity: { gap: spacing.xs },
  brand: { ...typography.micro, color: colors.gold, textTransform: 'uppercase' },
  model: { ...typography.title, color: colors.textPrimary },
  reference: { ...typography.caption, color: colors.textMuted },
  priceCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.xs,
  },
  priceLabel: { ...typography.micro, color: colors.textMuted, textTransform: 'uppercase' },
  priceValue: { ...typography.display, color: colors.gold, fontSize: 28 },
  section: { gap: spacing.md },
  sectionTitle: {
    ...typography.micro,
    color: colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  privateNote: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginBottom: spacing.xs,
  },
  privateText: { ...typography.micro, color: colors.textMuted },
  field: { gap: spacing.sm },
  fieldLabel: {
    ...typography.micro,
    color: colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  input: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    color: colors.textPrimary,
    ...typography.body,
  },
  inputMultiline: { minHeight: 96, textAlignVertical: 'top' },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  chipActive: { backgroundColor: colors.gold, borderColor: colors.gold },
  chipText: { ...typography.caption, color: colors.textMuted },
  chipTextActive: { color: colors.textInverse, fontWeight: '700' },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
  },
  toggleSub: { ...typography.micro, color: colors.textMuted, marginTop: 2 },
  savePrimary: {
    backgroundColor: colors.gold,
    borderRadius: radius.pill,
    paddingVertical: spacing.md,
    alignItems: 'center',
    marginTop: spacing.sm,
  },
  savePrimaryText: { ...typography.bodyStrong, color: colors.textInverse },
  specGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  removeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.md,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.danger + '44',
  },
  removeBtnText: { ...typography.caption, color: colors.danger },
  pressed: { opacity: 0.75 },
});
