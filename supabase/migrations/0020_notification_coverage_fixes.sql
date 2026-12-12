-- Three notification gaps reported live:
--  1. FrontDesk never learns an order is READY in the normal dine-in case
--     (a waiter is assigned) -- update_order_item_status only broadcast to
--     FRONTDESK when waiter_id was null (the 0018 QR-order fix), not on the
--     common path.
--  2. Nothing notifies FrontDesk when an order is fully SERVED or when a
--     waiter requests the bill -- request_bill only ever notified OWNER/ADMIN.
--  3. Owner-on-paid already works server-side (record_payment, 0015) -- not
--     touched here.
--
-- Fix: always also broadcast ORDER_READY to FRONTDESK, insert a new
-- ORDER_SERVED broadcast to FRONTDESK when recompute_order_status flips an
-- order to SERVED, and add FRONTDESK to request_bill's recipient list.

alter type public.notification_type add value if not exists 'ORDER_SERVED';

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
  v_new_order_status public.order_status;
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
      insert into public.notifications (restaurant_id, recipient_role, type, title, body, related_order_id, related_table_id)
      values
        (v_item.restaurant_id, 'WAITER', 'ORDER_READY',
         v_item.item_name || ' is ready', 'Order ' || v_order.order_number, v_order.id, v_order.table_id);
    end if;

    -- FrontDesk should always know an item is ready, assigned waiter or not.
    insert into public.notifications (restaurant_id, recipient_role, type, title, body, related_order_id, related_table_id)
    values
      (v_item.restaurant_id, 'FRONTDESK', 'ORDER_READY',
       v_item.item_name || ' is ready', 'Order ' || v_order.order_number, v_order.id, v_order.table_id);
  end if;

  if p_new_status = 'SERVED' and v_order.order_status <> 'SERVED' then
    select order_status into v_new_order_status from public.orders where id = v_item.order_id;
    if v_new_order_status = 'SERVED' then
      insert into public.notifications (restaurant_id, recipient_role, type, title, body, related_order_id, related_table_id)
      values
        (v_item.restaurant_id, 'FRONTDESK', 'ORDER_SERVED',
         'Order ' || v_order.order_number || ' fully served', 'Table ' || coalesce((select table_number from public.restaurant_tables where id = v_order.table_id), '-'),
         v_order.id, v_order.table_id);
    end if;
  end if;
end;
$$;

create or replace function public.request_bill(p_order_id uuid)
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
  if not public.is_active_staff(v_order.restaurant_id, array['WAITER', 'FRONTDESK', 'OWNER', 'ADMIN']::public.app_role[]) then
    raise exception 'Not authorized';
  end if;
  if v_order.order_status in ('COMPLETED', 'CANCELLED', 'WRITTEN_OFF') then
    raise exception 'Order is already %', v_order.order_status;
  end if;

  update public.orders set order_status = 'BILL_REQUESTED' where id = p_order_id;
  if v_order.table_id is not null then
    update public.restaurant_tables set status = 'BILL_REQUESTED' where id = v_order.table_id;
  end if;

  insert into public.notifications (restaurant_id, recipient_role, type, title, body, related_order_id, related_table_id)
  select v_order.restaurant_id, r, 'BILL_REQUESTED', 'Bill requested for ' || v_order.order_number,
         'Table ' || coalesce((select table_number from public.restaurant_tables where id = v_order.table_id), '-'),
         v_order.id, v_order.table_id
  from unnest(array['OWNER', 'ADMIN', 'FRONTDESK']::public.app_role[]) r;
end;
$$;
