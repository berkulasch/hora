import { useCallback, useEffect, useState } from 'react';
import { getMembership } from '@/services/groups';
import { GroupMember } from '@/types';

export function useGroupMembership(groupId: string | undefined, uid: string | undefined) {
  const [membership, setMembership] = useState<GroupMember | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(() => {
    if (!groupId || !uid) {
      setMembership(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    getMembership(groupId, uid)
      .then(setMembership)
      .finally(() => setLoading(false));
  }, [groupId, uid]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  return { isMember: membership != null, role: membership?.role ?? null, loading, refresh };
}
