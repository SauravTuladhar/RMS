-- ---------------------------------------------------------------------------
-- Rate limit the three RPCs granted to the anon role for QR self-ordering.
-- PostgREST does not give these functions a reliable client IP, so limits are
-- keyed by a value already available in each call's own arguments (the table
-- being targeted, or the specific order request being polled) rather than by
-- IP. This still caps QR/table-id guessing and request flooding without
-- breaking legitimate use -- CustomerOrderPage.tsx polls
-- get_customer_order_request_status every 4s, so that bucket is sized well
-- above that cadence.
-- ---------------------------------------------------------------------------

create table if not exists public.rpc_rate_limits (
  bucket text not null,
  rate_key text not null,
  window_start timestamptz not null,
  call_count integer not null default 1,
  primary key (bucket, rate_key, window_start)
);

create index if not exists rpc_rate_limits_window_start_idx on public.rpc_rate_limits (window_start);

-- No policies are defined, so with RLS enabled this table is inaccessible to
-- anon/authenticated directly. It is only ever written through the
-- SECURITY DEFINER helper below, which runs as the table owner.
alter table public.rpc_rate_limits enable row level security;

create or replace function public.enforce_rate_limit(
  p_bucket text,
  p_key text,
  p_max_calls integer,
  p_window_seconds integer
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_window_start timestamptz;
  v_count integer;
begin
  v_window_start := to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds);

  insert into public.rpc_rate_limits (bucket, rate_key, window_start, call_count)
  values (p_bucket, p_key, v_window_start, 1)
  on conflict (bucket, rate_key, window_start)
  do update set call_count = public.rpc_rate_limits.call_count + 1
  returning call_count into v_count;

  if v_count > p_max_calls then
    raise exception 'Too many requests, please try again shortly';
  end if;

  delete from public.rpc_rate_limits where window_start < now() - interval '1 hour';
end;
$$;

create or replace function public.resolve_table_by_qr(p_table_id uuid, p_qr_token text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_table record;
  v_restaurant record;
begin
  perform public.enforce_rate_limit('resolve_table_by_qr', p_table_id::text, 30, 60);

  select * into v_table from public.restaurant_tables where id = p_table_id;
  if v_table.id is null or v_table.is_archived or v_table.qr_token is distinct from p_qr_token then
    raise exception 'Invalid table or QR code';
  end if;

  select * into v_restaurant from public.restaurants where id = v_table.restaurant_id;
  if v_restaurant.id is null or not v_restaurant.is_active then
    raise exception 'This restaurant is not currently accepting orders';
  end if;

  return jsonb_build_object(
    'restaurant_id', v_restaurant.id,
    'restaurant_name', v_restaurant.name,
    'table_id', v_table.id,
    'table_number', v_table.table_number,
    'capacity', v_table.capacity,
    'status', v_table.status
  );
end;
$$;

grant execute on function public.resolve_table_by_qr(uuid, text) to anon;

create or replace function public.submit_customer_order_request(
  p_table_id uuid,
  p_qr_token text,
  p_customer_name text,
  p_customer_count integer,
  p_items jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_table record;
  v_request_id uuid;
  v_request_token text;
begin
  perform public.enforce_rate_limit('submit_customer_order_request', p_table_id::text, 10, 300);

  select * into v_table from public.restaurant_tables where id = p_table_id;
  if v_table.id is null or v_table.is_archived or v_table.qr_token is distinct from p_qr_token then
    raise exception 'Invalid table or QR code';
  end if;
  if p_items is null or jsonb_array_length(p_items) = 0 then
    raise exception 'An order must contain at least one item';
  end if;

  insert into public.customer_order_requests (
    restaurant_id, table_id, customer_name, customer_count, items
  ) values (
    v_table.restaurant_id, p_table_id, p_customer_name, p_customer_count, p_items
  )
  returning id, request_token into v_request_id, v_request_token;

  insert into public.notifications (restaurant_id, recipient_role, type, title, body, related_table_id)
  select v_table.restaurant_id, r, 'CUSTOMER_ORDER_REQUEST', 'New self-order request',
         'Table ' || v_table.table_number || ' wants to order', p_table_id
  from unnest(array['WAITER', 'FRONTDESK', 'OWNER', 'ADMIN']::public.app_role[]) r;

  return jsonb_build_object('request_id', v_request_id, 'request_token', v_request_token);
end;
$$;

grant execute on function public.submit_customer_order_request(uuid, text, text, integer, jsonb) to anon;

create or replace function public.get_customer_order_request_status(p_request_id uuid, p_request_token text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_request record;
  v_order_status public.order_status;
begin
  perform public.enforce_rate_limit('get_customer_order_request_status', p_request_id::text, 60, 60);

  select * into v_request from public.customer_order_requests
  where id = p_request_id and request_token = p_request_token;
  if v_request.id is null then
    raise exception 'Request not found';
  end if;

  if v_request.order_id is not null then
    select order_status into v_order_status from public.orders where id = v_request.order_id;
  end if;

  return jsonb_build_object(
    'status', v_request.status,
    'rejection_reason', v_request.rejection_reason,
    'order_id', v_request.order_id,
    'order_status', v_order_status
  );
end;
$$;

grant execute on function public.get_customer_order_request_status(uuid, text) to anon;
