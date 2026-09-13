import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { Icon } from '@/components/Icon';
import { avatarPath, uploadPhoto } from '@/services/storage';
import { updateUserProfile } from '@/services/user';
import { colors, radius, spacing, typography } from '@/theme';

type Props = {
  uid: string;
  photoURL?: string;
  initials: string;
  onChanged: (photoURL: string | undefined) => void;
};

const SIZE = 96;

/** Profile picture with change/remove actions; uploads to users/{uid}/avatar.jpg. */
export function AvatarPicker({ uid, photoURL, initials, onChanged }: Props) {
  const [busy, setBusy] = useState(false);

  async function pick(source: 'camera' | 'library') {
    const ask =
      source === 'camera'
        ? ImagePicker.requestCameraPermissionsAsync
        : ImagePicker.requestMediaLibraryPermissionsAsync;
    const { status } = await ask();
    if (status !== 'granted') {
      Alert.alert('Permission needed', 'Allow access in Settings to choose a photo.');
      return;
    }
    const options: ImagePicker.ImagePickerOptions = {
      mediaTypes: 'images',
      quality: 0.8,
      allowsEditing: true,
      aspect: [1, 1],
    };
    const result =
      source === 'camera'
        ? await ImagePicker.launchCameraAsync(options)
        : await ImagePicker.launchImageLibraryAsync(options);
    if (result.canceled || !result.assets[0]) return;

    setBusy(true);
    try {
      // Cache-bust so a replaced photo shows immediately at the same path.
      const url = `${await uploadPhoto(result.assets[0].uri, avatarPath(uid))}?v=${Date.now()}`;
      await updateUserProfile(uid, { photoURL: url });
      onChanged(url);
    } catch (e) {
      Alert.alert('Could not update photo', e instanceof Error ? e.message : 'Try again.');
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    setBusy(true);
    try {
      await updateUserProfile(uid, { photoURL: undefined });
      onChanged(undefined);
    } catch (e) {
      Alert.alert('Could not remove photo', e instanceof Error ? e.message : 'Try again.');
    } finally {
      setBusy(false);
    }
  }

  function choose() {
    Alert.alert('Profile photo', undefined, [
      { text: 'Take photo', onPress: () => pick('camera') },
      { text: 'Choose from library', onPress: () => pick('library') },
      ...(photoURL ? [{ text: 'Remove photo', style: 'destructive' as const, onPress: remove }] : []),
      { text: 'Cancel', style: 'cancel' as const },
    ]);
  }

  return (
    <View style={styles.wrap}>
      <Pressable onPress={choose} disabled={busy} style={({ pressed }) => [styles.avatar, pressed && styles.pressed]}>
        {photoURL ? (
          <Image source={{ uri: photoURL }} style={styles.image} contentFit="cover" />
        ) : (
          <Text style={styles.initials}>{initials}</Text>
        )}
        <View style={styles.badge}>
          {busy ? <ActivityIndicator size="small" color={colors.textInverse} /> : <Icon name="camera-outline" size={14} color={colors.textInverse} />}
        </View>
      </Pressable>
      <Pressable onPress={choose} disabled={busy} hitSlop={8}>
        <Text style={styles.action}>{photoURL ? 'Change photo' : 'Add photo'}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', gap: spacing.sm },
  avatar: {
    width: SIZE,
    height: SIZE,
    borderRadius: SIZE / 2,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.accentBorder,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'visible',
  },
  image: { width: SIZE, height: SIZE, borderRadius: SIZE / 2 },
  initials: { fontFamily: 'Geist_700Bold', fontSize: 32, color: colors.accentMuted },
  badge: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 30,
    height: 30,
    borderRadius: radius.pill,
    backgroundColor: colors.accent,
    borderWidth: 2,
    borderColor: colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  action: { ...typography.captionStrong, color: colors.accent },
  pressed: { opacity: 0.85 },
});
