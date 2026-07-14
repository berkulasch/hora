import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { PhotoPlaceholder } from '@/components/PhotoPlaceholder';
import { Screen } from '@/components/Screen';
import { useAuth } from '@/hooks/useAuth';
import { createGroup, newGroupRef } from '@/services/groups';
import { groupCoverPhotoPath, uploadPhoto } from '@/services/storage';
import { getUserProfile } from '@/services/user';
import { colors, radius, spacing, typography } from '@/theme';

export default function CreateGroupScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [coverLocalUri, setCoverLocalUri] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function handleSave() {
    if (!user) return;
    const trimmedName = name.trim();
    if (!trimmedName) {
      Alert.alert('Name required', 'Please enter a group name.');
      return;
    }

    setSaving(true);
    try {
      const profile = await getUserProfile(user.uid);
      if (!profile) throw new Error('Profile not found.');

      const ref = newGroupRef();
      const coverPhotoUrl = coverLocalUri
        ? await uploadPhoto(coverLocalUri, groupCoverPhotoPath(user.uid, ref.id))
        : null;

      await createGroup(
        ref,
        { uid: user.uid, username: profile.username, displayName: profile.displayName },
        { name: trimmedName, description: description.trim(), coverPhotoUrl },
      );

      router.replace({ pathname: '/community/[groupId]', params: { groupId: ref.id } });
    } catch (e) {
      Alert.alert('Error', e instanceof Error ? e.message : 'Could not create group.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Screen padded={false}>
      <View style={styles.header}>
        <Pressable
          onPress={() => router.back()}
          style={({ pressed }) => [styles.headerBtn, pressed && styles.pressed]}
        >
          <Text style={styles.cancelText}>Cancel</Text>
        </Pressable>
        <Text style={styles.title}>Create Group</Text>
        <Pressable
          onPress={saving ? undefined : handleSave}
          style={({ pressed }) => [styles.headerBtn, pressed && styles.pressed]}
        >
          <Text style={[styles.saveText, saving && styles.disabled]}>
            {saving ? 'Creating…' : 'Create'}
          </Text>
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.coverWrap}>
          {coverLocalUri ? (
            <Pressable onPress={() => setCoverLocalUri(null)} style={styles.coverCircle}>
              <Image source={coverLocalUri} style={styles.coverImage} contentFit="cover" />
              <View style={styles.removeBadge}>
                <Ionicons name="close" size={12} color={colors.textInverse} />
              </View>
            </Pressable>
          ) : (
            <View style={styles.coverCircle}>
              <PhotoPlaceholder onPhotoSelected={setCoverLocalUri} size="full" />
            </View>
          )}
        </View>

        <View style={styles.field}>
          <Text style={styles.fieldLabel}>Group Name</Text>
          <TextInput
            value={name}
            onChangeText={(t) => setName(t.slice(0, 60))}
            placeholder="e.g. Speedmaster Club"
            placeholderTextColor={colors.textMuted}
            style={styles.input}
            maxLength={60}
          />
          <Text style={styles.charCount}>{name.length}/60</Text>
        </View>

        <View style={styles.field}>
          <Text style={styles.fieldLabel}>Description (optional)</Text>
          <TextInput
            value={description}
            onChangeText={(t) => setDescription(t.slice(0, 300))}
            placeholder="What's this group about?"
            placeholderTextColor={colors.textMuted}
            style={[styles.input, styles.inputMultiline]}
            multiline
            numberOfLines={3}
            maxLength={300}
          />
          <Text style={styles.charCount}>{description.length}/300</Text>
        </View>

        <Text style={styles.note}>
          Groups are public for now — anyone signed in can find, browse, and join.
        </Text>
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
  pressed: { opacity: 0.75 },
  content: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xxxl, gap: spacing.xl },
  coverWrap: { alignItems: 'center', paddingTop: spacing.md },
  coverCircle: {
    width: 100,
    height: 100,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: 2,
    borderColor: colors.border,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  coverImage: { width: '100%', height: '100%' },
  removeBadge: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: colors.scrim,
    alignItems: 'center',
    justifyContent: 'center',
  },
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
  note: { ...typography.caption, color: colors.textMuted, textAlign: 'center' },
});
