import { isSupabaseConfigured, supabase, SUPABASE_SETUP_MESSAGE } from '@/lib/supabase';

/**
 * Deletes the signed-in user's account via the `delete-account` edge function
 * (supabase/functions/delete-account). Rows cascade from auth.users; the
 * function also clears the user's storage folder.
 */
export async function deleteAccount(): Promise<void> {
  if (!isSupabaseConfigured) throw new Error(SUPABASE_SETUP_MESSAGE);
  const { data, error } = await supabase.functions.invoke<{ ok?: boolean; error?: string }>(
    'delete-account',
    { body: {} },
  );
  if (error) throw new Error(error.message || 'Could not delete account.');
  if (data?.error) throw new Error(data.error);
}
