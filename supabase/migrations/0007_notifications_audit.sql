-- Realtime notifications (new order, ready, bill requested, low stock, ...) and the
-- append-only audit trail required by spec section 25 rule 1 ("who created / modified /
-- cancelled / changed status / generated invoice / recorded payment").

create type public.notification_type as enum (
  'NEW_ORDER', 'ORDER_READY', 'BILL_REQUESTED', 'LOW_STOCK', 'PAYMENT_RECORDED', 'GENERAL'
);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  recipient_id uuid references public.profiles (id) on delete cascade,
  recipient_role public.app_role,
  type public.notification_type not null,
  title text not null,
  body text,
  related_order_id uuid references public.orders (id) on delete set null,
  related_table_id uuid references public.restaurant_tables (id) on delete set null,
  is_read boolean not null default false,
  created_at timestamptz not null default now(),
  check (recipient_id is not null or recipient_role is not null)
);

create index notifications_restaurant_id_idx on public.notifications (restaurant_id);
create index notifications_recipient_id_idx on public.notifications (recipient_id);
create index notifications_recipient_role_idx on public.notifications (recipient_role);
create index notifications_is_read_idx on public.notifications (is_read);

create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid references public.restaurants (id) on delete cascade,
  actor_id uuid references public.profiles (id) on delete set null,
  action text not null check (char_length(trim(action)) > 0),
  entity_type text not null check (char_length(trim(entity_type)) > 0),
  entity_id uuid,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index audit_logs_restaurant_id_idx on public.audit_logs (restaurant_id);
create index audit_logs_entity_idx on public.audit_logs (entity_type, entity_id);
create index audit_logs_actor_id_idx on public.audit_logs (actor_id);

-- Convenience helper used by every RPC in 0009_rpc_functions.sql so audit entries are
-- never forgotten when adding a new write path.
create or replace function public.write_audit_log(
  p_restaurant_id uuid,
  p_actor_id uuid,
  p_action text,
  p_entity_type text,
  p_entity_id uuid,
  p_metadata jsonb default '{}'::jsonb
)
returns void
language sql
security invoker
as $$
  insert into public.audit_logs (restaurant_id, actor_id, action, entity_type, entity_id, metadata)
  values (p_restaurant_id, p_actor_id, p_action, p_entity_type, p_entity_id, p_metadata);
$$;
