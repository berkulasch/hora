import { isSupabaseConfigured, supabase, SUPABASE_SETUP_MESSAGE } from '@/lib/supabase';

const TABLE = 'watch_ratings';

export type WatchRating = {
  userId: string;
  watchId: string;
  rating: number; // 0..10
  createdAt: number;
  updatedAt: number;
};

export async function rateWatch(
  userId: string,
  watchId: string,
  rating: number,
): Promise<void> {
  if (!isSupabaseConfigured) throw new Error(SUPABASE_SETUP_MESSAGE);
  if (!Number.isInteger(rating) || rating < 0 || rating > 10) {
    throw new Error('Rating must be an integer between 0 and 10.');
  }
  const { error } = await supabase
    .from(TABLE)
    .upsert(
      {
        user_id: userId,
        watch_id: watchId,
        rating,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id,watch_id' },
    );
  if (error) throw new Error(error.message);
}

export async function removeRating(userId: string, watchId: string): Promise<void> {
  if (!isSupabaseConfigured) throw new Error(SUPABASE_SETUP_MESSAGE);
  const { error } = await supabase
    .from(TABLE)
    .delete()
    .eq('user_id', userId)
    .eq('watch_id', watchId);
  if (error) throw new Error(error.message);
}

export async function fetchUserRating(
  userId: string,
  watchId: string,
): Promise<number | null> {
  if (!isSupabaseConfigured) return null;
  const { data, error } = await supabase
    .from(TABLE)
    .select('rating')
    .eq('user_id', userId)
    .eq('watch_id', watchId)
    .maybeSingle();
  if (error || !data) return null;
  return Number((data as { rating: number }).rating);
}
