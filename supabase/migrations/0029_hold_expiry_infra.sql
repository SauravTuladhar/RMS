-- ---------------------------------------------------------------------------
-- Infrastructure for the held-order expiry notification (see 0030 for the
-- actual sweep/notify function and its pg_cron schedule).
--
-- The new enum value is added in its own statement and nothing below
-- references it: Postgres forbids using a newly-added enum value in the same
-- transaction that added it, and Supabase applies each migration file as a
-- single transaction, so 'HOLD_EXPIRED' can only be used starting in 0030.
-- ---------------------------------------------------------------------------

alter type public.notification_type add value if not exists 'HOLD_EXPIRED';

-- ---------------------------------------------------------------------------
-- Tracks whether a held order's expiry has already been notified on, so the
-- periodic sweep in 0030 can notify exactly once per expiry instead of
-- re-notifying every time it runs while the order stays held past held_until.
-- Reset to false whenever an order is (re-)held, including re-holding after a
-- resume, so a later expiry of the new hold is notified on too.
-- ---------------------------------------------------------------------------

alter table public.orders add column if not exists held_expiry_notified boolean not null default false;

-- ---------------------------------------------------------------------------
-- hold_order_and_release_table: verbatim copy of the current body from
-- 0027_fix_held_order_table_id_collision.sql, with one addition -- resetting
-- held_expiry_notified to false so re-holding an order (after it was resumed,
-- or held again) doesn't inherit a stale "already notified" flag from a
-- previous hold.
-- ---------------------------------------------------------------------------

create or replace function public.hold_order_and_release_table(
  p_order_id uuid,
  p_minutes integer default 60,
  p_note text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order record;
begin
  select * into v_order from public.orders where id = p_order_id for update;
  if v_order.id is null then
    raise exception 'Order not found';
  end if;
  if not public.is_active_staff(v_order.restaurant_id, array['SERVICE', 'RESTRODESK', 'OWNER', 'ADMIN']::public.app_role[]) then
    raise exception 'Not authorized';
  end if;
  if v_order.table_id is null then
    raise exception 'Only dine-in orders can be held';
  end if;
  if v_order.order_status not in ('SERVED', 'BILL_REQUESTED') then
    raise exception 'Order must be served or have a bill requested before it can be held (currently %)', v_order.order_status;
  end if;
  if p_minutes is null or p_minutes <= 0 then
    raise exception 'Hold duration must be a positive number of minutes';
  end if;

  update public.orders
  set held_until = now() + (p_minutes || ' minutes')::interval,
      held_note = p_note,
      held_at = now(),
      held_table_id = v_order.table_id,
      table_id = null,
      held_expiry_notified = false
  where id = p_order_id;

  update public.restaurant_tables
  set status = 'AVAILABLE', current_customer_count = null
  where id = v_order.table_id;

  perform public.write_audit_log(v_order.restaurant_id, auth.uid(), 'HOLD', 'order', p_order_id,
    jsonb_build_object('minutes', p_minutes, 'note', p_note));
end;
$$;
