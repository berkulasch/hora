import * as ImagePicker from 'expo-image-picker';
import { useCallback, useState } from 'react';
import { Alert } from 'react-native';
import { addToCollection, addWatchPhoto } from '@/services/collection';
import { canSubmitToCatalog } from '@/services/geminiVision';
import { identifyWatchFromPhoto, refineWatchIdentificationByReference } from '@/services/watchIdentify';
import { shareWatchToCommunity } from '@/services/shareWatchCommunity';
import { submitWatchToCatalog } from '@/services/submitWatchCatalog';
import { uploadPhoto, watchPhotoPath } from '@/services/storage';
import { getUserProfile } from '@/services/user';
import { Watch, WatchIdentificationResult } from '@/types';
import { getErrorMessage } from '@/utils/errorMessage';
import { normalizeReference } from '@/utils/normalizeReference';

export type IdentificationPhase =
  | 'idle'
  | 'picking'
  | 'identifying'
  | 'results'
  | 'adding'
  | 'submitting';

export type ReferenceRefinementOutcome = { ok: boolean; error?: string };

type PickResult = {
  localUri: string;
  base64: string;
  mimeType: string;
};

async function pickWatchPhoto(source: 'camera' | 'library'): Promise<PickResult | null> {
  let result: ImagePicker.ImagePickerResult;

  if (source === 'camera') {
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permission required', 'Camera access is needed to photograph your watch.');
      return null;
    }
    result = await ImagePicker.launchCameraAsync({
      mediaTypes: 'images',
      quality: 0.8,
      allowsEditing: true,
      aspect: [1, 1],
      base64: true,
    });
  } else {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permission required', 'Photo library access is needed to select a watch photo.');
      return null;
    }
    result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: 'images',
      quality: 0.8,
      allowsEditing: true,
      aspect: [1, 1],
      base64: true,
    });
  }

  if (result.canceled || !result.assets[0]) return null;

  const asset = result.assets[0];
  if (!asset.base64) {
    Alert.alert('Error', 'Could not read the selected photo. Try another image.');
    return null;
  }

  return {
    localUri: asset.uri,
    base64: asset.base64,
    mimeType: asset.mimeType ?? 'image/jpeg',
  };
}

export function useWatchIdentification(uid: string | undefined) {
  const [phase, setPhase] = useState<IdentificationPhase>('idle');
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [photoBase64, setPhotoBase64] = useState<string | null>(null);
  const [photoMimeType, setPhotoMimeType] = useState('image/jpeg');
  const [result, setResult] = useState<WatchIdentificationResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refining, setRefining] = useState(false);
  const [refinementNote, setRefinementNote] = useState<string | null>(null);

  const reset = useCallback(() => {
    setPhase('idle');
    setPhotoUri(null);
    setPhotoBase64(null);
    setPhotoMimeType('image/jpeg');
    setResult(null);
    setError(null);
    setRefinementNote(null);
  }, []);

  const choosePhoto = useCallback(
    (source: 'camera' | 'library') => {
      if (!uid) {
        Alert.alert('Sign in required', 'Sign in to add watches from photos.');
        return;
      }

      setPhase('picking');
      setError(null);

      pickWatchPhoto(source)
        .then(async (picked) => {
          if (!picked) {
            setPhase('idle');
            return;
          }

          setPhotoUri(picked.localUri);
          setPhotoBase64(picked.base64);
          setPhotoMimeType(picked.mimeType);
          setRefinementNote(null);
          setPhase('identifying');

          try {
            const identification = await identifyWatchFromPhoto(picked.base64, picked.mimeType);
            setResult(identification);
            setPhase('results');
          } catch (err) {
            setError(
              getErrorMessage(err, 'Could not identify the watch from this photo.'),
            );
            setPhase('results');
          }
        })
        .catch(() => {
          setError('Could not access the photo.');
          setPhase('idle');
        });
    },
    [uid],
  );

  const showPhotoPicker = useCallback(() => {
    Alert.alert('Add Watch', 'Photograph your watch to identify it automatically.', [
      { text: 'Take Photo', onPress: () => choosePhoto('camera') },
      { text: 'Choose from Library', onPress: () => choosePhoto('library') },
      { text: 'Cancel', style: 'cancel' },
    ]);
  }, [choosePhoto]);

  const retryIdentification = useCallback(async () => {
    if (!photoBase64) return;
    setPhase('identifying');
    setError(null);
    setRefinementNote(null);
    try {
      const identification = await identifyWatchFromPhoto(photoBase64, photoMimeType);
      setResult(identification);
      setPhase('results');
    } catch (err) {
      setError(getErrorMessage(err, 'Could not identify the watch from this photo.'));
      setPhase('results');
    }
  }, [photoBase64, photoMimeType]);

  const addMatchedWatch = useCallback(
    async (watch: Watch, shareToCommunity = false): Promise<string | null> => {
      if (!uid || !photoUri) return null;

      setPhase('adding');
      try {
        const itemId = await addToCollection(uid, watch.id || watch.slug);
        const photoId = `${Date.now()}`;
        const downloadUrl = await uploadPhoto(photoUri, watchPhotoPath(uid, itemId, photoId));
        await addWatchPhoto(uid, itemId, {
          id: photoId,
          uri: downloadUrl,
          addedAt: Date.now(),
        });

        if (shareToCommunity) {
          const profile = await getUserProfile(uid);
          if (profile) {
            await shareWatchToCommunity({
              authorId: uid,
              authorUsername: profile.username,
              authorDisplayName: profile.displayName,
              watch,
              imageUrl: downloadUrl,
            });
          }
        }

        return itemId;
      } catch {
        Alert.alert('Error', 'Could not add this watch to your collection.');
        setPhase('results');
        return null;
      }
    },
    [uid, photoUri],
  );

  const submitNewWatch = useCallback(
    async (shareToCommunity: boolean): Promise<Watch | null> => {
      if (!uid || !photoUri || !result?.attributes) return null;

      if (!canSubmitToCatalog(result.attributes)) {
        Alert.alert(
          'Need more detail',
          'We could not read enough from this photo. Make sure the brand and model are visible, then try again.',
        );
        return null;
      }

      setPhase('submitting');
      try {
        const profile = await getUserProfile(uid);
        if (!profile) throw new Error('Profile not found.');

        const watch = await submitWatchToCatalog(uid, result.attributes, photoUri);
        const itemId = await addToCollection(uid, watch.id);
        const photoId = `${Date.now()}`;
        const downloadUrl = await uploadPhoto(photoUri, watchPhotoPath(uid, itemId, photoId));
        await addWatchPhoto(uid, itemId, {
          id: photoId,
          uri: downloadUrl,
          addedAt: Date.now(),
        });

        if (shareToCommunity) {
          await shareWatchToCommunity({
            authorId: uid,
            authorUsername: profile.username,
            authorDisplayName: profile.displayName,
            watch,
            imageUrl: watch.community.communityPhotoUrl ?? downloadUrl,
            isNewToCatalog: true,
          });
        }

        return watch;
      } catch (err) {
        Alert.alert(
          'Could not add watch',
          err instanceof Error ? err.message : 'Try again with a clearer photo.',
        );
        setPhase('results');
        return null;
      }
    },
    [uid, photoUri, result],
  );

  const refineWithReference = useCallback(
    async (referenceInput: string): Promise<ReferenceRefinementOutcome> => {
      const normalized = normalizeReference(referenceInput);
      if (!normalized) {
        return { ok: false, error: 'Enter a reference number.' };
      }
      if (!photoBase64 || !result?.attributes) {
        return { ok: false, error: 'Photo not available. Start over and try again.' };
      }

      setRefining(true);
      try {
        const refined = await refineWatchIdentificationByReference(
          photoBase64,
          photoMimeType,
          normalized,
          result.attributes,
        );

        if (refined.status === 'unverifiable') {
          return {
            ok: false,
            error: "We couldn't verify this reference. Check the number or edit the details manually.",
          };
        }

        setResult({
          attributes: refined.attributes,
          searchQuery: refined.searchQuery,
          matches: refined.matches,
        });
        setRefinementNote(
          refined.status === 'inconsistent'
            ? 'This reference doesn’t quite match what we see in the photo — double-check the corrected details below.'
            : null,
        );
        return { ok: true };
      } catch (err) {
        return { ok: false, error: getErrorMessage(err, 'Could not verify this reference. Try again.') };
      } finally {
        setRefining(false);
      }
    },
    [photoBase64, photoMimeType, result],
  );

  return {
    phase,
    photoUri,
    result,
    error,
    refining,
    refinementNote,
    reset,
    choosePhoto,
    showPhotoPicker,
    retryIdentification,
    addMatchedWatch,
    submitNewWatch,
    refineWithReference,
  };
}
