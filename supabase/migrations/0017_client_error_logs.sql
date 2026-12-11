-- ---------------------------------------------------------------------------
-- In-house client error logging. No third-party error tracking service is
-- wired into this project, so unhandled render crashes (caught by the
-- ErrorBoundary) and failed billing/payment RPC calls currently vanish once
-- the toast disappears. This gives OWNER/ADMIN a durable, queryable record
-- without adding a new external account/secret.
-- ---------------------------------------------------------------------------

create table if not exists public.client_error_logs (
  id uuid primary key default gen_random_uuid(),
  occurred_at timestamptz not null default now(),
  context text not null,
  message text not null,
  stack text,
  user_id uuid,
  restaurant_id uuid,
  url text,
  user_agent text,
  extra jsonb
);

create index if not exists client_error_logs_occurred_at_idx on public.client_error_logs (occurred_at);
create index if not exists client_error_logs_restaurant_id_idx on public.client_error_logs (restaurant_id);

alter table public.client_error_logs enable row level security;

-- OWNER/ADMIN can review their own restaurant's errors directly with SQL.
-- Errors with no resolvable restaurant_id (e.g. an invalid/unknown QR token
-- on the anonymous order page) are only visible via direct DB access.
create policy client_error_logs_select on public.client_error_logs
  for select to authenticated
  using (restaurant_id is not null and public.is_active_staff(restaurant_id, array['OWNER', 'ADMIN']::public.app_role[]));

create or replace function public.log_client_error(
  p_context text,
  p_message text,
  p_stack text default null,
  p_url text default null,
  p_user_agent text default null,
  p_extra jsonb default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_restaurant_id uuid;
begin
  if auth.uid() is not null then
    select restaurant_id into v_restaurant_id from public.profiles where id = auth.uid();
  end if;

  insert into public.client_error_logs (
    context, message, stack, user_id, restaurant_id, url, user_agent, extra
  ) values (
    coalesce(p_context, 'unknown'),
    coalesce(p_message, 'Unknown error'),
    p_stack,
    auth.uid(),
    v_restaurant_id,
    p_url,
    p_user_agent,
    p_extra
  );

  delete from public.client_error_logs where occurred_at < now() - interval '30 days';
end;
$$;

grant execute on function public.log_client_error(text, text, text, text, text, jsonb) to anon, authenticated;
