-- ---------------------------------------------------------------------------
-- apply_order_discount currently lets SERVICE, RESTRODESK, OWNER and ADMIN
-- apply any discount, and never checks the requires_authorization flag on
-- public.discounts -- it's purely cosmetic today. Restrict who may apply a
-- discount at all to RESTRODESK/ADMIN (SERVICE loses the ability entirely),
-- and additionally require ADMIN for any discount flagged
-- requires_authorization. Clearing a discount (p_discount_id is null) is
-- unaffected by the new authorization check.
-- ---------------------------------------------------------------------------

create or replace function public.apply_order_discount(
  p_order_id uuid,
  p_discount_id uuid
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order record;
  v_discount record;
  v_amount numeric(12, 2) := 0;
begin
  select * into v_order from public.orders where id = p_order_id for update;
  if v_order.id is null then
    raise exception 'Order not found';
  end if;
  if not public.is_active_staff(v_order.restaurant_id, array['RESTRODESK', 'ADMIN']::public.app_role[]) then
    raise exception 'Not authorized';
  end if;
  if v_order.order_status in ('BILL_REQUESTED', 'COMPLETED', 'CANCELLED') then
    raise exception 'Cannot change the discount on a % order', v_order.order_status;
  end if;

  if p_discount_id is not null then
    select * into v_discount from public.discounts
    where id = p_discount_id and restaurant_id = v_order.restaurant_id and is_active;
    if v_discount.id is null then
      raise exception 'Discount not found or inactive';
    end if;
    if v_discount.requires_authorization and not public.is_active_staff(v_order.restaurant_id, array['ADMIN']::public.app_role[]) then
      raise exception 'This discount requires admin authorization';
    end if;
    v_amount := case
      when v_discount.type = 'PERCENTAGE' then round(v_order.subtotal * v_discount.value / 100, 2)
      else least(v_discount.value, v_order.subtotal)
    end;
  end if;

  update public.orders set discount_id = p_discount_id, discount_amount = v_amount where id = p_order_id;
  perform public.recompute_order_totals(p_order_id);
end;
$$;
