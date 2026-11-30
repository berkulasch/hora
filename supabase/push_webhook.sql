-- Push notifications: call the push-notify edge function on every new
-- notifications row (same payload shape as a Dashboard "Database Webhook").
-- Run once after deploying push-notify. Safe to re-run.
--
-- Before running, store the webhook secret in Vault (same value as the
-- PUSH_WEBHOOK_SECRET edge-function secret):
--   select vault.create_secret('<secret>', 'push_webhook_secret');

create extension if not exists pg_net with schema extensions;

create or replace function public.notify_push()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  secret text;
begin
  select decrypted_secret into secret
  from vault.decrypted_secrets where name = 'push_webhook_secret' limit 1;

  perform net.http_post(
    url := 'https://rtkowhparbnzjnrmbzdx.supabase.co/functions/v1/push-notify',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-webhook-secret', coalesce(secret, '')
    ),
    body := jsonb_build_object(
      'type', 'INSERT',
      'table', 'notifications',
      'schema', 'public',
      'record', to_jsonb(new),
      'old_record', null
    ),
    timeout_milliseconds := 5000
  );
  return new;
end;
$$;

revoke all on function public.notify_push() from public, anon, authenticated;

drop trigger if exists notifications_push on notifications;
create trigger notifications_push after insert on notifications
  for each row execute function public.notify_push();
