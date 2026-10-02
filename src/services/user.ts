import { isSupabaseConfigured, supabase, SUPABASE_SETUP_MESSAGE, toMs } from '@/lib/supabase';
import { UserProfile } from '@/types';

type ProfileRow = {
  id: string;
  username: string;
  display_name: string;
  photo_url: string | null;
  bio: string | null;
  location: string | null;
  followers_count: number;
  following_count: number;
  created_at: string;
};

function mapProfile(row: ProfileRow): UserProfile {
  return {
    uid: row.id,
    username: row.username ?? '',
    displayName: row.display_name ?? '',
    photoURL: row.photo_url ?? undefined,
    bio: row.bio ?? undefined,
    location: row.location ?? undefined,
    createdAt: toMs(row.created_at),
    followersCount: row.followers_count ?? 0,
    followingCount: row.following_count ?? 0,
  };
}

/** Postgres unique_violation — e.g. profiles_username_uidx. */
const UNIQUE_VIOLATION = '23505';

export async function ensureUserProfile(
  uid: string,
  defaults: { displayName?: string | null; email?: string | null },
): Promise<void> {
  if (!isSupabaseConfigured) throw new Error(SUPABASE_SETUP_MESSAGE);

  // A DB trigger creates the profile on signup; this is a safety net for
  // accounts created before the trigger existed.
  const { data } = await supabase.from('profiles').select('id').eq('id', uid).maybeSingle();
  if (data) return;

  const fallbackName =
    defaults.displayName?.trim() ||
    defaults.email?.split('@')[0] ||
    `collector_${uid.slice(0, 6)}`;

  const username = fallbackName.toLowerCase().replace(/[^a-z0-9_]/g, '_');
  const insert = (name: string) =>
    supabase.from('profiles').insert({ id: uid, username: name, display_name: fallbackName });
  const { error } = await insert(username);
  // Usernames are unique; on a clash fall back to a uid-suffixed one, the
  // same rule the signup trigger uses.
  if (error?.code === UNIQUE_VIOLATION) {
    await insert(`${username}_${uid.replace(/-/g, '').slice(0, 6)}`);
  }
}

export async function getUserProfile(uid: string): Promise<UserProfile | null> {
  if (!isSupabaseConfigured) return null;

  const { data, error } = await supabase.from('profiles').select('*').eq('id', uid).maybeSingle();
  if (error || !data) return null;
  return mapProfile(data as ProfileRow);
}

export async function updateUserProfile(
  uid: string,
  patch: Partial<Pick<UserProfile, 'displayName' | 'username' | 'photoURL' | 'bio' | 'location'>>,
): Promise<void> {
  if (!isSupabaseConfigured) throw new Error(SUPABASE_SETUP_MESSAGE);

  const row: Record<string, unknown> = {};
  if (patch.displayName !== undefined) row.display_name = patch.displayName;
  if (patch.username !== undefined) row.username = patch.username;
  if ('photoURL' in patch) row.photo_url = patch.photoURL ?? null;
  if (patch.bio !== undefined) row.bio = patch.bio;
  if (patch.location !== undefined) row.location = patch.location;

  const { error } = await supabase.from('profiles').update(row).eq('id', uid);
  if (error?.code === UNIQUE_VIOLATION) {
    throw new Error('That username is already taken. Please choose another one.');
  }
  if (error) throw new Error(error.message);
}
