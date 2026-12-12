import { supabase, toMs } from '@/lib/supabase';
import { listenTable } from '@/lib/supabaseRealtime';
import { FollowingEntry, UserProfile } from '@/types';

const TABLE = 'follows';

// In-app follow changes. Realtime is not guaranteed to deliver our own insert
// or delete promptly (and filtered DELETEs need the extra unfiltered channel),
// so every screen holding follow state also refetches when this fires.
const followChangeListeners = new Set<() => void>();

export function onFollowChange(cb: () => void): () => void {
  followChangeListeners.add(cb);
  return () => {
    followChangeListeners.delete(cb);
  };
}

function emitFollowChange() {
  for (const cb of followChangeListeners) cb();
}

type FollowRow = {
  followee_id: string;
  created_at: string;
  profiles: { username: string | null; display_name: string | null; photo_url?: string | null } | null;
};

export async function followUser(
  uid: string,
  target: Pick<UserProfile, 'uid' | 'username' | 'displayName'>,
): Promise<void> {
  if (uid === target.uid) return;
  const { error } = await supabase.from(TABLE).insert({
    follower_id: uid,
    followee_id: target.uid,
  });
  // Ignore duplicate follows (primary key conflict); counters update via trigger.
  if (error && !error.message.toLowerCase().includes('duplicate')) {
    throw new Error(error.message);
  }
  emitFollowChange();
}

export async function unfollowUser(uid: string, targetUid: string): Promise<void> {
  const { error } = await supabase
    .from(TABLE)
    .delete()
    .eq('follower_id', uid)
    .eq('followee_id', targetUid);
  if (error) throw new Error(error.message);
  emitFollowChange();
}

export async function fetchFollowing(uid: string): Promise<FollowingEntry[]> {
  const { data, error } = await supabase
    .from(TABLE)
    .select('followee_id, created_at, profiles!follows_followee_id_fkey(username, display_name, photo_url)')
    .eq('follower_id', uid)
    .order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  return ((data ?? []) as unknown as FollowRow[]).map((row) => ({
    uid: row.followee_id,
    username: row.profiles?.username ?? '',
    displayName: row.profiles?.display_name ?? '',
    photoURL: row.profiles?.photo_url ?? undefined,
    followedAt: toMs(row.created_at),
  }));
}

type FollowerRow = {
  follower_id: string;
  created_at: string;
  profiles: { username: string | null; display_name: string | null; photo_url?: string | null } | null;
};

export async function fetchFollowers(uid: string): Promise<FollowingEntry[]> {
  const { data, error } = await supabase
    .from(TABLE)
    .select('follower_id, created_at, profiles!follows_follower_id_fkey(username, display_name, photo_url)')
    .eq('followee_id', uid)
    .order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  return ((data ?? []) as unknown as FollowerRow[]).map((row) => ({
    uid: row.follower_id,
    username: row.profiles?.username ?? '',
    displayName: row.profiles?.display_name ?? '',
    photoURL: row.profiles?.photo_url ?? undefined,
    followedAt: toMs(row.created_at),
  }));
}

export function listenFollowing(
  uid: string,
  onData: (entries: FollowingEntry[]) => void,
): () => void {
  let cancelled = false;
  const stopRealtime = listenTable({
    table: TABLE,
    filter: `follower_id=eq.${uid}`,
    fetch: () => fetchFollowing(uid),
    onData,
    ownsDeleted: (old) => old.follower_id === uid,
    fallback: [],
  });
  const stopLocal = onFollowChange(() => {
    fetchFollowing(uid)
      .then((list) => {
        if (!cancelled) onData(list);
      })
      .catch(() => {});
  });
  return () => {
    cancelled = true;
    stopRealtime();
    stopLocal();
  };
}

export async function isFollowing(uid: string, targetUid: string): Promise<boolean> {
  const { data } = await supabase
    .from(TABLE)
    .select('followee_id')
    .eq('follower_id', uid)
    .eq('followee_id', targetUid)
    .maybeSingle();
  return data != null;
}

/** True when `uid` follows `targetUid` and `targetUid` follows `uid`. */
export async function isMutualFollow(uid: string, targetUid: string): Promise<boolean> {
  const { data, error } = await supabase
    .from(TABLE)
    .select('follower_id, followee_id')
    .in('follower_id', [uid, targetUid])
    .in('followee_id', [uid, targetUid]);
  if (error || !data) return false;
  const pairs = new Set(
    (data as { follower_id: string; followee_id: string }[]).map(
      (r) => `${r.follower_id}:${r.followee_id}`,
    ),
  );
  return pairs.has(`${uid}:${targetUid}`) && pairs.has(`${targetUid}:${uid}`);
}

export type PopularCollector = UserProfile & {
  score: number;
};

type ProfileListRow = {
  id: string;
  username: string | null;
  display_name: string | null;
  photo_url: string | null;
  bio: string | null;
  location: string | null;
  followers_count: number | null;
  following_count: number | null;
  created_at: string;
};

function computePopularityScore(row: ProfileListRow): number {
  const followers = row.followers_count ?? 0;
  const following = row.following_count ?? 0;
  const ageDays = Math.max(
    1,
    (Date.now() - toMs(row.created_at)) / (24 * 60 * 60 * 1000),
  );
  // Followers weigh most; a little credit for engagement (following) and
  // freshness so brand-new active accounts can surface too.
  return followers * 10 + Math.log1p(following) * 2 + 30 / Math.sqrt(ageDays);
}

export async function fetchPopularCollectors(
  limit = 20,
  excludeUid?: string,
): Promise<PopularCollector[]> {
  const { data, error } = await supabase
    .from('profiles')
    .select(
      'id, username, display_name, photo_url, bio, location, followers_count, following_count, created_at',
    )
    .order('followers_count', { ascending: false, nullsFirst: false })
    .order('created_at', { ascending: false })
    .limit(Math.max(limit * 2, 40));
  if (error) return [];

  return ((data ?? []) as ProfileListRow[])
    .filter((row) => row.id !== excludeUid)
    .map((row) => ({
      uid: row.id,
      username: row.username ?? '',
      displayName: row.display_name ?? '',
      photoURL: row.photo_url ?? undefined,
      bio: row.bio ?? undefined,
      location: row.location ?? undefined,
      createdAt: toMs(row.created_at),
      followersCount: row.followers_count ?? 0,
      followingCount: row.following_count ?? 0,
      score: computePopularityScore(row),
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

export async function searchUsers(
  term: string,
  excludeUid?: string,
): Promise<UserProfile[]> {
  const normalized = term.trim().toLowerCase();
  if (normalized.length < 2) return [];

  const { data, error } = await supabase
    .from('profiles')
    .select('id, username, display_name, photo_url, created_at')
    .ilike('username', `${normalized}%`)
    .limit(25);
  if (error) return [];

  return ((data ?? []) as {
    id: string;
    username: string | null;
    display_name: string | null;
    photo_url: string | null;
    created_at: string;
  }[])
    .map((row) => ({
      uid: row.id,
      username: row.username ?? '',
      displayName: row.display_name ?? '',
      photoURL: row.photo_url ?? undefined,
      createdAt: toMs(row.created_at),
    }))
    .filter((p) => p.uid !== excludeUid);
}
