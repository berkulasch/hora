import { isSupabaseConfigured, supabase, SUPABASE_SETUP_MESSAGE, toMs } from '@/lib/supabase';
import { ProfilePrivacy, ShelfViewMode, UserProfile } from '@/types';

type ProfileRow = {
  id: string;
  username: string;
  username_locked?: boolean | null;
  display_name: string;
  photo_url: string | null;
  bio: string | null;
  location: string | null;
  followers_count: number;
  following_count: number;
  created_at: string;
  shelf_view?: string | null;
  is_private?: boolean | null;
  show_shelf_value?: boolean | null;
  show_wishlist?: boolean | null;
};

function toShelfView(v: string | null | undefined): ShelfViewMode {
  return v === 'grid' || v === 'orbital' ? v : 'showcase';
}

function mapProfile(row: ProfileRow): UserProfile {
  return {
    uid: row.id,
    username: row.username ?? '',
    // Missing column = migration not applied yet; treat as unlocked.
    usernameLocked: row.username_locked ?? false,
    displayName: row.display_name ?? '',
    photoURL: row.photo_url ?? undefined,
    bio: row.bio ?? undefined,
    location: row.location ?? undefined,
    createdAt: toMs(row.created_at),
    followersCount: row.followers_count ?? 0,
    followingCount: row.following_count ?? 0,
    shelfView: toShelfView(row.shelf_view),
    privacy: {
      isPrivate: row.is_private ?? true,
      showShelfValue: row.show_shelf_value ?? true,
      showWishlist: row.show_wishlist ?? false,
    },
  };
}

/** Saves one or more privacy settings for the signed-in user. */
export async function updatePrivacy(uid: string, patch: Partial<ProfilePrivacy>): Promise<void> {
  if (!isSupabaseConfigured) throw new Error(SUPABASE_SETUP_MESSAGE);
  const row: { is_private?: boolean; show_shelf_value?: boolean; show_wishlist?: boolean } = {};
  if (patch.isPrivate !== undefined) row.is_private = patch.isPrivate;
  if (patch.showShelfValue !== undefined) row.show_shelf_value = patch.showShelfValue;
  if (patch.showWishlist !== undefined) row.show_wishlist = patch.showWishlist;
  const { error } = await supabase.from('profiles').update(row).eq('id', uid);
  if (error) throw new Error(error.message);
}

/** Saves how the owner presents their shelf — what every visitor sees. */
export async function updateShelfView(uid: string, view: ShelfViewMode): Promise<void> {
  if (!isSupabaseConfigured) throw new Error(SUPABASE_SETUP_MESSAGE);
  const { error } = await supabase.from('profiles').update({ shelf_view: view }).eq('id', uid);
  if (error) throw new Error(error.message);
}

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

  await supabase.from('profiles').insert({
    id: uid,
    username: fallbackName.toLowerCase().replace(/[^a-z0-9_]/g, '_'),
    display_name: fallbackName,
  });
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
  if (error) {
    // 23505 = unique violation; the only unique column we write is the
    // username (profiles_username_uidx, case-insensitive).
    if (error.code === '23505' && patch.username !== undefined) {
      throw new Error(`The username "${patch.username}" is already taken. Try another one.`);
    }
    throw new Error(error.message);
  }
}
