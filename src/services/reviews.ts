import { isSupabaseConfigured, supabase, SUPABASE_SETUP_MESSAGE, toMs } from '@/lib/supabase';
import { Review } from '@/types';

const TABLE = 'reviews';

type ReviewRow = {
  id: string;
  user_id: string;
  watch_id: string;
  rating: number;
  title: string;
  review: string;
  photos: string[] | null;
  status: string;
  created_at: string;
  updated_at: string;
  author?: { username: string | null; display_name: string | null; photo_url: string | null } | null;
};

const AUTHOR_SELECT = '*, author:profiles!reviews_user_id_fkey(username, display_name, photo_url)';

function mapReview(row: ReviewRow): Review {
  return {
    id: row.id,
    userId: row.user_id,
    watchId: row.watch_id,
    rating: row.rating ?? 0,
    title: row.title ?? '',
    review: row.review ?? '',
    photos: Array.isArray(row.photos) ? row.photos : [],
    status: (row.status as Review['status']) ?? 'published',
    createdAt: toMs(row.created_at),
    updatedAt: toMs(row.updated_at),
    authorUsername: row.author?.username ?? undefined,
    authorDisplayName: row.author?.display_name ?? undefined,
    authorPhotoURL: row.author?.photo_url ?? undefined,
  };
}

export async function fetchReviewsForWatch(watchId: string): Promise<Review[]> {
  if (!isSupabaseConfigured) return [];
  const { data, error } = await supabase
    .from(TABLE)
    .select(AUTHOR_SELECT)
    .eq('watch_id', watchId)
    .eq('status', 'published')
    .order('created_at', { ascending: false });
  if (error) return [];
  return ((data ?? []) as unknown as ReviewRow[]).map(mapReview);
}


export async function fetchUserReviews(userId: string): Promise<Review[]> {
  if (!isSupabaseConfigured) return [];
  const { data, error } = await supabase
    .from(TABLE)
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });
  if (error) return [];
  return ((data ?? []) as ReviewRow[]).map(mapReview);
}

export async function addReview(
  userId: string,
  watchId: string,
  data: { rating: number; title: string; review: string; photos?: string[] },
): Promise<Review> {
  if (!isSupabaseConfigured) throw new Error(SUPABASE_SETUP_MESSAGE);
  const { data: row, error } = await supabase
    .from(TABLE)
    .insert({
      user_id: userId,
      watch_id: watchId,
      rating: data.rating,
      title: data.title,
      review: data.review,
      photos: data.photos ?? [],
      status: 'published',
    })
    .select('*')
    .single();
  if (error) {
    throw new Error(
      error.message.toLowerCase().includes('duplicate')
        ? 'You already reviewed this watch. Edit your review instead.'
        : error.message,
    );
  }
  return mapReview(row as ReviewRow);
}

export async function updateReview(
  reviewId: string,
  data: Partial<Pick<Review, 'rating' | 'title' | 'review' | 'photos'>>,
): Promise<void> {
  if (!isSupabaseConfigured) throw new Error(SUPABASE_SETUP_MESSAGE);
  const { error } = await supabase
    .from(TABLE)
    .update({ ...data, updated_at: new Date().toISOString() })
    .eq('id', reviewId);
  if (error) throw new Error(error.message);
}

export async function deleteReview(reviewId: string): Promise<void> {
  if (!isSupabaseConfigured) throw new Error(SUPABASE_SETUP_MESSAGE);
  const { error } = await supabase.from(TABLE).delete().eq('id', reviewId);
  if (error) throw new Error(error.message);
}
