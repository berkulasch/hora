import { supabase, toMs } from '@/lib/supabase';
import { listenTable } from '@/lib/supabaseRealtime';
import { FollowingEntry, UserProfile } from '@/types';

const TABLE = 'follows';

type FollowRow = {
  followee_id: string;
  created_at: string;
  profiles: { username: string | null; display_name: string | null } | null;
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
}

export async function unfollowUser(uid: string, targetUid: string): Promise<void> {
  const { error } = await supabase
    .from(TABLE)
    .delete()
    .eq('follower_id', uid)
    .eq('followee_id', targetUid);
  if (error) throw new Error(error.message);
}

export async function fetchFollowing(uid: string): Promise<FollowingEntry[]> {
  const { data, error } = await supabase
    .from(TABLE)
    .select('followee_id, created_at, profiles!follows_followee_id_fkey(username, display_name)')
    .eq('follower_id', uid)
    .order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  return ((data ?? []) as unknown as FollowRow[]).map((row) => ({
    uid: row.followee_id,
    username: row.profiles?.username ?? '',
    displayName: row.profiles?.display_name ?? '',
    followedAt: toMs(row.created_at),
  }));
}

export function listenFollowing(
  uid: string,
  onData: (entries: FollowingEntry[]) => void,
): () => void {
  return listenTable({
    table: TABLE,
    filter: `follower_id=eq.${uid}`,
    fetch: () => fetchFollowing(uid),
    onData,
    fallback: [],
  });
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
