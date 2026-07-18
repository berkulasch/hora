import { useCallback, useEffect, useState } from 'react';
import {
  loadCollectionSettings,
  saveCollectionSettings,
} from '@/services/collectionSettings';
import { CollectionDisplaySettings } from '@/types';

const DEFAULTS: CollectionDisplaySettings = {
  showValue: true,
  showPrices: true,
  showGroups: true,
  compactHeader: false,
  defaultView: 'grid',
  minimalMode: false,
  preferStockPhotos: true,
};

export function useCollectionSettings() {
  const [settings, setSettings] = useState<CollectionDisplaySettings>(DEFAULTS);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    loadCollectionSettings().then((s) => {
      setSettings(s);
      setLoaded(true);
    });
  }, []);

  const updateSettings = useCallback(
    async (patch: Partial<CollectionDisplaySettings>) => {
      const next = { ...settings, ...patch };
      setSettings(next);
      await saveCollectionSettings(next);
    },
    [settings],
  );

  return { settings, updateSettings, loaded };
}
