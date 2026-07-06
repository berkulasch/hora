import { useEffect, useState } from 'react';
import { listenGroups } from '@/services/groups';
import { Group } from '@/types';

export function useGroups() {
  const [groups, setGroups] = useState<Group[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => listenGroups(setGroups, setLoading), []);

  return { groups, loading };
}
