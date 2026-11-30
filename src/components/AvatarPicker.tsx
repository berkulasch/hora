import * as ImagePicker from 'expo-image-picker';
import { useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { Aperture } from '@/components/Aperture';
import { Icon } from '@/components/Icon';
import { Avatar } from '@/components/ui/Avatar';
import { PressableScale } from '@/components/ui/PressableScale';
import { useToast } from '@/components/ui/Toast';
import { avatarPath, uploadPhoto } from '@/services/storage';
import { updateUserProfile } from '@/services/user';
import { colors, radius, shadows, spacing, typography } from '@/theme';

type Props = {
  uid: string;
  photoURL?: string;
  initials: string;
  onChanged: (photoURL: string | undefined) => void;
};

const SIZE = 108;
const BADGE = 32;

/** Profile picture with change/remove actions; uploads to users/{uid}/avatar.jpg. */
export function AvatarPicker({ uid, photoURL, initials, onChanged }: Props) {
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  const pickerOptions: ImagePicker.ImagePickerOptions = {
    mediaTypes: 'images',
    quality: 0.8,
    allowsEditing: true,
    aspect: [1, 1],
  };

  async function takePhoto() {
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== 'granted') {
      toast.error('Permission needed', 'Allow camera access in Settings to take a photo.');
      return;
    }
    const result = await ImagePicker.launchCameraAsync(pickerOptions);
    if (!result.canceled && result.assets[0]) await upload(result.assets[0].uri);
  }

  // Unlike watch photos (which must be taken live), a profile picture can
  // come from the library. The system picker needs no photo-library
  // permission, so app.json keeps photosPermission off.
  async function chooseFromLibrary() {
    const result = await ImagePicker.launchImageLibraryAsync(pickerOptions);
    if (!result.canceled && result.assets[0]) await upload(result.assets[0].uri);
  }

  async function upload(localUri: string) {
    setBusy(true);
    try {
      // Cache-bust so a replaced photo shows immediately at the same path.
      const url = `${await uploadPhoto(localUri, avatarPath(uid))}?v=${Date.now()}`;
      await updateUserProfile(uid, { photoURL: url });
      onChanged(url);
      toast.success('Photo updated');
    } catch (e) {
      toast.error('Could not update photo', e instanceof Error ? e.message : 'Try again.');
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    setBusy(true);
    try {
      await updateUserProfile(uid, { photoURL: undefined });
      onChanged(undefined);
      toast.success('Photo removed');
    } catch (e) {
      toast.error('Could not remove photo', e instanceof Error ? e.message : 'Try again.');
    } finally {
      setBusy(false);
    }
  }

  function choose() {
    Alert.alert('Profile photo', undefined, [
      { text: 'Take photo', onPress: takePhoto },
      { text: 'Choose from library', onPress: chooseFromLibrary },
      ...(photoURL ? [{ text: 'Remove photo', style: 'destructive' as const, onPress: remove }] : []),
      { text: 'Cancel', style: 'cancel' as const },
    ]);
  }

  return (
    <View style={styles.wrap}>
      <PressableScale
        onPress={choose}
        disabled={busy}
        scaleTo={0.95}
        accessibilityRole="button"
        accessibilityLabel={photoURL ? 'Change profile photo' : 'Add profile photo'}
        accessibilityState={{ disabled: busy, busy }}
        style={styles.avatar}
      >
        {/* Avatar derives initials from words; spacing the letters keeps both. */}
        <Avatar uri={photoURL} name={initials.split('').join(' ')} size={SIZE} ring />
        <View style={[styles.badge, shadows.gold]}>
          {busy ? (
            <Aperture size={14} motion="loading" tint={colors.textInverse} />
          ) : (
            <Icon name="camera-outline" size={15} color={colors.textInverse} />
          )}
        </View>
      </PressableScale>
      <PressableScale onPress={choose} disabled={busy} hitSlop={8} haptic="select">
        <Text style={styles.action}>{photoURL ? 'Change photo' : 'Add photo'}</Text>
      </PressableScale>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', gap: spacing.md },
  avatar: { width: SIZE, height: SIZE },
  badge: {
    position: 'absolute',
    right: 0,
    bottom: 2,
    width: BADGE,
    height: BADGE,
    borderRadius: radius.pill,
    backgroundColor: colors.gold,
    borderWidth: 2,
    borderColor: colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  action: { ...typography.label, color: colors.goldLight },
});
