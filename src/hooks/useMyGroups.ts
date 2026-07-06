import { useEffect, useMemo, useState } from 'react';
import { fetchGroupsByIds, listenMyGroupIds } from '@/services/groups';
import { Group } from '@/types';

export function useMyGroups(uid: string | undefined) {
  const [groupIds, setGroupIds] = useState<string[]>([]);
  const [groupsById, setGroupsById] = useState<Record<string, Group>>({});
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!uid) {
      setGroupIds([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    return listenMyGroupIds(uid, (ids) => {
      setGroupIds(ids);
      setLoading(false);
    });
  }, [uid]);

  useEffect(() => {
    const missing = groupIds.filter((id) => !groupsById[id]);
    if (missing.length === 0) return;
    let cancelled = false;
    fetchGroupsByIds(missing).then((list) => {
      if (cancelled) return;
      setGroupsById((prev) => {
        const next = { ...prev };
        for (const g of list) next[g.id] = g;
        return next;
      });
    });
    return () => {
      cancelled = true;
    };
  }, [groupIds, groupsById]);

  const groups = useMemo(
    () => groupIds.map((id) => groupsById[id]).filter((g): g is Group => g != null),
    [groupIds, groupsById],
  );

  return { groups, loading };
}
