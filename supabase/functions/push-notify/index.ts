// Supabase Edge Function: delivers Expo push notifications for new rows in
// `notifications`. Invoked by a Database Webhook (INSERT on public.notifications).
//
// Deploy:  supabase functions deploy push-notify --no-verify-jwt
// Secrets: supabase secrets set PUSH_WEBHOOK_SECRET=<random string>
// The webhook must send header  x-webhook-secret: <that string>.

import { createClient } from 'npm:@supabase/supabase-js@2';

type NotificationRow = {
  id: string;
  user_id: string;
  actor_id: string;
  type: 'follow' | 'like' | 'comment' | 'room_join' | 'room_like' | 'room_comment';
  post_id: string | null;
  group_id: string | null;
  group_post_id: string | null;
};

type WebhookPayload = {
  type: 'INSERT' | 'UPDATE' | 'DELETE';
  table: string;
  record: NotificationRow;
};

type ExpoTicket = { status: 'ok' | 'error'; details?: { error?: string } };

const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';

function bodyFor(type: NotificationRow['type'], actor: string, room: string | null): string {
  const where = room ? `"${room}"` : 'your room';
  switch (type) {
    case 'follow':
      return `${actor} started following you`;
    case 'like':
      return `${actor} liked your post`;
    case 'comment':
      return `${actor} commented on your post`;
    case 'room_join':
      return `${actor} joined ${where}`;
    case 'room_like':
      return `${actor} liked your post in ${where}`;
    case 'room_comment':
      return `${actor} commented on your post in ${where}`;
  }
}

Deno.serve(async (req) => {
  // Fail closed: deployed with --no-verify-jwt, so the secret is the only gate.
  const secret = Deno.env.get('PUSH_WEBHOOK_SECRET');
  if (!secret || req.headers.get('x-webhook-secret') !== secret) {
    return new Response('Unauthorized', { status: 401 });
  }

  const payload = (await req.json()) as WebhookPayload;
  if (payload.type !== 'INSERT' || payload.table !== 'notifications') {
    return Response.json({ skipped: true });
  }
  const n = payload.record;

  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  );

  const [{ data: actor }, { data: group }, { data: tokens }] = await Promise.all([
    supabase.from('profiles').select('username, display_name').eq('id', n.actor_id).maybeSingle(),
    n.group_id
      ? supabase.from('groups').select('name').eq('id', n.group_id).maybeSingle()
      : Promise.resolve({ data: null }),
    supabase.from('push_tokens').select('token').eq('user_id', n.user_id),
  ]);

  const targets = (tokens ?? []).map((t: { token: string }) => t.token);
  if (targets.length === 0) return Response.json({ sent: 0 });

  const actorName = actor?.display_name || actor?.username || 'Someone';
  const body = bodyFor(n.type, actorName, group?.name ?? null);
  const data = { type: n.type, actorId: n.actor_id, groupId: n.group_id ?? undefined };

  const stale: string[] = [];
  for (let i = 0; i < targets.length; i += 100) {
    const chunk = targets.slice(i, i + 100);
    const res = await fetch(EXPO_PUSH_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify(
        chunk.map((to) => ({ to, title: 'WristShelf', body, sound: 'default', data })),
      ),
    });
    if (!res.ok) {
      console.error('Expo push failed', res.status, await res.text());
      continue;
    }
    const { data: tickets } = (await res.json()) as { data: ExpoTicket[] };
    tickets.forEach((ticket, idx) => {
      if (ticket.status === 'error' && ticket.details?.error === 'DeviceNotRegistered') {
        stale.push(chunk[idx]);
      }
    });
  }

  if (stale.length > 0) {
    await supabase.from('push_tokens').delete().in('token', stale);
  }

  return Response.json({ sent: targets.length - stale.length, pruned: stale.length });
});
