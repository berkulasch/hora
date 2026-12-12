import { useCallback, useEffect, useState } from 'react';
import {
  loadCollectionSettings,
  saveCollectionSettings,
} from '@/services/collectionSettings';
import { CollectionDisplaySettings } from '@/types';

const DEFAULTS: CollectionDisplaySettings = {
  showGroups: true,
  defaultView: 'showcase',
  minimalMode: false,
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
