# API Documentation

> Stub — this project has no REST/GraphQL API of its own; the "API" is Supabase's
> auto-generated PostgREST layer plus the RPCs in `supabase/migrations/0009_rpc_functions.sql`
> (`create_order_with_items`, `add_order_batch`, `update_order_item_status`,
> `request_bill`, `apply_order_discount`, `generate_invoice`, `record_payment`,
> `close_table`, `process_refund`, `create_restaurant_and_owner`). Each is documented
> inline in that file. This document will gain a consumer-facing reference (parameters,
> return shapes, error cases, example calls via `supabase-js`) once the frontend
> `services/` layer that wraps them is built.
