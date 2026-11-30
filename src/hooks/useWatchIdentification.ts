import * as ImageManipulator from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { useCallback, useState } from 'react';
import { Alert, Platform } from 'react-native';
import { addIdentifiedWatchToCollection } from '@/services/addWatchFlow';
import { ensureAiPhotoConsent } from '@/services/aiConsent';
import { canSubmitToCatalog } from '@/services/watchVision';
import { identifyWatchFromPhoto } from '@/services/watchIdentify';
import { Watch, WatchIdentificationResult } from '@/types';
import { getErrorMessage } from '@/utils/errorMessage';

export type IdentificationPhase = 'idle' | 'picking' | 'identifying' | 'results' | 'submitting';

type PickResult = {
  localUri: string;
  base64: string;
  mimeType: string;
};

/** Longer edge, in px, for the identification image. The vision model reads
 *  plenty of detail at 1024 (DeepSeek caps an image at ~1024 tokens anyway);
 *  anything larger just balloons the base64 payload and can choke the
 *  RN → native bridge on iOS. */
const MAX_IDENTIFY_EDGE = 1024;

/** Camera only — a watch joins the shelf when its owner photographs it, so
 *  there is no library path in. */
async function pickWatchPhoto(): Promise<PickResult | null> {
  const { status } = await ImagePicker.requestCameraPermissionsAsync();
  if (status !== 'granted') {
    Alert.alert('Permission required', 'Camera access is needed to photograph your watch.');
    return null;
  }
  const result = await ImagePicker.launchCameraAsync({
    mediaTypes: 'images',
    quality: 0.9,
    allowsEditing: true,
    aspect: [1, 1],
    // Don't ask the picker for base64 — a full-resolution iPhone photo
    // encoded as base64 blows past the RN bridge string limit and the
    // fetch fails with a native "cannot parse response" error. We
    // downscale first, then encode.
  });

  if (result.canceled || !result.assets[0]) return null;

  const asset = result.assets[0];

  // Downscale and re-encode as JPEG so the base64 stays small enough for
  // the JSON body sent to identify-watch. 1024px longer edge + 0.7 quality
  // typically lands under ~200 KB base64 — well within safe fetch range.
  try {
    const shrunk = await ImageManipulator.manipulateAsync(
      asset.uri,
      [{ resize: { width: MAX_IDENTIFY_EDGE } }],
      {
        compress: 0.7,
        format: ImageManipulator.SaveFormat.JPEG,
        base64: true,
      },
    );
    if (!shrunk.base64) {
      Alert.alert('Error', 'Could not process the selected photo. Try another image.');
      return null;
    }
    return {
      localUri: shrunk.uri,
      base64: shrunk.base64,
      mimeType: 'image/jpeg',
    };
  } catch (err) {
    Alert.alert(
      'Error',
      err instanceof Error ? err.message : 'Could not process the selected photo.',
    );
    return null;
  }
}

export function useWatchIdentification(uid: string | undefined) {
  const [phase, setPhase] = useState<IdentificationPhase>('idle');
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [photoBase64, setPhotoBase64] = useState<string | null>(null);
  const [photoMimeType, setPhotoMimeType] = useState('image/jpeg');
  const [result, setResult] = useState<WatchIdentificationResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const reset = useCallback(() => {
    setPhase('idle');
    setPhotoUri(null);
    setPhotoBase64(null);
    setPhotoMimeType('image/jpeg');
    setResult(null);
    setError(null);
  }, []);

  const choosePhoto = useCallback(
    () => {
      if (!uid) {
        Alert.alert('Sign in required', 'Sign in to add watches from photos.');
        return;
      }

      setPhase('picking');
      setError(null);

      ensureAiPhotoConsent(uid)
        .then((agreed) => (agreed ? pickWatchPhoto() : null))
        .then(async (picked) => {
          if (!picked) {
            setPhase('idle');
            return;
          }

          setPhotoUri(picked.localUri);
          setPhotoBase64(picked.base64);
          setPhotoMimeType(picked.mimeType);
          setPhase('identifying');

          try {
            const identification = await identifyWatchFromPhoto(picked.base64, picked.mimeType);
            setResult(identification);
            setPhase('results');
          } catch (err) {
            setError(getErrorMessage(err, 'Could not identify the watch from this photo.'));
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

  const retryIdentification = useCallback(async () => {
    if (!photoBase64) return;
    setPhase('identifying');
    setError(null);
    try {
      const identification = await identifyWatchFromPhoto(photoBase64, photoMimeType);
      setResult(identification);
      setPhase('results');
    } catch (err) {
      setError(getErrorMessage(err, 'Could not identify the watch from this photo.'));
      setPhase('results');
    }
  }, [photoBase64, photoMimeType]);

  /**
   * Backs both "Add to Shelf" and "Add & share". The AI identification is
   * final: brand, model and price can't be edited. An exact catalog match
   * reuses that watch (its price is never touched); otherwise a new catalog
   * watch is created from the AI attributes with the AI's estimated price.
   */
  const addToCatalog = useCallback(
    async (shareToCommunity: boolean): Promise<Watch | null> => {
      if (!uid || !photoUri || !result) return null;

      const existingWatch = result.matches[0] ?? null;
      if (!existingWatch && !canSubmitToCatalog(result.attributes)) {
        Alert.alert(
          'Need more detail',
          'We could not read enough from this photo. Make sure the brand and model are visible, then try again.',
        );
        return null;
      }

      setPhase('submitting');
      try {
        const outcome = await addIdentifiedWatchToCollection({
          uid,
          attributes: result.attributes,
          photoLocalUri: photoUri,
          shareToCommunity,
          existingWatch,
          currency: 'USD',
          priceSource: 'ai_estimate',
        });

        if (outcome.communityPhotoFailed) {
          Alert.alert(
            'Added, but not shared',
            `${outcome.watch.brand} ${outcome.watch.model} was added to your shelf, but the photo could not be added to Community Photos: ${outcome.communityPhotoError ?? 'unknown error'}`,
          );
        }

        return outcome.watch;
      } catch (err) {
        const message = getErrorMessage(err, 'Try again with a clearer photo.');
        // Alert.alert is a no-op on react-native-web.
        if (Platform.OS === 'web') window.alert(`Could not add watch\n\n${message}`);
        else Alert.alert('Could not add watch', message);
        setPhase('results');
        return null;
      }
    },
    [uid, photoUri, result],
  );

  return {
    phase,
    photoUri,
    result,
    error,
    reset,
    choosePhoto,
    retryIdentification,
    addToCatalog,
  };
}
