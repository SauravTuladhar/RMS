-- ---------------------------------------------------------------------------
-- Public website pass 2: a public menu RPC for the new /menu page.
--
-- menu_categories/menu_items (0003_tables_menu.sql) are staff-RLS-only
-- (0008_rls_policies.sql) with no anon access, so this mirrors the
-- get_public_hotel_info() pattern from 0022_hotel_rooms_and_bookings.sql:
-- a security definer function, rate-limited via the existing
-- enforce_rate_limit() helper (0016_rate_limit_anon_ordering_rpcs.sql), that
-- is the only door in for anonymous visitors.
--
-- "Active" for display: menu_categories.is_active, and
-- menu_items.is_available = true and is_archived = false.
-- ---------------------------------------------------------------------------

create or replace function public.get_public_menu(p_restaurant_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_restaurant record;
  v_categories jsonb;
begin
  perform public.enforce_rate_limit('get_public_menu', p_restaurant_id::text, 60, 60);

  select * into v_restaurant from public.restaurants where id = p_restaurant_id and is_active;
  if v_restaurant.id is null then
    raise exception 'Restaurant not found';
  end if;

  select coalesce(jsonb_agg(sub.cat_obj order by sub.display_order, sub.name), '[]'::jsonb)
  into v_categories
  from (
    select
      c.display_order,
      c.name,
      jsonb_build_object(
        'id', c.id,
        'name', c.name,
        'items', coalesce((
          select jsonb_agg(jsonb_build_object(
            'id', i.id,
            'name', i.name,
            'description', i.description,
            'price', i.base_price,
            'image_url', i.image_url
          ) order by i.name)
          from public.menu_items i
          where i.category_id = c.id
            and i.restaurant_id = p_restaurant_id
            and i.is_available
            and not i.is_archived
        ), '[]'::jsonb)
      ) as cat_obj
    from public.menu_categories c
    where c.restaurant_id = p_restaurant_id
      and c.is_active
  ) sub;

  return jsonb_build_object(
    'restaurant_id', v_restaurant.id,
    'categories', v_categories
  );
end;
$$;

grant execute on function public.get_public_menu(uuid) to anon, authenticated;
