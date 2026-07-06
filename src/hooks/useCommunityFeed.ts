import { useEffect, useState } from 'react';
import { listenCommunityFeed } from '@/services/groups';
import { GroupPost } from '@/types';

export function useCommunityFeed() {
  const [posts, setPosts] = useState<GroupPost[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => listenCommunityFeed(setPosts, setLoading), []);

  return { posts, loading };
}
