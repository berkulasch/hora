import { supabase, toMs } from '@/lib/supabase';

/**
 * User blocking (App Store guideline 1.2). The database enforces it both
 * ways (see supabase/user_blocks.sql): once blocked, neither user sees the
 * other's posts, comments, Room posts, reviews, photos or notifications, and
 * any follow between them is removed.
 */

export type BlockedUser = {
  uid: string;
  username: string;
  displayName: string;
  blockedAt: number;
};

type BlockRow = {
  blocked_id: string;
  created_at: string;
  profiles: { username: string | null; display_name: string | null } | null;
};

export async function blockUser(targetUid: string): Promise<void> {
  const { error } = await supabase.rpc('block_user', { target: targetUid });
  if (error) throw new Error(error.message);
}

export async function unblockUser(uid: string, targetUid: string): Promise<void> {
  const { error } = await supabase
    .from('user_blocks')
    .delete()
    .eq('blocker_id', uid)
    .eq('blocked_id', targetUid);
  if (error) throw new Error(error.message);
}

export async function hasBlocked(uid: string, targetUid: string): Promise<boolean> {
  const { data, error } = await supabase
    .from('user_blocks')
    .select('blocked_id')
    .eq('blocker_id', uid)
    .eq('blocked_id', targetUid)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return !!data;
}

export async function fetchBlockedUsers(uid: string): Promise<BlockedUser[]> {
  const { data, error } = await supabase
    .from('user_blocks')
    .select('blocked_id, created_at, profiles!user_blocks_blocked_id_fkey(username, display_name)')
    .eq('blocker_id', uid)
    .order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  return ((data ?? []) as unknown as BlockRow[]).map((row) => ({
    uid: row.blocked_id,
    username: row.profiles?.username ?? '',
    displayName: row.profiles?.display_name ?? '',
    blockedAt: toMs(row.created_at),
  }));
}
