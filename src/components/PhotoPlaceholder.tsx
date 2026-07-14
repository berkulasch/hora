import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radius, spacing, typography } from '@/theme';

type Props = {
  onPhotoSelected: (localUri: string) => void;
  size?: 'card' | 'full';
  uploading?: boolean;
};

export function PhotoPlaceholder({ onPhotoSelected, size = 'card', uploading = false }: Props) {
  async function handlePress() {
    Alert.alert('Add Photo', 'Choose a source', [
      {
        text: 'Camera',
        onPress: () => pickImage('camera'),
      },
      {
        text: 'Photo Library',
        onPress: () => pickImage('library'),
      },
      { text: 'Cancel', style: 'cancel' },
    ]);
  }

  async function pickImage(source: 'camera' | 'library') {
    let result: ImagePicker.ImagePickerResult;

    if (source === 'camera') {
      const { status } = await ImagePicker.requestCameraPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission required', 'Camera access is needed to take photos.');
        return;
      }
      result = await ImagePicker.launchCameraAsync({
        mediaTypes: 'images',
        quality: 0.85,
        allowsEditing: true,
        aspect: [1, 1],
      });
    } else {
      const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission required', 'Photo library access is needed to select photos.');
        return;
      }
      result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: 'images',
        quality: 0.85,
        allowsEditing: true,
        aspect: [1, 1],
      });
    }

    if (!result.canceled && result.assets[0]) {
      onPhotoSelected(result.assets[0].uri);
    }
  }

  if (size === 'full') {
    return (
      <Pressable
        onPress={uploading ? undefined : handlePress}
        style={({ pressed }) => [styles.fullWrap, pressed && !uploading && styles.pressed]}
      >
        <View style={styles.fullInner}>
          <Ionicons name="camera-outline" size={32} color={colors.textMuted} />
          <Text style={styles.fullLabel}>
            {uploading ? 'Uploading…' : 'Add your photo'}
          </Text>
          <Text style={styles.fullSub}>Tap to use camera or choose from library</Text>
        </View>
      </Pressable>
    );
  }

  return (
    <Pressable
      onPress={uploading ? undefined : handlePress}
      style={({ pressed }) => [styles.cardWrap, pressed && !uploading && styles.pressed]}
    >
      <Ionicons name="camera-outline" size={20} color={colors.textMuted} />
      <View style={styles.plusBadge}>
        <Ionicons name="add" size={10} color={colors.textInverse} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  cardWrap: {
    width: '100%',
    aspectRatio: 1,
    backgroundColor: colors.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  plusBadge: {
    position: 'absolute',
    bottom: spacing.sm,
    right: spacing.sm,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: colors.gold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fullWrap: {
    width: '100%',
    aspectRatio: 1,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fullInner: {
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.xl,
  },
  fullLabel: { ...typography.bodyStrong, color: colors.textSecondary },
  fullSub: { ...typography.caption, color: colors.textMuted, textAlign: 'center' },
  pressed: { opacity: 0.7 },
});
