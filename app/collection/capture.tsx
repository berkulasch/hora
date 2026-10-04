import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { Aperture } from '@/components/Aperture';
import { Icon } from '@/components/Icon';
import { PrimaryButton } from '@/components/PrimaryButton';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { FadeInView } from '@/components/ui/FadeInView';
import { PressableScale } from '@/components/ui/PressableScale';
import { useToast } from '@/components/ui/Toast';
import { watchCardTitle } from '@/components/WatchCard';
import { CornerFrame, Viewfinder } from '@/features/add/ScanVisuals';
import { useAuth } from '@/hooks/useAuth';
import { addIdentifiedWatchToCollection, addPhotoToShelfWatch } from '@/services/addWatchFlow';
import { findCollectionItemForWatch } from '@/services/collection';
import { fetchWatch } from '@/services/watches';
import { colors, fonts, radius, shadows, spacing, typography } from '@/theme';
import { CollectionItem, Watch, WatchIdentificationAttributes } from '@/types';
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
  const toast = useToast();
  const { user, loading: authLoading } = useAuth();
  const { watchId, collectionId, share } = useLocalSearchParams<{
    watchId?: string;
    collectionId?: string;
    /** '1' when opened from Watch Detail's Share action without a photo. */
    share?: string;
  }>();
  const shareFirst = share === '1';

  // Loaded data tagged with the (user, watch) it belongs to; loading derived.
  const loadKey = watchId && user ? `${user.uid}:${watchId}` : null;
  const [loaded, setLoaded] = useState<{
    key: string;
    watch: Watch | null;
    item: CollectionItem | null;
  } | null>(null);
  const fresh = loadKey !== null && loaded?.key === loadKey;
  const watch = fresh ? loaded.watch : null;
  const ownedItem = fresh ? loaded.item : null;
  const alreadyOwned = ownedItem != null;
  const loading = loadKey !== null && !fresh;
  const [photo, setPhoto] = useState<PickedPhoto | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!authLoading && !user) router.replace('/(auth)/login');
  }, [authLoading, user, router]);

  useEffect(() => {
    if (!loadKey || !watchId || !user) return;
    let cancelled = false;
    Promise.all([fetchWatch(watchId), findCollectionItemForWatch(user.uid, watchId)])
      .then(([w, existing]) => {
        if (!cancelled) setLoaded({ key: loadKey, watch: w, item: existing ?? null });
      })
      .catch(() => {
        if (!cancelled) setLoaded({ key: loadKey, watch: null, item: null });
      });
    return () => {
      cancelled = true;
    };
  }, [loadKey, watchId, user]);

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
      // Already on the shelf (Watch Detail's "Add photo" / "Share"): add the
      // photo to the existing item instead of re-adding the watch.
      const outcome = ownedItem
        ? await addPhotoToShelfWatch({
            uid: user.uid,
            watch,
            itemId: ownedItem.id,
            photoLocalUri: photo.uri,
            shareToCommunity,
          })
        : await addIdentifiedWatchToCollection({
            uid: user.uid,
            attributes: {
              brand: watch.brand,
              model: watch.model,
              reference: watch.reference,
              confidence: 1,
            } satisfies WatchIdentificationAttributes,
            photoLocalUri: photo.uri,
            shareToCommunity,
            existingWatch: watch,
            collectionId: collectionId && collectionId.length > 0 ? collectionId : null,
          });
      if (shareToCommunity && !outcome.communityPhotoFailed) toast.success('Shared to your followers');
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
      toast.error(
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
          <Aperture size={44} motion="loading" />
        </View>
      </Screen>
    );
  }

  if (!watch) {
    return (
      <Screen>
        <View style={styles.center}>
          <Text style={styles.notFound}>Watch not found.</Text>
          <PrimaryButton label="Go back" variant="secondary" size="sm" onPress={() => router.back()} />
        </View>
      </Screen>
    );
  }

  return (
    <Screen padded={false}>
      <ScreenHeader
        eyebrow={shareFirst ? 'Share' : alreadyOwned ? 'Another angle' : 'To your shelf'}
        title={shareFirst ? 'Photograph it' : alreadyOwned ? 'Add a photo' : 'Show us yours'}
        onBack={() => router.back()}
      />

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <FadeInView>
          <View style={styles.watchCard}>
            <View style={styles.watchThumb}>
              {watch.community.communityPhotoUrl ? (
                <Image source={watch.community.communityPhotoUrl} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} />
              ) : (
                <Icon name="watch-outline" size={20} color={colors.textMuted} />
              )}
            </View>
            <View style={{ flex: 1, gap: 1 }}>
              <Text style={styles.watchBrand}>{watch.brand}</Text>
              <Text style={styles.watchModel} numberOfLines={2}>
                {watchCardTitle(watch)}
              </Text>
              {watch.reference ? <Text style={styles.watchRef}>Ref. {watch.reference}</Text> : null}
            </View>
          </View>
        </FadeInView>

        <View style={[styles.stage, shadows.lg]}>
          {photo ? (
            <Animated.View entering={FadeIn.duration(400)} style={StyleSheet.absoluteFill}>
              <Image source={photo.uri} style={StyleSheet.absoluteFill} contentFit="cover" transition={300} />
              <CornerFrame inset={18} size={28} color="rgba(242,238,230,0.5)" />
              {submitting ? (
                <Animated.View entering={FadeIn.duration(200)} style={[StyleSheet.absoluteFill, styles.submitting]}>
                  <Aperture size={48} motion="loading" tint={colors.goldLight} />
                </Animated.View>
              ) : null}
            </Animated.View>
          ) : (
            <PressableScale
              onPress={() => choose('camera')}
              disabled={submitting}
              scaleTo={0.985}
              style={StyleSheet.absoluteFill}
              accessibilityRole="button"
              accessibilityLabel={`Take a photo of your ${watch.brand}`}
            >
              <Viewfinder />
            </PressableScale>
          )}
        </View>

        {photo ? (
          <View style={styles.photoActions}>
            <PressableScale onPress={() => choose('camera')} disabled={submitting} style={styles.ghostAction}>
              <Icon name="camera-outline" size={15} color={colors.goldLight} />
              <Text style={styles.ghostActionText}>Retake</Text>
            </PressableScale>
            <View style={styles.actionDivider} />
            <PressableScale onPress={() => choose('library')} disabled={submitting} style={styles.ghostAction}>
              <Icon name="images-outline" size={15} color={colors.goldLight} />
              <Text style={styles.ghostActionText}>Choose another</Text>
            </PressableScale>
          </View>
        ) : (
          <View style={styles.captureRow}>
            <PrimaryButton
              label="Take photo"
              icon={<Icon name="camera-outline" size={18} color={colors.textInverse} />}
              onPress={() => choose('camera')}
              style={{ flex: 1 }}
            />
            <PrimaryButton
              label="Library"
              variant="secondary"
              icon={<Icon name="images-outline" size={17} color={colors.textPrimary} />}
              onPress={() => choose('library')}
              style={{ flex: 0.8 }}
            />
          </View>
        )}

        <Text style={styles.rule}>
          {alreadyOwned
            ? '“Wrist shot, lume, dial macro — every photo adds to your watch’s story.”'
            : '“Your shelf is your watches, not the catalogue. A quick photo — and it’s yours.”'}
        </Text>

        {photo ? (
          <FadeInView style={styles.actions}>
            <PrimaryButton
              label={shareFirst ? 'Share to your followers' : alreadyOwned ? 'Add photo' : 'Add to Shelf'}
              onPress={() => handleAdd(shareFirst)}
              loading={submitting}
              disabled={submitting}
            />
            <PrimaryButton
              label={
                shareFirst
                  ? 'Just add the photo'
                  : alreadyOwned
                    ? 'Add photo & share'
                    : 'Add & share with the community'
              }
              variant="secondary"
              onPress={() => handleAdd(!shareFirst)}
              disabled={submitting}
            />
          </FadeInView>
        ) : null}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xxxl * 2, gap: spacing.xl },
  watchCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.goldBorder,
  },
  watchThumb: {
    width: 60,
    height: 60,
    borderRadius: radius.md,
    overflow: 'hidden',
    backgroundColor: colors.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  watchBrand: { ...typography.eyebrow, fontSize: 10 },
  watchModel: { fontFamily: fonts.displaySemiBold, fontSize: 21, lineHeight: 24, color: colors.textPrimary },
  watchRef: { ...typography.caption, fontSize: 12, color: colors.textMuted },

  stage: {
    width: '100%',
    aspectRatio: 0.9,
    borderRadius: radius.xxl,
    overflow: 'hidden',
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.hairlineGold,
  },
  submitting: { backgroundColor: 'rgba(6,6,7,0.5)', alignItems: 'center', justifyContent: 'center' },
  photoActions: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginTop: -spacing.sm },
  ghostAction: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: spacing.sm, paddingHorizontal: spacing.lg },
  ghostActionText: { ...typography.label, color: colors.goldLight },
  actionDivider: { width: StyleSheet.hairlineWidth, height: 16, backgroundColor: colors.border },
  captureRow: { flexDirection: 'row', gap: spacing.sm, marginTop: -spacing.sm },
  rule: {
    fontFamily: fonts.displayItalic,
    fontSize: 18,
    lineHeight: 25,
    color: colors.textSecondary,
    textAlign: 'center',
    paddingHorizontal: spacing.lg,
  },
  actions: { gap: spacing.sm },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.lg },
  notFound: { ...typography.title, color: colors.textPrimary },
});
