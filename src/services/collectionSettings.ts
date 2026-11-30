import AsyncStorage from '@react-native-async-storage/async-storage';
import { CollectionDisplaySettings } from '@/types';

const KEY = '@wristshelf/collectionDisplaySettings';

const DEFAULTS: CollectionDisplaySettings = {
  showGroups: true,
  defaultView: 'grid',
  minimalMode: false,
};

export async function loadCollectionSettings(): Promise<CollectionDisplaySettings> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (!raw) return DEFAULTS;
    const stored = JSON.parse(raw) as Partial<CollectionDisplaySettings> & { defaultView?: string };
    // The list view was retired; anyone who had it falls back to the grid.
    const defaultView = stored.defaultView === 'orbital' ? 'orbital' : 'grid';
    return { ...DEFAULTS, ...stored, defaultView };
  } catch {
    return DEFAULTS;
  }
}

export async function saveCollectionSettings(
  settings: CollectionDisplaySettings,
): Promise<void> {
  await AsyncStorage.setItem(KEY, JSON.stringify(settings));
}
