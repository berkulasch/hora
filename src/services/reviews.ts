import { isSupabaseConfigured, supabase, SUPABASE_SETUP_MESSAGE, toMs } from '@/lib/supabase';
import { Review } from '@/types';

const TABLE = 'reviews';

type ReviewProfileRow = {
  username: string | null;
  display_name: string | null;
  photo_url: string | null;
} | null;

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
  profiles?: ReviewProfileRow;
};

function mapReview(row: ReviewRow): Review {
  return {
    id: row.id,
    userId: row.user_id,
    watchId: row.watch_id,
    rating: Number(row.rating ?? 0),
    title: row.title ?? '',
    review: row.review ?? '',
    photos: Array.isArray(row.photos) ? row.photos : [],
    status: (row.status as Review['status']) ?? 'published',
    createdAt: toMs(row.created_at),
    updatedAt: toMs(row.updated_at),
    author: row.profiles
      ? {
          uid: row.user_id,
          username: row.profiles.username ?? '',
          displayName: row.profiles.display_name ?? '',
          photoURL: row.profiles.photo_url ?? undefined,
        }
      : undefined,
  };
}

const REVIEW_WITH_AUTHOR_SELECT = '*, profiles!reviews_user_id_fkey(username, display_name, photo_url)';

/** Reviews for a watch, each with the reviewer's profile joined in a single query. */
export async function fetchReviewsForWatch(watchId: string): Promise<Review[]> {
  if (!isSupabaseConfigured) return [];
  const { data, error } = await supabase
    .from(TABLE)
    .select(REVIEW_WITH_AUTHOR_SELECT)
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
    .eq('status', 'published')
    .order('updated_at', { ascending: false });
  if (error) return [];
  return ((data ?? []) as ReviewRow[]).map(mapReview);
}

/** The signed-in user's own rating/review row for a watch, if they have one. */
export async function fetchMyReview(userId: string, watchId: string): Promise<Review | null> {
  if (!isSupabaseConfigured) return null;
  const { data, error } = await supabase
    .from(TABLE)
    .select('*')
    .eq('user_id', userId)
    .eq('watch_id', watchId)
    .eq('status', 'published')
    .maybeSingle();
  if (error || !data) return null;
  return mapReview(data as ReviewRow);
}

/**
 * Sets the user's star rating for a watch. Upserts on (user_id, watch_id) so
 * a rating and a written review share one row — rating alone never touches
 * title/review, so any existing written review text is preserved.
 */
export async function rateWatch(userId: string, watchId: string, rating: number): Promise<Review> {
  if (!isSupabaseConfigured) throw new Error(SUPABASE_SETUP_MESSAGE);
  const { data: row, error } = await supabase
    .from(TABLE)
    .upsert(
      { user_id: userId, watch_id: watchId, rating, status: 'published', updated_at: new Date().toISOString() },
      { onConflict: 'user_id,watch_id' },
    )
    .select('*')
    .single();
  if (error) throw new Error(error.message);
  return mapReview(row as ReviewRow);
}

/** Publishes (or updates) the user's written review + rating for a watch. */
export async function submitReview(
  userId: string,
  watchId: string,
  data: { rating: number; review: string },
): Promise<Review> {
  if (!isSupabaseConfigured) throw new Error(SUPABASE_SETUP_MESSAGE);
  const { data: row, error } = await supabase
    .from(TABLE)
    .upsert(
      {
        user_id: userId,
        watch_id: watchId,
        rating: data.rating,
        review: data.review,
        status: 'published',
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id,watch_id' },
    )
    .select('*')
    .single();
  if (error) throw new Error(error.message);
  return mapReview(row as ReviewRow);
}

export async function deleteReview(reviewId: string): Promise<void> {
  if (!isSupabaseConfigured) throw new Error(SUPABASE_SETUP_MESSAGE);
  const { error } = await supabase.from(TABLE).delete().eq('id', reviewId);
  if (error) throw new Error(error.message);
}
