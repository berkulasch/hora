import AsyncStorage from '@react-native-async-storage/async-storage';
import { CollectionDisplaySettings } from '@/types';

const KEY = '@wristshelf/collectionDisplaySettings';

const DEFAULTS: CollectionDisplaySettings = {
  showValue: true,
  showPrices: true,
  showGroups: true,
  compactHeader: false,
  defaultView: 'grid',
  minimalMode: false,
  preferStockPhotos: true,
};

export async function loadCollectionSettings(): Promise<CollectionDisplaySettings> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (!raw) return DEFAULTS;
    return { ...DEFAULTS, ...(JSON.parse(raw) as Partial<CollectionDisplaySettings>) };
  } catch {
    return DEFAULTS;
  }
}

export async function saveCollectionSettings(
  settings: CollectionDisplaySettings,
): Promise<void> {
  await AsyncStorage.setItem(KEY, JSON.stringify(settings));
}
