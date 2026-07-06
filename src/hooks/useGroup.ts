import { useEffect, useState } from 'react';
import { listenGroup } from '@/services/groups';
import { Group } from '@/types';

export function useGroup(groupId: string | undefined) {
  const [group, setGroup] = useState<Group | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!groupId) {
      setGroup(null);
      setLoading(false);
      return;
    }
    return listenGroup(groupId, setGroup, setLoading);
  }, [groupId]);

  return { group, loading };
}
