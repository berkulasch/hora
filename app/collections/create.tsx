import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Screen } from '@/components/Screen';
import { useAuth } from '@/hooks/useAuth';
import { useUserCollections } from '@/hooks/useUserCollections';
import { isFirebaseConfigured } from '@/lib/firebase';
import { collectionCoverPath, deletePhoto, uploadPhoto } from '@/services/storage';
import {
  localCreateUserCollection,
  localUpdateUserCollection,
} from '@/services/localStore';
import { createUserCollection, updateUserCollection } from '@/services/userCollections';
import { colors, radius, spacing, typography } from '@/theme';

const ICONS = [
  { key: 'watch', icon: 'watch-outline' as const },
  { key: 'star', icon: 'star-outline' as const },
  { key: 'diamond', icon: 'diamond-outline' as const },
  { key: 'ring', icon: 'ellipse-outline' as const },
  { key: 'crown', icon: 'trophy-outline' as const },
];

const COLORS = ['#D4AF37', '#3DD68C', '#38BEC9', '#1E90FF', '#9B5DE5', '#E5484D'];

export default function CreateCollectionScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const { editId } = useLocalSearchParams<{ editId?: string }>();
  const { items: userCollections } = useUserCollections();

  const editing = editId ? userCollections.find((c) => c.id === editId) : null;

  const [name, setName] = useState(editing?.name ?? '');
  const [description, setDescription] = useState(editing?.description ?? '');
  const [selectedIcon, setSelectedIcon] = useState(editing?.icon ?? 'watch');
  const [selectedColor, setSelectedColor] = useState(editing?.color ?? '#D4AF37');
  const [coverLocalUri, setCoverLocalUri] = useState<string | null>(null);
  const [existingCoverUri, setExistingCoverUri] = useState(editing?.coverPhotoUri ?? null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (editing) {
      setName(editing.name);
      setDescription(editing.description ?? '');
      setSelectedIcon(editing.icon);
      setSelectedColor(editing.color);
      setExistingCoverUri(editing.coverPhotoUri ?? null);
    }
  }, [editing]);

  async function pickCoverPhoto() {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permission required', 'Photo library access is needed.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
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
    console.log('[CreateCollection] Save pressed');
    console.log('[CreateCollection] user uid:', user?.uid ?? 'null (not logged in)');
    console.log('[CreateCollection] form values:', { name, description, selectedIcon, selectedColor });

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

      if (!isFirebaseConfigured || !user) {
        // Local-only mode: persist to AsyncStorage.
        console.log('[CreateCollection] Firebase not configured or no user — using local store');
        if (editId) {
          await localUpdateUserCollection(editId, payload);
        } else {
          const created = await localCreateUserCollection(payload);
          console.log('[CreateCollection] local save success, id:', created.id);
        }
        router.back();
        return;
      }

      // Firebase path: upload cover photo first if a new one was picked.
      let coverPhotoUri = existingCoverUri ?? undefined;
      if (coverLocalUri) {
        const colId = editId ?? `tmp_${Date.now()}`;
        const storagePath = collectionCoverPath(user.uid, colId);
        console.log('[CreateCollection] uploading cover photo to:', storagePath);
        coverPhotoUri = await uploadPhoto(coverLocalUri, storagePath);
      }

      const firestorePayload = { ...payload, coverPhotoUri };
      console.log('[CreateCollection] Firestore write started, payload:', firestorePayload);

      if (editId) {
        await updateUserCollection(user.uid, editId, firestorePayload);
        console.log('[CreateCollection] Firestore update success');
      } else {
        const newId = await createUserCollection(user.uid, firestorePayload);
        console.log('[CreateCollection] Firestore create success, id:', newId);
      }

      router.back();
    } catch (e) {
      console.error('[CreateCollection] save error:', e);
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
      {/* Header */}
      <View style={styles.header}>
        <Pressable
          onPress={() => router.back()}
          style={({ pressed }) => [styles.headerBtn, pressed && styles.pressed]}
        >
          <Text style={styles.cancelText}>Cancel</Text>
        </Pressable>
        <Text style={styles.title}>{editId ? 'Edit Collection' : 'Create Collection'}</Text>
        <Pressable
          onPress={saving ? undefined : handleSave}
          style={({ pressed }) => [styles.headerBtn, pressed && styles.pressed]}
        >
          <Text style={[styles.saveText, saving && styles.disabled]}>
            {saving ? 'Saving…' : 'Save'}
          </Text>
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {/* Cover photo */}
        <View style={styles.coverWrap}>
          <Pressable onPress={pickCoverPhoto} style={styles.coverCircle}>
            {coverPreview ? (
              <Image source={coverPreview} style={styles.coverImage} contentFit="cover" />
            ) : (
              <View style={styles.coverPlaceholder}>
                <Ionicons name="camera-outline" size={28} color={colors.textMuted} />
              </View>
            )}
            <View style={styles.coverPlusBadge}>
              <Ionicons name="add" size={14} color={colors.bg} />
            </View>
          </Pressable>
          {coverPreview && (
            <Pressable onPress={handleRemoveCover} style={styles.removeCover}>
              <Text style={styles.removeCoverText}>Remove photo</Text>
            </Pressable>
          )}
        </View>

        {/* Name */}
        <View style={styles.field}>
          <Text style={styles.fieldLabel}>Collection Name</Text>
          <TextInput
            value={name}
            onChangeText={(t) => setName(t.slice(0, 30))}
            placeholder="e.g. Sport Watches"
            placeholderTextColor={colors.textMuted}
            style={styles.input}
            maxLength={30}
          />
          <Text style={styles.charCount}>{name.length}/30</Text>
        </View>

        {/* Description */}
        <View style={styles.field}>
          <Text style={styles.fieldLabel}>Description (optional)</Text>
          <TextInput
            value={description}
            onChangeText={(t) => setDescription(t.slice(0, 100))}
            placeholder="What's in this collection?"
            placeholderTextColor={colors.textMuted}
            style={[styles.input, styles.inputMultiline]}
            multiline
            numberOfLines={3}
            maxLength={100}
          />
          <Text style={styles.charCount}>{description.length}/100</Text>
        </View>

        {/* Icon */}
        <View style={styles.field}>
          <Text style={styles.fieldLabel}>Icon</Text>
          <View style={styles.iconRow}>
            {ICONS.map(({ key, icon }) => (
              <Pressable
                key={key}
                onPress={() => setSelectedIcon(key)}
                style={({ pressed }) => [
                  styles.iconOption,
                  selectedIcon === key && styles.iconOptionActive,
                  pressed && styles.pressed,
                ]}
              >
                <Ionicons
                  name={icon}
                  size={22}
                  color={selectedIcon === key ? colors.bg : colors.textPrimary}
                />
              </Pressable>
            ))}
          </View>
        </View>

        {/* Color */}
        <View style={styles.field}>
          <Text style={styles.fieldLabel}>Color</Text>
          <View style={styles.colorRow}>
            {COLORS.map((color) => (
              <Pressable
                key={color}
                onPress={() => setSelectedColor(color)}
                style={({ pressed }) => [styles.colorSwatch, { backgroundColor: color }, pressed && styles.pressed]}
              >
                {selectedColor === color && (
                  <Ionicons name="checkmark" size={16} color="#0D0D0D" />
                )}
              </Pressable>
            ))}
          </View>
        </View>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xl,
    paddingBottom: spacing.md,
  },
  headerBtn: { minWidth: 60 },
  title: { ...typography.bodyStrong, color: colors.textPrimary },
  cancelText: { ...typography.body, color: colors.textMuted },
  saveText: { ...typography.bodyStrong, color: colors.gold, textAlign: 'right' },
  disabled: { opacity: 0.5 },
  content: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xxxl, gap: spacing.xl },
  coverWrap: { alignItems: 'center', paddingTop: spacing.md, gap: spacing.md },
  coverCircle: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: colors.surface,
    borderWidth: 2,
    borderColor: colors.border,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  coverImage: { width: '100%', height: '100%' },
  coverPlaceholder: { alignItems: 'center', justifyContent: 'center', flex: 1 },
  coverPlusBadge: {
    position: 'absolute',
    bottom: 4,
    right: 4,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: colors.gold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  removeCover: { padding: spacing.xs },
  removeCoverText: { ...typography.caption, color: colors.danger },
  field: { gap: spacing.sm },
  fieldLabel: {
    ...typography.micro,
    color: colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 1,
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
  inputMultiline: { minHeight: 80, textAlignVertical: 'top' },
  charCount: { ...typography.micro, color: colors.textMuted, textAlign: 'right' },
  iconRow: { flexDirection: 'row', gap: spacing.md },
  iconOption: {
    width: 48,
    height: 48,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconOptionActive: {
    backgroundColor: colors.gold,
    borderColor: colors.gold,
  },
  colorRow: { flexDirection: 'row', gap: spacing.md },
  colorSwatch: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.75 },
});
