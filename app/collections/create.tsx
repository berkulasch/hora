import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, useAnimatedStyle, withTiming, ZoomIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon, IconName } from '@/components/Icon';
import { PrimaryButton } from '@/components/PrimaryButton';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { TextField } from '@/components/TextField';
import { Card } from '@/components/ui/Card';
import { FadeInView } from '@/components/ui/FadeInView';
import { PressableScale } from '@/components/ui/PressableScale';
import { COLLECTION_COLORS, COLLECTION_ICONS, collectionIcon } from '@/constants/collectionStyles';
import { useAuth } from '@/hooks/useAuth';
import { useUserCollections } from '@/hooks/useUserCollections';
import { isSupabaseConfigured } from '@/lib/supabase';
import { collectionCoverPath, deletePhoto, uploadPhoto } from '@/services/storage';
import {
  localCreateUserCollection,
  localUpdateUserCollection,
} from '@/services/localStore';
import { createUserCollection, updateUserCollection } from '@/services/userCollections';
import { colors, durations, shadows, spacing, springs, typography, DEFAULT_COLLECTION_COLOR } from '@/theme';

const NAME_LIMIT = 30;
const DESCRIPTION_LIMIT = 100;

export default function CreateCollectionScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const { editId } = useLocalSearchParams<{ editId?: string }>();
  const { items: userCollections } = useUserCollections();

  const editing = editId ? userCollections.find((c) => c.id === editId) : null;

  const [name, setName] = useState(editing?.name ?? '');
  const [description, setDescription] = useState(editing?.description ?? '');
  const [selectedIcon, setSelectedIcon] = useState(editing?.icon ?? 'watch');
  const [selectedColor, setSelectedColor] = useState(editing?.color ?? DEFAULT_COLLECTION_COLOR);
  const [coverLocalUri, setCoverLocalUri] = useState<string | null>(null);
  const [existingCoverUri, setExistingCoverUri] = useState(editing?.coverPhotoUri ?? null);
  const [saving, setSaving] = useState(false);

  // Re-seed from the collection being edited whenever it (re)loads — derived
  // during render (adjust-state-on-prop-change) instead of in an effect.
  const [syncedEditing, setSyncedEditing] = useState(editing);
  if (editing !== syncedEditing) {
    setSyncedEditing(editing);
    if (editing) {
      setName(editing.name);
      setDescription(editing.description ?? '');
      setSelectedIcon(editing.icon);
      setSelectedColor(editing.color);
      setExistingCoverUri(editing.coverPhotoUri ?? null);
    }
  }

  // Camera only — covers are the owner's own shots, same rule as the shelf.
  async function pickCoverPhoto() {
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permission required', 'Camera access is needed to take a cover photo.');
      return;
    }
    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: 'images',
      quality: 0.85,
      allowsEditing: true,
      aspect: [1, 1],
    });
    if (!result.canceled && result.assets[0]) {
      setCoverLocalUri(result.assets[0].uri);
    }
  }

  async function handleSave() {
    const trimmedName = name.trim();
    if (!trimmedName) {
      Alert.alert('Name required', 'Please enter a collection name.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        name: trimmedName,
        description: description.trim() || undefined,
        icon: selectedIcon,
        color: selectedColor,
        coverPhotoUri: existingCoverUri ?? undefined,
      };

      if (!isSupabaseConfigured || !user) {
        if (editId) {
          await localUpdateUserCollection(editId, payload);
        } else {
          await localCreateUserCollection(payload);
        }
        router.back();
        return;
      }

      let coverPhotoUri = existingCoverUri ?? undefined;
      if (coverLocalUri) {
        const colId = editId ?? `tmp_${Date.now()}`;
        const storagePath = collectionCoverPath(user.uid, colId);
        coverPhotoUri = await uploadPhoto(coverLocalUri, storagePath);
      }

      const collectionPayload = { ...payload, coverPhotoUri };

      if (editId) {
        await updateUserCollection(user.uid, editId, collectionPayload);
      } else {
        await createUserCollection(user.uid, collectionPayload);
      }

      router.back();
    } catch (e) {
      Alert.alert('Error', e instanceof Error ? e.message : 'Could not save collection.');
    } finally {
      setSaving(false);
    }
  }

  async function handleRemoveCover() {
    if (existingCoverUri && user && editId) {
      await deletePhoto(collectionCoverPath(user.uid, editId));
      await updateUserCollection(user.uid, editId, { coverPhotoUri: undefined });
    }
    setCoverLocalUri(null);
    setExistingCoverUri(null);
  }

  const coverPreview = coverLocalUri ?? existingCoverUri;

  return (
    <Screen padded={false}>
      <ScreenHeader
        eyebrow={editId ? 'Refine your shelf' : 'Curate your shelf'}
        title={editId ? 'Edit Collection' : 'New Collection'}
        onBack={() => router.back()}
      />

      <KeyboardAvoidingView
        style={styles.fill}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Live preview — reflects every keystroke and pick */}
          <FadeInView index={0}>
            <PreviewCard
              name={name}
              description={description}
              icon={collectionIcon(selectedIcon)}
              color={selectedColor}
              coverUri={coverPreview}
              onPickCover={pickCoverPhoto}
              onRemoveCover={handleRemoveCover}
            />
          </FadeInView>

          <FadeInView index={1}>
            <TextField
              label="Collection name"
              value={name}
              onChangeText={(t) => setName(t.slice(0, NAME_LIMIT))}
              placeholder="e.g. Sport Watches"
              maxLength={NAME_LIMIT}
              returnKeyType="next"
            />
            <Text style={styles.charCount}>
              {name.length}/{NAME_LIMIT}
            </Text>
          </FadeInView>

          <FadeInView index={2}>
            <TextField
              label="Description · optional"
              value={description}
              onChangeText={(t) => setDescription(t.slice(0, DESCRIPTION_LIMIT))}
              placeholder="What's in this collection?"
              multiline
              numberOfLines={3}
              maxLength={DESCRIPTION_LIMIT}
              style={styles.multiline}
            />
            <Text style={styles.charCount}>
              {description.length}/{DESCRIPTION_LIMIT}
            </Text>
          </FadeInView>

          <FadeInView index={3} style={styles.section}>
            <Text style={styles.eyebrow}>Emblem</Text>
            <View style={styles.swatchRow}>
              {COLLECTION_ICONS.map(({ key, icon }) => (
                <IconSwatch
                  key={key}
                  icon={icon}
                  label={key}
                  tint={selectedColor}
                  selected={selectedIcon === key}
                  onPress={() => setSelectedIcon(key)}
                />
              ))}
            </View>
          </FadeInView>

          <FadeInView index={4} style={styles.section}>
            <Text style={styles.eyebrow}>Colour</Text>
            <View style={styles.swatchRow}>
              {COLLECTION_COLORS.map((color) => (
                <ColorSwatch
                  key={color}
                  color={color}
                  selected={selectedColor === color}
                  onPress={() => setSelectedColor(color)}
                />
              ))}
            </View>
          </FadeInView>
        </ScrollView>

        <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, spacing.lg) }]}>
          <PrimaryButton
            label={editId ? 'Save changes' : 'Create collection'}
            onPress={handleSave}
            loading={saving}
          />
        </View>
      </KeyboardAvoidingView>
    </Screen>
  );
}

// ─── Preview ──────────────────────────────────────────────────────────────────

function PreviewCard({
  name,
  description,
  icon,
  color,
  coverUri,
  onPickCover,
  onRemoveCover,
}: {
  name: string;
  description: string;
  icon: IconName;
  color: string;
  coverUri: string | null;
  onPickCover: () => void;
  onRemoveCover: () => void;
}) {
  const ringStyle = useAnimatedStyle(() => ({
    borderColor: withTiming(color, { duration: durations.base }),
  }));
  const trimmedName = name.trim();
  const trimmedDescription = description.trim();

  return (
    <Card highlighted style={styles.previewCard}>
      <View style={styles.previewInner}>
        <PressableScale
          onPress={onPickCover}
          scaleTo={0.95}
          accessibilityRole="button"
          accessibilityLabel={coverUri ? 'Change cover photo' : 'Add cover photo'}
        >
          <Animated.View style={[styles.medallion, ringStyle]}>
            <View style={[styles.medallionFill, { backgroundColor: color + '1A' }]}>
              {coverUri ? (
                <Image source={coverUri} style={styles.coverImage} contentFit="cover" transition={200} />
              ) : (
                <Animated.View key={`${icon}-${color}`} entering={ZoomIn.springify().damping(springs.bouncy.damping)}>
                  <Icon name={icon} size={34} color={color} />
                </Animated.View>
              )}
            </View>
          </Animated.View>
          <View style={[styles.cameraBadge, shadows.gold]}>
            <Icon name="camera-outline" size={13} color={colors.textInverse} />
          </View>
        </PressableScale>

        <Text style={styles.previewEyebrow}>Collection</Text>
        <Text
          style={[styles.previewName, !trimmedName && styles.previewPlaceholder]}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.75}
        >
          {trimmedName || 'Untitled'}
        </Text>
        <Text style={styles.previewDescription} numberOfLines={2}>
          {trimmedDescription || 'A curated corner of your shelf'}
        </Text>

        {coverUri ? (
          <Animated.View entering={FadeIn.duration(durations.fast)}>
            <PressableScale onPress={onRemoveCover} haptic="warning" style={styles.removeCover} hitSlop={6}>
              <Icon name="trash-outline" size={13} color={colors.danger} />
              <Text style={styles.removeCoverText}>Remove photo</Text>
            </PressableScale>
          </Animated.View>
        ) : null}
      </View>
    </Card>
  );
}

// ─── Swatches ─────────────────────────────────────────────────────────────────

function IconSwatch({
  icon,
  label,
  tint,
  selected,
  onPress,
}: {
  icon: IconName;
  label: string;
  tint: string;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <PressableScale
      onPress={onPress}
      haptic="select"
      scaleTo={0.9}
      accessibilityRole="radio"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      style={[styles.swatchRing, selected && styles.swatchRingActive]}
    >
      <View style={[styles.iconSwatch, selected && { backgroundColor: tint + '1F', borderColor: tint }]}>
        <Icon name={icon} size={22} color={selected ? tint : colors.textSecondary} />
      </View>
      {selected ? (
        <Animated.View entering={ZoomIn.springify().damping(springs.bouncy.damping)} style={styles.swatchCheck}>
          <Icon name="checkmark" size={10} color={colors.textInverse} />
        </Animated.View>
      ) : null}
    </PressableScale>
  );
}

function ColorSwatch({
  color,
  selected,
  onPress,
}: {
  color: string;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <PressableScale
      onPress={onPress}
      haptic="select"
      scaleTo={0.9}
      accessibilityRole="radio"
      accessibilityLabel={`Colour ${color}`}
      accessibilityState={{ selected }}
      style={[styles.swatchRing, selected && styles.swatchRingActive]}
    >
      <View style={[styles.colorSwatch, { backgroundColor: color }]}>
        {selected ? (
          <Animated.View entering={ZoomIn.springify().damping(springs.bouncy.damping)}>
            <Icon name="checkmark" size={16} color={colors.textInverse} />
          </Animated.View>
        ) : null}
      </View>
    </PressableScale>
  );
}

const MEDALLION = 104;
const SWATCH_RING = 54;

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xxl, gap: spacing.xl },

  previewCard: { marginTop: spacing.xs },
  previewInner: { alignItems: 'center', paddingVertical: spacing.md },
  medallion: {
    width: MEDALLION,
    height: MEDALLION,
    borderRadius: MEDALLION / 2,
    borderWidth: 1.5,
    padding: 4,
  },
  medallionFill: {
    flex: 1,
    borderRadius: MEDALLION / 2,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceElevated,
  },
  coverImage: { width: '100%', height: '100%' },
  cameraBadge: {
    position: 'absolute',
    right: 2,
    bottom: 2,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.gold,
    borderWidth: 2,
    borderColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewEyebrow: { ...typography.eyebrow, marginTop: spacing.lg, marginBottom: spacing.xs },
  previewName: { ...typography.display, color: colors.textPrimary, textAlign: 'center', alignSelf: 'stretch' },
  previewPlaceholder: { color: colors.textMuted },
  previewDescription: {
    ...typography.caption,
    color: colors.textSecondary,
    textAlign: 'center',
    marginTop: spacing.xs,
    maxWidth: 280,
  },
  removeCover: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginTop: spacing.md,
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.sm,
  },
  removeCoverText: { ...typography.label, color: colors.danger },

  multiline: { minHeight: 72, textAlignVertical: 'top' },
  charCount: { ...typography.micro, color: colors.textMuted, textAlign: 'right', marginTop: spacing.xs },

  section: { gap: spacing.md },
  eyebrow: { ...typography.eyebrow },
  swatchRow: { flexDirection: 'row', justifyContent: 'space-between' },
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
    borderColor: colors.bg,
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

  footer: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairlineGold,
    backgroundColor: colors.bg,
  },
});
