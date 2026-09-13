import { supabase, toMs } from '@/lib/supabase';
import { listenTable } from '@/lib/supabaseRealtime';
import { AppNotification, NotificationType } from '@/types';

const TABLE = 'notifications';

type NotificationRow = {
  id: string;
  user_id: string;
  actor_id: string;
  type: NotificationType;
  post_id: string | null;
  group_id: string | null;
  read_at: string | null;
  created_at: string;
  actor: { username: string | null; display_name: string | null; photo_url: string | null } | null;
  group: { name: string | null } | null;
};

function mapRow(row: NotificationRow): AppNotification {
  return {
    id: row.id,
    userId: row.user_id,
    actorId: row.actor_id,
    actorUsername: row.actor?.username ?? '',
    actorDisplayName: row.actor?.display_name ?? '',
    actorPhotoURL: row.actor?.photo_url ?? undefined,
    type: row.type,
    postId: row.post_id ?? undefined,
    groupId: row.group_id ?? undefined,
    groupName: row.group?.name ?? undefined,
    readAt: row.read_at ? toMs(row.read_at) : undefined,
    createdAt: toMs(row.created_at),
  };
}

const SELECT =
  'id, user_id, actor_id, type, post_id, group_id, read_at, created_at, ' +
  'actor:profiles!notifications_actor_id_fkey(username, display_name, photo_url), ' +
  'group:groups!notifications_group_id_fkey(name)';

export async function fetchNotifications(uid: string): Promise<AppNotification[]> {
  const { data, error } = await supabase
    .from(TABLE)
    .select(SELECT)
    .eq('user_id', uid)
    .order('created_at', { ascending: false })
    .limit(100);
  if (error) throw new Error(error.message);
  return ((data ?? []) as unknown as NotificationRow[]).map(mapRow);
}

export function listenNotifications(
  uid: string,
  onData: (items: AppNotification[]) => void,
): () => void {
  return listenTable({
    table: TABLE,
    filter: `user_id=eq.${uid}`,
    fetch: () => fetchNotifications(uid),
    onData,
    fallback: [],
  });
}

export async function fetchUnreadCount(uid: string): Promise<number> {
  const { count, error } = await supabase
    .from(TABLE)
    .select('id', { count: 'exact', head: true })
    .eq('user_id', uid)
    .is('read_at', null);
  if (error) return 0;
  return count ?? 0;
}

export function listenUnreadCount(
  uid: string,
  onData: (count: number) => void,
): () => void {
  return listenTable({
    table: TABLE,
    filter: `user_id=eq.${uid}`,
    fetch: () => fetchUnreadCount(uid),
    onData,
    fallback: 0,
  });
}

export async function markAllRead(uid: string): Promise<void> {
  const { error } = await supabase
    .from(TABLE)
    .update({ read_at: new Date().toISOString() })
    .eq('user_id', uid)
    .is('read_at', null);
  if (error) throw new Error(error.message);
}
