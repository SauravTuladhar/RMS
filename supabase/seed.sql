-- Development seed data. Safe to run repeatedly against a fresh database.
--
-- This seeds everything EXCEPT profiles: a profile's id must match a real row in
-- auth.users, which only exists once someone has signed up. After creating a Supabase
-- project and signing up a first user through Supabase Auth, turn them into the Admin
-- of this seeded restaurant with (see docs/DATABASE_SETUP.md for the full walkthrough):
--
--   select public.create_restaurant_and_admin('Momo Palace', 'Your Name', '+977-9800000000');
--
-- -- or, to attach them to THIS seeded restaurant instead of creating a new one --
--   update public.profiles set restaurant_id = (select id from public.restaurants where name = 'Momo Palace')
--   where id = auth.uid();

do $$
declare
  v_restaurant_id uuid;
  v_cat_momo uuid;
  v_cat_chowmein uuid;
  v_cat_snacks uuid;
  v_cat_main uuid;
  v_cat_rice uuid;
  v_cat_beverages uuid;
  v_cat_desserts uuid;
  v_cat_other uuid;
  v_momo uuid;
begin
  insert into public.restaurants (name, legal_name, address, phone, email)
  values ('Momo Palace', 'Momo Palace Pvt. Ltd.', 'Thamel, Kathmandu', '+977-1-4000000', 'info@momopalace.example')
  returning id into v_restaurant_id;

  insert into public.restaurant_settings (restaurant_id, currency_code, tax_percent, service_charge_percent, invoice_prefix)
  values (v_restaurant_id, 'NPR', 13, 10, 'INV');

  insert into public.restaurant_tables (restaurant_id, table_number, capacity, location)
  values
    (v_restaurant_id, '01', 2, 'Ground floor'),
    (v_restaurant_id, '02', 4, 'Ground floor'),
    (v_restaurant_id, '03', 4, 'Ground floor'),
    (v_restaurant_id, '04', 6, 'Terrace'),
    (v_restaurant_id, '05', 2, 'Terrace');

  insert into public.menu_categories (restaurant_id, name, display_order)
  values
    (v_restaurant_id, 'Momo', 1),
    (v_restaurant_id, 'Chowmein', 2),
    (v_restaurant_id, 'Snacks', 3),
    (v_restaurant_id, 'Main Course', 4),
    (v_restaurant_id, 'Rice', 5),
    (v_restaurant_id, 'Beverages', 6),
    (v_restaurant_id, 'Desserts', 7),
    (v_restaurant_id, 'Other', 8);

  select id into v_cat_momo from public.menu_categories where restaurant_id = v_restaurant_id and name = 'Momo';
  select id into v_cat_chowmein from public.menu_categories where restaurant_id = v_restaurant_id and name = 'Chowmein';
  select id into v_cat_snacks from public.menu_categories where restaurant_id = v_restaurant_id and name = 'Snacks';
  select id into v_cat_main from public.menu_categories where restaurant_id = v_restaurant_id and name = 'Main Course';
  select id into v_cat_rice from public.menu_categories where restaurant_id = v_restaurant_id and name = 'Rice';
  select id into v_cat_beverages from public.menu_categories where restaurant_id = v_restaurant_id and name = 'Beverages';
  select id into v_cat_desserts from public.menu_categories where restaurant_id = v_restaurant_id and name = 'Desserts';
  select id into v_cat_other from public.menu_categories where restaurant_id = v_restaurant_id and name = 'Other';

  insert into public.menu_items (restaurant_id, category_id, name, description, base_price, preparation_time_minutes, is_vegetarian)
  values (v_restaurant_id, v_cat_momo, 'Chicken Momo', 'Steamed dumplings with chicken filling', 180, 15, false)
  returning id into v_momo;

  insert into public.menu_item_variants (menu_item_id, name, price, is_default, display_order)
  values
    (v_momo, 'Regular', 180, true, 1),
    (v_momo, 'Fried', 220, false, 2),
    (v_momo, 'Jhol', 240, false, 3);

  insert into public.menu_item_addons (menu_item_id, name, price)
  values
    (v_momo, 'Extra cheese', 50),
    (v_momo, 'Extra sauce', 30);

  insert into public.menu_items (restaurant_id, category_id, name, description, base_price, preparation_time_minutes, is_vegetarian)
  values
    (v_restaurant_id, v_cat_momo, 'Vegetable Momo', 'Steamed dumplings with mixed vegetable filling', 160, 15, true),
    (v_restaurant_id, v_cat_chowmein, 'Chicken Chowmein', 'Stir-fried noodles with chicken and vegetables', 220, 15, false),
    (v_restaurant_id, v_cat_chowmein, 'Vegetable Chowmein', 'Stir-fried noodles with mixed vegetables', 180, 15, true),
    (v_restaurant_id, v_cat_snacks, 'Chicken Lollipop', 'Deep-fried spiced chicken drumettes', 280, 20, false),
    (v_restaurant_id, v_cat_main, 'Chicken Sizzler', 'Grilled chicken served on a sizzling platter', 450, 25, false),
    (v_restaurant_id, v_cat_rice, 'Chicken Fried Rice', 'Wok-fried rice with chicken and vegetables', 240, 15, false),
    (v_restaurant_id, v_cat_rice, 'Vegetable Fried Rice', 'Wok-fried rice with mixed vegetables', 200, 15, true),
    (v_restaurant_id, v_cat_beverages, 'Coke', '330ml can', 80, 2, true),
    (v_restaurant_id, v_cat_beverages, 'Masala Tea', 'Spiced milk tea', 50, 5, true),
    (v_restaurant_id, v_cat_desserts, 'Gulab Jamun', 'Two pieces, served warm', 120, 5, true),
    (v_restaurant_id, v_cat_other, 'Papad', 'Roasted lentil crisp', 40, 5, true);

  insert into public.discounts (restaurant_id, name, type, value, requires_authorization)
  values
    (v_restaurant_id, 'Staff Meal 20%', 'PERCENTAGE', 20, true),
    (v_restaurant_id, 'Loyalty NPR 100 Off', 'FIXED_AMOUNT', 100, true);

  insert into public.suppliers (restaurant_id, name, contact_person, phone)
  values (v_restaurant_id, 'Kathmandu Fresh Veg Supply', 'Ram Thapa', '+977-9800011111');

  insert into public.inventory_ingredients (restaurant_id, name, unit, current_stock, low_stock_threshold)
  values
    (v_restaurant_id, 'Chicken Mince', 'kg', 20, 5),
    (v_restaurant_id, 'Momo Flour Wrapper', 'pcs', 500, 100),
    (v_restaurant_id, 'Noodles', 'kg', 15, 3);

  raise notice 'Seeded restaurant % (id: %)', 'Momo Palace', v_restaurant_id;
end $$;
