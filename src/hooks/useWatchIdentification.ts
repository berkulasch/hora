import * as ImageManipulator from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { useCallback, useState } from 'react';
import { Alert, Platform } from 'react-native';
import { addIdentifiedWatchToCollection } from '@/services/addWatchFlow';
import { canSubmitToCatalog, enrichWatchDetails, isVisionAvailable } from '@/services/geminiVision';
import { matchWatchesFromAttributes } from '@/services/matchWatchCatalog';
import { setUserPriceOnCatalogWatch } from '@/services/submitWatchCatalog';
import { identifyWatchFromPhoto } from '@/services/watchIdentify';
import {
  ConfirmedWatchDetails,
  CurrencyCode,
  Watch,
  WatchIdentificationAttributes,
  WatchIdentificationResult,
} from '@/types';
import { getErrorMessage } from '@/utils/errorMessage';

export type IdentificationPhase =
  | 'idle'
  | 'picking'
  | 'identifying'
  | 'results'
  | 'enriching'
  | 'reviewing'
  | 'submitting';

export type WatchDetailsFormInput = {
  brand: string;
  collection: string;
  model: string;
  reference: string;
  price: string; // raw text — validated and parsed here
  currency: CurrencyCode;
};

export type SubmitCorrectionOutcome = { ok: boolean; error?: string };

type PickResult = {
  localUri: string;
  base64: string;
  mimeType: string;
};

/** Longer edge, in px, for the identification image. Gemini reads plenty of
 *  detail at 1024; anything larger just balloons the base64 payload and can
 *  choke the RN → native bridge on iOS. */
const MAX_IDENTIFY_EDGE = 1024;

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
      quality: 0.9,
      allowsEditing: true,
      aspect: [1, 1],
      // Don't ask the picker for base64 — a full-resolution iPhone photo
      // encoded as base64 blows past the RN bridge string limit and the
      // fetch fails with a native "cannot parse response" error. We
      // downscale first, then encode.
    });
  } else {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permission required', 'Photo library access is needed to select a watch photo.');
      return null;
    }
    result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: 'images',
      quality: 0.9,
      allowsEditing: true,
      aspect: [1, 1],
    });
  }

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

function confirmedToAttributes(confirmed: ConfirmedWatchDetails): WatchIdentificationAttributes {
  return {
    brand: confirmed.brand,
    model: confirmed.model,
    reference: confirmed.reference,
    collection: confirmed.collection.trim() || null,
    confidence: 1,
    estimatedPriceUsd: confirmed.priceUsd,
  };
}

export function useWatchIdentification(uid: string | undefined) {
  const [phase, setPhase] = useState<IdentificationPhase>('idle');
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [photoBase64, setPhotoBase64] = useState<string | null>(null);
  const [photoMimeType, setPhotoMimeType] = useState('image/jpeg');
  const [result, setResult] = useState<WatchIdentificationResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Correction / review state. `confirmed` and `resolvedWatch` are mutually
  // exclusive: either the user's corrected details resolved to an existing
  // catalog watch (resolvedWatch set, confirmed set for display only), or
  // they didn't and a brand-new watch will be created from `confirmed` +
  // `reviewAttributes` (AI-enriched, but never overwriting confirmed fields).
  const [confirmed, setConfirmed] = useState<ConfirmedWatchDetails | null>(null);
  const [reviewAttributes, setReviewAttributes] = useState<WatchIdentificationAttributes | null>(null);
  const [resolvedWatch, setResolvedWatch] = useState<Watch | null>(null);
  // Only meaningful when a correction (`confirmed`) resolved to an existing
  // catalog watch that ALREADY has a valid price — never overwritten
  // silently, so the review screen must show both values and the user must
  // explicitly opt in via this flag before addToCatalog() will replace it.
  const [confirmOverwritePrice, setConfirmOverwritePrice] = useState(false);

  const reset = useCallback(() => {
    setPhase('idle');
    setPhotoUri(null);
    setPhotoBase64(null);
    setPhotoMimeType('image/jpeg');
    setResult(null);
    setError(null);
    setConfirmed(null);
    setReviewAttributes(null);
    setResolvedWatch(null);
    setConfirmOverwritePrice(false);
  }, []);

  const choosePhoto = useCallback(
    (source: 'camera' | 'library') => {
      if (!uid) {
        Alert.alert('Sign in required', 'Sign in to add watches from photos.');
        return;
      }

      setPhase('picking');
      setError(null);
      setConfirmed(null);
      setReviewAttributes(null);
      setResolvedWatch(null);
      setConfirmOverwritePrice(false);

      pickWatchPhoto(source)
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
            setResult(null);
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
    setConfirmed(null);
    setReviewAttributes(null);
    setResolvedWatch(null);
    setConfirmOverwritePrice(false);
    try {
      const identification = await identifyWatchFromPhoto(photoBase64, photoMimeType);
      setResult(identification);
      setPhase('results');
    } catch (err) {
      setResult(null);
      setError(getErrorMessage(err, 'Could not identify the watch from this photo.'));
      setPhase('results');
    }
  }, [photoBase64, photoMimeType]);

  /** Explicit selection of a Catalog Match / possible-match suggestion —
   * always a deliberate tap, never automatic for a merely-similar watch. */
  const selectMatch = useCallback((watch: Watch) => {
    setResolvedWatch(watch);
    setConfirmed(null);
    setReviewAttributes(null);
    setConfirmOverwritePrice(false);
    setPhase('reviewing');
  }, []);

  /** Returns to the initial results screen from the review step, discarding
   * whatever correction/selection was in progress — a full re-identification
   * is not needed, `result` is untouched. */
  const backToResults = useCallback(() => {
    setConfirmed(null);
    setReviewAttributes(null);
    setResolvedWatch(null);
    setConfirmOverwritePrice(false);
    setPhase('results');
  }, []);

  /**
   * Handles the "Edit details" / "Not quite right? Correct details" form
   * submission. The corrected Brand/Model/Reference/Price/Currency become
   * authoritative from this point on:
   *  1. Re-searches the catalog using the corrected, normalized reference
   *     (or brand+model when no reference) — an exact match here means the
   *     user just described an existing catalog watch, so we link to it
   *     rather than ever creating a duplicate.
   *  2. If nothing matches, sends the corrected identity through AI
   *     enrichment to fill in the remaining specs — the model is told the
   *     identity is already confirmed and never asked to re-guess it.
   * Either way this lands on the Review screen; nothing is written to
   * Supabase yet.
   */
  const submitCorrection = useCallback(
    async (input: WatchDetailsFormInput): Promise<SubmitCorrectionOutcome> => {
      const brand = input.brand.trim();
      const model = input.model.trim();
      const reference = input.reference.trim();
      const collection = input.collection.trim();

      if (!brand || !model) {
        return { ok: false, error: 'Brand and model are required.' };
      }

      let priceUsd: number | null = null;
      if (input.price.trim()) {
        const parsed = Number(input.price.trim());
        if (!Number.isFinite(parsed) || parsed < 0) {
          return { ok: false, error: 'Price must be a non-negative number.' };
        }
        priceUsd = parsed;
      }

      const confirmedDetails: ConfirmedWatchDetails = {
        brand,
        collection,
        model,
        reference,
        priceUsd,
        currency: input.currency,
      };

      const matchAttributes: WatchIdentificationAttributes = {
        ...(result?.attributes ?? {}),
        brand,
        model,
        reference: reference || null,
        collection: collection || null,
      };

      const [exact] = await matchWatchesFromAttributes(matchAttributes);
      setConfirmed(confirmedDetails);
      setConfirmOverwritePrice(false);

      if (exact) {
        setResolvedWatch(exact);
        setReviewAttributes(null);
        setPhase('reviewing');
        return { ok: true };
      }

      setResolvedWatch(null);
      setPhase('enriching');

      if (isVisionAvailable() && photoBase64) {
        try {
          const enriched = await enrichWatchDetails(photoBase64, photoMimeType, confirmedDetails);
          setReviewAttributes(enriched);
        } catch {
          setReviewAttributes(confirmedToAttributes(confirmedDetails));
        }
      } else {
        setReviewAttributes(confirmedToAttributes(confirmedDetails));
      }

      setPhase('reviewing');
      return { ok: true };
    },
    [result, photoBase64, photoMimeType],
  );

  /**
   * Backs both "Add to Catalog" and "Add to Catalog & Share", from either the
   * initial results screen (a genuine exact match, or attributes good enough
   * to submit as-is) or the Review screen (a corrected/enriched new watch, or
   * a match found after correction). `shareToCommunity` is the only thing
   * that differs in behavior between the two buttons.
   */
  const addToCatalog = useCallback(
    async (shareToCommunity: boolean): Promise<Watch | null> => {
      if (!uid || !photoUri) return null;

      let existingWatch = resolvedWatch ?? result?.matches[0] ?? null;

      let attributesToSubmit: WatchIdentificationAttributes;
      let currency = 'USD';
      let priceSource: 'user' | 'ai_estimate' = 'ai_estimate';

      if (existingWatch) {
        attributesToSubmit =
          result?.attributes ?? {
            brand: existingWatch.brand,
            model: existingWatch.model,
            reference: existingWatch.reference,
            confidence: 1,
          };
      } else if (confirmed) {
        attributesToSubmit = reviewAttributes ?? confirmedToAttributes(confirmed);
        currency = confirmed.currency;
        priceSource = 'user';
      } else {
        if (!result?.attributes || !canSubmitToCatalog(result.attributes)) {
          Alert.alert(
            'Need more detail',
            'We could not read enough from this photo. Make sure the brand and model are visible, then try again.',
          );
          return null;
        }
        attributesToSubmit = result.attributes;
      }

      setPhase('submitting');
      try {
        // Matching an existing catalog watch never touches its price on its
        // own — a photo upload alone must never silently overwrite catalog
        // data. This only fires when the user actually typed a price into
        // the correction form (`confirmed.priceUsd`), and only writes when
        // either the watch has no valid price yet, or the user explicitly
        // opted into replacing an existing one via confirmOverwritePrice.
        if (existingWatch && confirmed?.priceUsd != null) {
          const hasValidExistingPrice = existingWatch.price.marketPriceUsd > 0;
          if (!hasValidExistingPrice || confirmOverwritePrice) {
            existingWatch = await setUserPriceOnCatalogWatch(
              existingWatch.id,
              confirmed.priceUsd,
              confirmed.currency,
            );
          }
        }

        const outcome = await addIdentifiedWatchToCollection({
          uid,
          attributes: attributesToSubmit,
          photoLocalUri: photoUri,
          shareToCommunity,
          existingWatch,
          currency,
          priceSource,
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
        setPhase(confirmed || resolvedWatch ? 'reviewing' : 'results');
        return null;
      }
    },
    [uid, photoUri, resolvedWatch, result, confirmed, reviewAttributes, confirmOverwritePrice],
  );

  return {
    phase,
    photoUri,
    result,
    error,
    confirmed,
    reviewAttributes,
    resolvedWatch,
    confirmOverwritePrice,
    setConfirmOverwritePrice,
    reset,
    choosePhoto,
    showPhotoPicker,
    retryIdentification,
    selectMatch,
    backToResults,
    submitCorrection,
    addToCatalog,
  };
}
