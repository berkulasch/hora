import { isSupabaseConfigured, supabase, SUPABASE_SETUP_MESSAGE, toMs } from '@/lib/supabase';
import { CommunityPhoto } from '@/types';

const TABLE = 'community_photos';

type CommunityPhotoRow = {
  id: string;
  user_id: string;
  watch_id: string;
  image_url: string;
  status: string;
  uploaded_at: string;
};

function mapRow(row: CommunityPhotoRow): CommunityPhoto {
  return {
    id: row.id,
    userId: row.user_id,
    watchId: row.watch_id,
    imageUrl: row.image_url ?? '',
    status: (row.status as CommunityPhoto['status']) ?? 'pending',
    uploadedAt: toMs(row.uploaded_at),
  };
}

// Only returns approved photos — pending/rejected are not surfaced to the app.
export async function fetchApprovedPhotosForWatch(watchId: string): Promise<CommunityPhoto[]> {
  if (!isSupabaseConfigured) return [];
  const { data, error } = await supabase
    .from(TABLE)
    .select('*')
    .eq('watch_id', watchId)
    .eq('status', 'approved')
    .order('uploaded_at', { ascending: false });
  if (error) return [];
  return ((data ?? []) as CommunityPhotoRow[]).map(mapRow);
}

export async function fetchUserSubmissions(userId: string): Promise<CommunityPhoto[]> {
  if (!isSupabaseConfigured) return [];
  const { data, error } = await supabase
    .from(TABLE)
    .select('*')
    .eq('user_id', userId)
    .order('uploaded_at', { ascending: false });
  if (error) return [];
  return ((data ?? []) as CommunityPhotoRow[]).map(mapRow);
}

// Submits a photo for review. Status starts as 'pending'; an admin flips it
// to 'approved'/'rejected' in the Supabase dashboard (or a future admin tool).
export async function submitCommunityPhoto(
  userId: string,
  watchId: string,
  imageUrl: string,
): Promise<CommunityPhoto> {
  if (!isSupabaseConfigured) throw new Error(SUPABASE_SETUP_MESSAGE);
  const { data, error } = await supabase
    .from(TABLE)
    .insert({ user_id: userId, watch_id: watchId, image_url: imageUrl, status: 'pending' })
    .select('*')
    .single();
  if (error) throw new Error(error.message);
  return mapRow(data as CommunityPhotoRow);
}
