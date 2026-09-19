import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Aperture } from '@/components/Aperture';
import { Icon } from '@/components/Icon';
import { PrimaryButton } from '@/components/PrimaryButton';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { watchCardTitle } from '@/components/WatchCard';
import { useAuth } from '@/hooks/useAuth';
import { addIdentifiedWatchToCollection } from '@/services/addWatchFlow';
import { findCollectionItemForWatch } from '@/services/collection';
import { fetchWatch } from '@/services/watches';
import { colors, radius, shadows, spacing, typography } from '@/theme';
import { Watch, WatchIdentificationAttributes } from '@/types';
import { getErrorMessage } from '@/utils/errorMessage';

type PickedPhoto = { uri: string };

/**
 * "No photo, no shelf." The catalog is not the shelf — a watch only joins the
 * shelf once its owner photographs it. This screen is the single path in from
 * Explore and Watch Detail when the user has already picked WHICH catalog
 * watch is theirs. It never touches identification: the watch is known;
 * only the ownership photo is missing.
 */
export default function CaptureOwnershipPhotoScreen() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const { watchId, collectionId } = useLocalSearchParams<{
    watchId?: string;
    collectionId?: string;
  }>();

  const [watch, setWatch] = useState<Watch | null>(null);
  const [alreadyOwned, setAlreadyOwned] = useState(false);
  const [loading, setLoading] = useState(true);
  const [photo, setPhoto] = useState<PickedPhoto | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!authLoading && !user) router.replace('/(auth)/login');
  }, [authLoading, user, router]);

  useEffect(() => {
    let cancelled = false;
    if (!watchId || !user) {
      setLoading(false);
      return;
    }
    Promise.all([fetchWatch(watchId), findCollectionItemForWatch(user.uid, watchId)])
      .then(([w, existing]) => {
        if (!cancelled) {
          setWatch(w);
          setAlreadyOwned(existing != null);
          setLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [watchId, user]);

  async function choose(source: 'camera' | 'library') {
    const permission =
      source === 'camera'
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (permission.status !== 'granted') {
      Alert.alert(
        'Permission required',
        source === 'camera'
          ? 'Camera access is needed to photograph your watch.'
          : 'Photo library access is needed to select a watch photo.',
      );
      return;
    }
    const result =
      source === 'camera'
        ? await ImagePicker.launchCameraAsync({
            mediaTypes: 'images',
            quality: 0.8,
            allowsEditing: true,
            aspect: [1, 1],
          })
        : await ImagePicker.launchImageLibraryAsync({
            mediaTypes: 'images',
            quality: 0.8,
            allowsEditing: true,
            aspect: [1, 1],
          });
    if (result.canceled || !result.assets[0]) return;
    setPhoto({ uri: result.assets[0].uri });
  }

  async function handleAdd(shareToCommunity: boolean) {
    if (!user || !watch || !photo) return;
    setSubmitting(true);
    try {
      const attributes: WatchIdentificationAttributes = {
        brand: watch.brand,
        model: watch.model,
        reference: watch.reference,
        confidence: 1,
      };
      const outcome = await addIdentifiedWatchToCollection({
        uid: user.uid,
        attributes,
        photoLocalUri: photo.uri,
        shareToCommunity,
        existingWatch: watch,
        collectionId: collectionId && collectionId.length > 0 ? collectionId : null,
      });
      if (outcome.communityPhotoFailed) {
        Alert.alert(
          'Saved, but not shared',
          alreadyOwned
            ? `Your photo of ${watch.brand} ${watch.model} was saved to your shelf, but could not be posted to Community Photos: ${outcome.communityPhotoError ?? 'unknown error'}`
            : `${watch.brand} ${watch.model} was added to your shelf, but the photo could not be posted to Community Photos: ${outcome.communityPhotoError ?? 'unknown error'}`,
        );
      }
      if (alreadyOwned) {
        // Came from Watch Detail's Upload Photo action — send them back so
        // the new photo appears in place, no extra tab-switch.
        router.back();
      } else {
        router.replace('/(tabs)/collection');
      }
    } catch (err) {
      Alert.alert(
        alreadyOwned ? 'Could not add photo' : 'Could not add watch',
        getErrorMessage(err, 'Try again in a moment.'),
      );
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <Screen>
        <View style={styles.center}>
          <ActivityIndicator color={colors.gold} />
        </View>
      </Screen>
    );
  }

  if (!watch) {
    return (
      <Screen>
        <View style={styles.center}>
          <Text style={styles.notFound}>Watch not found.</Text>
        </View>
      </Screen>
    );
  }

  return (
    <Screen padded={false}>
      <ScreenHeader
        eyebrow={alreadyOwned ? 'Another angle' : 'To your shelf'}
        title={alreadyOwned ? `Add a shot of your ${watch.model}` : `Show us your ${watch.model}`}
        onBack={() => router.back()}
      />

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.ruleCard}>
          <Aperture size={40} motion={submitting ? 'loading' : 'idle'} />
          <Text style={styles.ruleBody}>
            {alreadyOwned
              ? 'Wrist shot, lume, dial macro — every photo adds to your watch’s story on your shelf and in Community Photos.'
              : 'Your shelf is your watches, not the catalog. A quick photo — wrist shot, box shot, whatever — and it’s yours.'}
          </Text>
        </View>

        <View style={styles.photoSection}>
          {photo ? (
            <View style={styles.photoWrap}>
              <Image source={photo.uri} style={styles.photo} contentFit="cover" transition={200} />
            </View>
          ) : (
            <Pressable
              onPress={() => choose('camera')}
              disabled={submitting}
              style={({ pressed }) => [styles.emptyPhoto, pressed && styles.pressed]}
            >
              <View style={styles.emptyPhotoInner}>
                <Icon name="camera-outline" size={36} color={colors.textMuted} />
                <Text style={styles.emptyPhotoLabel}>Take a photo of your {watch.brand}</Text>
                <Text style={styles.emptyPhotoSub}>Tap to open the camera</Text>
              </View>
            </Pressable>
          )}

          {photo ? (
            <View style={styles.photoActions}>
              <Pressable
                onPress={() => choose('camera')}
                disabled={submitting}
                style={({ pressed }) => [styles.secondaryAction, pressed && styles.pressed]}
              >
                <Icon name="camera-outline" size={16} color={colors.goldMuted} />
                <Text style={styles.secondaryActionText}>Retake</Text>
              </Pressable>
              <Pressable
                onPress={() => choose('library')}
                disabled={submitting}
                style={({ pressed }) => [styles.secondaryAction, pressed && styles.pressed]}
              >
                <Icon name="images-outline" size={16} color={colors.goldMuted} />
                <Text style={styles.secondaryActionText}>Choose another</Text>
              </Pressable>
            </View>
          ) : (
            <View style={styles.captureRow}>
              <PrimaryButton
                label="Take Photo"
                onPress={() => choose('camera')}
                style={styles.captureBtn}
              />
              <PrimaryButton
                label="Choose Photo"
                variant="secondary"
                onPress={() => choose('library')}
                style={styles.captureBtn}
              />
            </View>
          )}
        </View>

        <View style={styles.watchCard}>
          <View style={styles.watchThumbWrap}>
            {watch.community.communityPhotoUrl ? (
              <Image
                source={watch.community.communityPhotoUrl}
                style={styles.watchThumb}
                contentFit="cover"
              />
            ) : (
              <View style={styles.watchThumbPlaceholder}>
                <Icon name="watch-outline" size={20} color={colors.textMuted} />
              </View>
            )}
          </View>
          <View style={styles.watchInfo}>
            <Text style={styles.watchBrand}>{watch.brand}</Text>
            <Text style={styles.watchModel} numberOfLines={2}>
              {watchCardTitle(watch)}
            </Text>
            {watch.reference ? <Text style={styles.watchRef}>{watch.reference}</Text> : null}
          </View>
        </View>

        {photo ? (
          <View style={styles.actions}>
            <PrimaryButton
              label={
                submitting
                  ? alreadyOwned
                    ? 'Adding…'
                    : 'Adding…'
                  : alreadyOwned
                    ? 'Add Photo'
                    : 'Add to Shelf'
              }
              onPress={() => handleAdd(false)}
              loading={submitting}
              disabled={submitting}
            />
            <PrimaryButton
              label={
                submitting
                  ? 'Adding & Sharing…'
                  : alreadyOwned
                    ? 'Add Photo & Share'
                    : 'Add to Shelf & Share'
              }
              variant="secondary"
              onPress={() => handleAdd(true)}
              loading={submitting}
              disabled={submitting}
            />
          </View>
        ) : null}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.lg,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadows.sm,
  },
  headerText: { flex: 1, gap: 2 },
  headerEyebrow: {
    fontFamily: 'Geist_600SemiBold',
    fontSize: 11,
    color: colors.goldMuted,
    letterSpacing: 0.8,
    textTransform: 'uppercase',
  },
  headerTitle: { ...typography.title, color: colors.textPrimary },
  content: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xxxl,
    gap: spacing.lg,
  },
  ruleCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.goldBorder,
    borderRadius: radius.lg,
    padding: spacing.lg,
    ...shadows.sm,
  },
  ruleBody: {
    ...typography.caption,
    color: colors.textSecondary,
    lineHeight: 20,
    flex: 1,
  },
  photoSection: { gap: spacing.md },
  emptyPhoto: {
    width: '100%',
    aspectRatio: 1,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadows.sm,
  },
  emptyPhotoInner: {
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.xl,
  },
  emptyPhotoLabel: { ...typography.bodyStrong, color: colors.textSecondary, textAlign: 'center' },
  emptyPhotoSub: { ...typography.caption, color: colors.textMuted, textAlign: 'center' },
  photoWrap: {
    width: '100%',
    aspectRatio: 1,
    borderRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: colors.surfaceElevated,
    ...shadows.md,
  },
  photo: { width: '100%', height: '100%' },
  photoActions: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: spacing.lg,
  },
  secondaryAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
  },
  secondaryActionText: { ...typography.caption, color: colors.textSecondary },
  captureRow: { flexDirection: 'row', gap: spacing.md },
  captureBtn: { flex: 1 },
  watchCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    ...shadows.sm,
  },
  watchThumbWrap: {
    width: 56,
    height: 56,
    borderRadius: radius.md,
    overflow: 'hidden',
    backgroundColor: colors.surfaceElevated,
  },
  watchThumb: { width: '100%', height: '100%' },
  watchThumbPlaceholder: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  watchInfo: { flex: 1, gap: 2 },
  watchBrand: {
    fontFamily: 'Geist_600SemiBold',
    fontSize: 11,
    color: colors.goldMuted,
    letterSpacing: 0.6,
    textTransform: 'uppercase',
  },
  watchModel: { ...typography.bodyStrong, color: colors.textPrimary },
  watchRef: { ...typography.caption, color: colors.textMuted },
  actions: { gap: spacing.sm },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  notFound: { ...typography.body, color: colors.textMuted },
  pressed: { opacity: 0.75 },
});
