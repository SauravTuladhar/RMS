-- Extensions, shared enums, and helper functions used across all later migrations.

create extension if not exists pgcrypto;

-- Shared trigger: keeps updated_at current on every UPDATE.
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- Application roles. Stored on profiles, never trusted from client-supplied JWT claims
-- for authorization decisions -- see auth.current_profile() in 0008_rls_policies.sql.
create type public.app_role as enum ('OWNER', 'ADMIN', 'WAITER', 'CHEF');

create type public.order_type as enum ('DINE_IN', 'TAKEAWAY', 'DELIVERY');

create type public.order_status as enum (
  'OPEN', 'IN_PROGRESS', 'READY', 'SERVED', 'BILL_REQUESTED', 'COMPLETED', 'CANCELLED'
);

create type public.order_item_status as enum (
  'NEW', 'ACCEPTED', 'PREPARING', 'READY', 'SERVED', 'CANCELLED'
);

create type public.table_status as enum (
  'AVAILABLE', 'OCCUPIED', 'RESERVED', 'BILL_REQUESTED', 'CLEANING'
);

create type public.payment_method as enum (
  'CASH', 'CARD', 'ESEWA', 'KHALTI', 'BANK_TRANSFER', 'OTHER'
);

create type public.payment_status as enum (
  'UNPAID', 'PARTIALLY_PAID', 'PAID', 'REFUNDED'
);

create type public.discount_type as enum ('PERCENTAGE', 'FIXED_AMOUNT');
