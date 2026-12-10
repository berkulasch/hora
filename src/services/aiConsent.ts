import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { Alert, Linking } from 'react-native';

/**
 * One-time consent before a watch photo is sent to a third-party AI
 * (App Store guideline 5.1.2(i)). Stored per account on this device; bump
 * the version if the provider or what is shared changes, so users are asked
 * again.
 */
// v2: provider changed from DeepSeek to OpenAI.
const CONSENT_VERSION = 2;
const key = (uid: string) => `hora:aiConsent:v${CONSENT_VERSION}:${uid}`;

async function hasConsented(uid: string): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(key(uid))) === 'yes';
  } catch {
    return false;
  }
}

async function saveConsent(uid: string): Promise<void> {
  try {
    await AsyncStorage.setItem(key(uid), 'yes');
  } catch {
    // Not fatal: the user is simply asked again next time.
  }
}

function openPrivacyPolicy() {
  const url = (Constants.expoConfig?.extra as { privacyPolicyUrl?: string } | undefined)?.privacyPolicyUrl;
  if (url) void Linking.openURL(url);
}

/** Resolves true once the user has agreed (now or earlier), false if they decline. */
export async function ensureAiPhotoConsent(uid: string): Promise<boolean> {
  if (await hasConsented(uid)) return true;

  const ask = () =>
    new Promise<boolean | 'policy'>((resolve) => {
      Alert.alert(
        'Identify with AI',
        'To recognise your watch and estimate its price, the photo you take is sent through our ' +
          'server to OpenAI, a third-party AI service that may process it outside your country ' +
          '(including in the United States). Only the photo is shared, not your name or email.',
        [
          { text: 'Not now', style: 'cancel', onPress: () => resolve(false) },
          { text: 'Privacy Policy', onPress: () => resolve('policy') },
          { text: 'Agree', style: 'default', onPress: () => resolve(true) },
        ],
        { cancelable: true, onDismiss: () => resolve(false) },
      );
    });

  let answer = await ask();
  while (answer === 'policy') {
    openPrivacyPolicy();
    answer = await ask();
  }
  if (answer) await saveConsent(uid);
  return answer;
}
