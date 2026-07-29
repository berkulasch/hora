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

/**
 * Everyone-visible approved photos, plus (when a viewer is signed in) that
 * viewer's own not-yet-approved submissions — so an uploader can immediately
 * see their own photo while it's pending, tagged with its real `status` so the
 * UI can badge it, without a separate query the gallery and public count could
 * ever disagree with. RLS already permits exactly this row set
 * (`status = 'approved' or user_id = auth.uid()`); this just avoids
 * hard-filtering it down to approved-only on the client.
 */
export async function fetchCommunityPhotosForWatch(
  watchId: string,
  viewerUid?: string,
): Promise<CommunityPhoto[]> {
  if (!isSupabaseConfigured) return [];
  let query = supabase.from(TABLE).select('*').eq('watch_id', watchId);
  query = viewerUid
    ? query.or(`status.eq.approved,user_id.eq.${viewerUid}`)
    : query.eq('status', 'approved');
  const { data, error } = await query.order('uploaded_at', { ascending: false });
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

// Submits a photo to a watch's public Community Photos. A DB trigger stamps
// the row 'approved' on insert (see supabase/community_photo_sharing.sql) —
// this is a deliberate, explicit user action ("Add to Catalog & Share"), not
// an open community-contribution queue, so there is no separate moderation step.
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
  if (error) {
    // 23505 = unique_violation — this exact photo was already submitted for
    // this watch. Treat as success instead of erroring (prevents duplicates
    // without punishing a duplicate "Share" tap).
    if (error.code === '23505') {
      const { data: existing } = await supabase
        .from(TABLE)
        .select('*')
        .eq('user_id', userId)
        .eq('watch_id', watchId)
        .eq('image_url', imageUrl)
        .maybeSingle();
      if (existing) return mapRow(existing as CommunityPhotoRow);
    }
    throw new Error(error.message);
  }
  return mapRow(data as CommunityPhotoRow);
}
