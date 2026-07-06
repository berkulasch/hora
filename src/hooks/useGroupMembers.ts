import { useEffect, useState } from 'react';
import { listenGroupMembers } from '@/services/groups';
import { GroupMember } from '@/types';

export function useGroupMembers(groupId: string | undefined) {
  const [members, setMembers] = useState<GroupMember[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!groupId) {
      setMembers([]);
      setLoading(false);
      return;
    }
    return listenGroupMembers(groupId, setMembers, setLoading);
  }, [groupId]);

  return { members, loading };
}
