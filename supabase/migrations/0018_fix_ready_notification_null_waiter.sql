-- Bug: marking an order item READY always failed for any order with no assigned
-- waiter (waiter_id is null) -- which is every QR customer self-order, including
-- ones a staff member later added items to. update_order_item_status's READY
-- branch inserted a notification with recipient_id = v_order.waiter_id (null in
-- this case) and no recipient_role, violating notifications' own
-- check (recipient_id is not null or recipient_role is not null). Since the whole
-- RPC runs in one transaction, that violation rolled back the item's status
-- update too -- so from the chef's side, clicking "Mark ready" silently did
-- nothing. Confirmed live against a real stuck order (ORD-20261210-0007):
-- CHEF -> READY failed with "new row for relation "notifications" violates
-- check constraint "notifications_check"" until this fix.
--
-- Fix: when there's no specific waiter to notify, broadcast to the WAITER and
-- FRONTDESK roles instead (both already serve/clear tables -- see
-- 0011_frontdesk_role.sql and update_order_item_status's own SERVED-transition
-- rule), mirroring how add_order_batch already broadcasts NEW_ORDER to the CHEF
-- role when there's no single recipient. Body otherwise unchanged from
-- 0014_reconcile_frontdesk_rollout_and_qr_ordering.sql.

create or replace function public.update_order_item_status(
  p_order_item_id uuid,
  p_new_status public.order_item_status
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_item record;
  v_order record;
  v_role public.app_role;
  v_allowed boolean := false;
begin
  select * into v_item from public.order_items where id = p_order_item_id;
  if v_item.id is null then
    raise exception 'Order item not found';
  end if;
  select * into v_order from public.orders where id = v_item.order_id;

  v_role := public.current_role();
  if not public.is_active_staff(v_item.restaurant_id, array['CHEF', 'WAITER', 'FRONTDESK', 'OWNER', 'ADMIN']::public.app_role[]) then
    raise exception 'Not authorized';
  end if;
  if v_order.order_status in ('COMPLETED', 'CANCELLED', 'WRITTEN_OFF') then
    raise exception 'Cannot change items on a % order', v_order.order_status;
  end if;

  if v_role in ('OWNER', 'ADMIN') then
    v_allowed := true;
  elsif v_role = 'CHEF' then
    v_allowed := (v_item.status, p_new_status) in (
      ('NEW', 'ACCEPTED'), ('ACCEPTED', 'PREPARING'), ('PREPARING', 'READY'),
      ('NEW', 'CANCELLED'), ('ACCEPTED', 'CANCELLED'), ('PREPARING', 'CANCELLED')
    );
  elsif v_role in ('WAITER', 'FRONTDESK') then
    v_allowed := (v_item.status, p_new_status) = ('READY', 'SERVED');
  end if;

  if not v_allowed then
    raise exception 'Cannot transition item from % to % as %', v_item.status, p_new_status, v_role;
  end if;

  update public.order_items set status = p_new_status where id = p_order_item_id;
  perform public.recompute_order_status(v_item.order_id);

  if p_new_status = 'READY' then
    if v_order.waiter_id is not null then
      insert into public.notifications (restaurant_id, recipient_id, type, title, body, related_order_id, related_table_id)
      values (
        v_item.restaurant_id, v_order.waiter_id, 'ORDER_READY',
        v_item.item_name || ' is ready', 'Order ' || v_order.order_number, v_order.id, v_order.table_id
      );
    else
      -- No waiter assigned (e.g. a QR customer self-order) -- broadcast to
      -- whichever front-of-house role is on duty instead of notifying no one.
      insert into public.notifications (restaurant_id, recipient_role, type, title, body, related_order_id, related_table_id)
      values
        (v_item.restaurant_id, 'WAITER', 'ORDER_READY',
         v_item.item_name || ' is ready', 'Order ' || v_order.order_number, v_order.id, v_order.table_id),
        (v_item.restaurant_id, 'FRONTDESK', 'ORDER_READY',
         v_item.item_name || ' is ready', 'Order ' || v_order.order_number, v_order.id, v_order.table_id);
    end if;
  end if;
end;
$$;
