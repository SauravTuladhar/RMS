-- ---------------------------------------------------------------------------
-- Held-order expiry notification: this repo has had zero scheduled-job
-- infrastructure until now (no pg_cron, no cron'd edge functions) -- this is
-- the first use of either.
--
-- notify_expired_holds() sweeps every restaurant for orders whose hold has
-- expired (held_until < now()) and that haven't been notified on yet
-- (held_expiry_notified), broadcasts one HOLD_EXPIRED notification per such
-- order to ADMIN/RESTRODESK (mirroring request_bill's broadcast pattern --
-- see 0023_rename_waiter_and_frontdesk_roles.sql around request_bill), then
-- flips held_expiry_notified so the next run doesn't re-notify on the same
-- expiry. No restaurant_id filter is needed: it's a deliberate global sweep
-- across all restaurants, run once centrally by pg_cron rather than per
-- restaurant.
--
-- held_expiry_notified is captured into an array up front (rather than
-- re-running the same WHERE clause for the insert and then the update) so a
-- row that expires in the gap between the two statements can't slip through
-- notified=true without ever having had a notification inserted for it.
-- ---------------------------------------------------------------------------

create extension if not exists pg_cron;

create or replace function public.notify_expired_holds()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ids uuid[];
begin
  select array_agg(id) into v_ids
  from public.orders
  where held_until is not null
    and held_until < now()
    and not held_expiry_notified;

  if v_ids is null then
    return;
  end if;

  insert into public.notifications (restaurant_id, recipient_role, type, title, body, related_order_id, related_table_id)
  select o.restaurant_id, r, 'HOLD_EXPIRED',
         'Hold expired for order ' || o.order_number,
         'Table ' || coalesce((select table_number from public.restaurant_tables where id = o.held_table_id), '-')
           || ' -- the hold period has ended and the order is still unresolved',
         o.id, o.held_table_id
  from public.orders o
  cross join unnest(array['ADMIN', 'RESTRODESK']::public.app_role[]) r
  where o.id = any(v_ids);

  update public.orders
  set held_expiry_notified = true
  where id = any(v_ids);
end;
$$;

select cron.schedule('notify-expired-holds', '*/5 * * * *', $$select public.notify_expired_holds();$$);
