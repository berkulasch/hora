import { useEffect, useState } from 'react';
import { fetchAllWatches } from '@/services/watches';
import { Watch } from '@/types';

export function useWatches() {
  const [watches, setWatches] = useState<Watch[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetchAllWatches()
      .then((data) => {
        if (active) setWatches(data);
      })
      .catch((err) => {
        if (active) setError(err.message ?? 'Failed to load catalog');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return { watches, loading, error };
}
