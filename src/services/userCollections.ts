import { DEFAULT_COLLECTION_COLOR } from '@/theme';
import { supabase, toMs } from '@/lib/supabase';
import { listenTable } from '@/lib/supabaseRealtime';
import { stripUndefined } from '@/lib/sanitize';
import { UserCollection } from '@/types';

const TABLE = 'user_collections';

type UserCollectionRow = {
  id: string;
  user_id: string;
  name: string;
  description: string | null;
  icon: string | null;
  color: string | null;
  cover_photo_uri: string | null;
  pinned: boolean | null;
  is_public: boolean | null;
  followers_count: number | null;
  likes_count: number | null;
  created_at: string;
};

function mapRow(row: UserCollectionRow): UserCollection {
  return {
    id: row.id,
    name: row.name,
    description: row.description ?? undefined,
    icon: row.icon ?? 'watch',
    color: row.color ?? DEFAULT_COLLECTION_COLOR,
    coverPhotoUri: row.cover_photo_uri ?? undefined,
    createdAt: toMs(row.created_at),
    pinned: row.pinned ?? undefined,
    isPublic: row.is_public ?? undefined,
    followersCount: row.followers_count ?? undefined,
    likesCount: row.likes_count ?? undefined,
  };
}

export type UserCollectionInput = {
  name: string;
  description?: string;
  icon: string;
  color: string;
  coverPhotoUri?: string;
};

export async function createUserCollection(
  uid: string,
  input: UserCollectionInput,
): Promise<string> {
  const { data, error } = await supabase
    .from(TABLE)
    .insert({
      user_id: uid,
      name: input.name,
      description: input.description ?? '',
      icon: input.icon || 'watch',
      color: input.color || DEFAULT_COLLECTION_COLOR,
      cover_photo_uri: input.coverPhotoUri ?? null,
      is_public: false,
    })
    .select('id')
    .single();
  if (error) throw new Error(error.message);
  return (data as { id: string }).id;
}

export async function updateUserCollection(
  uid: string,
  id: string,
  input: Partial<UserCollectionInput>,
): Promise<void> {
  const payload = stripUndefined({
    name: input.name,
    description: input.description,
    icon: input.icon,
    color: input.color,
    cover_photo_uri: input.coverPhotoUri,
  });
  const { error } = await supabase.from(TABLE).update(payload).eq('user_id', uid).eq('id', id);
  if (error) throw new Error(error.message);
}

export async function deleteUserCollection(uid: string, id: string): Promise<void> {
  const { error } = await supabase.from(TABLE).delete().eq('user_id', uid).eq('id', id);
  if (error) throw new Error(error.message);
}

export async function setCollectionVisibility(
  uid: string,
  id: string,
  isPublic: boolean,
): Promise<void> {
  const { error } = await supabase
    .from(TABLE)
    .update({ is_public: isPublic })
    .eq('user_id', uid)
    .eq('id', id);
  if (error) throw new Error(error.message);
}

export async function fetchUserCollections(uid: string): Promise<UserCollection[]> {
  const { data, error } = await supabase
    .from(TABLE)
    .select('*')
    .eq('user_id', uid)
    .order('created_at', { ascending: true });
  if (error) throw new Error(error.message);
  return ((data ?? []) as UserCollectionRow[]).map(mapRow);
}

export async function fetchPublicUserCollections(uid: string): Promise<UserCollection[]> {
  const { data, error } = await supabase
    .from(TABLE)
    .select('*')
    .eq('user_id', uid)
    .eq('is_public', true);
  if (error) return [];
  return ((data ?? []) as UserCollectionRow[]).map(mapRow);
}

export function listenUserCollections(
  uid: string,
  onData: (items: UserCollection[]) => void,
  onLoading: (loading: boolean) => void,
): () => void {
  return listenTable({
    table: TABLE,
    filter: `user_id=eq.${uid}`,
    fetch: () => fetchUserCollections(uid),
    onData,
    onLoading,
    ownsDeleted: (old, items) => items.some((c) => c.id === old.id),
    fallback: [],
  });
}
