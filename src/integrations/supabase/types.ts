// Hand-written to match supabase/migrations/*.sql exactly. Once a live Supabase project
// exists, this can be regenerated with:
//   supabase gen types typescript --project-id <ref> > src/integrations/supabase/types.ts
// Keep it in sync with the migrations until then.

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type AppRole = 'OWNER' | 'ADMIN' | 'SERVICE' | 'CHEF' | 'RESTRODESK' | 'HOTELDESK'
export type OrderType = 'DINE_IN' | 'TAKEAWAY' | 'DELIVERY'
export type OrderStatus =
  | 'OPEN'
  | 'IN_PROGRESS'
  | 'READY'
  | 'SERVED'
  | 'BILL_REQUESTED'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'WRITTEN_OFF'
export type OrderItemStatus = 'NEW' | 'ACCEPTED' | 'PREPARING' | 'READY' | 'SERVED' | 'CANCELLED'
export type TableStatus = 'AVAILABLE' | 'OCCUPIED' | 'RESERVED' | 'BILL_REQUESTED' | 'CLEANING'
export type PaymentMethod = 'CASH' | 'CARD' | 'ESEWA' | 'KHALTI' | 'BANK_TRANSFER' | 'OTHER'
export type PaymentStatus = 'UNPAID' | 'PARTIALLY_PAID' | 'PAID' | 'REFUNDED'
export type DiscountType = 'PERCENTAGE' | 'FIXED_AMOUNT'
export type InventoryTransactionType = 'PURCHASE' | 'CONSUMPTION' | 'ADJUSTMENT' | 'WASTE'
export type ExpenseCategory =
  | 'RENT'
  | 'ELECTRICITY'
  | 'WATER'
  | 'SALARY'
  | 'RAW_MATERIALS'
  | 'MAINTENANCE'
  | 'MARKETING'
  | 'OTHER'
export type NotificationType =
  | 'NEW_ORDER'
  | 'ORDER_READY'
  | 'ORDER_SERVED'
  | 'BILL_REQUESTED'
  | 'LOW_STOCK'
  | 'PAYMENT_RECORDED'
  | 'GENERAL'
  | 'CUSTOMER_ORDER_REQUEST'
  | 'NEW_BOOKING'
  | 'HOLD_EXPIRED'
export type CustomerOrderRequestStatus = 'PENDING' | 'APPROVED' | 'REJECTED'
export type RoomType = 'ROOM_WITH_KITCHEN' | 'ROOM_ONLY'
export type BookingStatus = 'PENDING' | 'CONFIRMED' | 'CHECKED_IN' | 'CHECKED_OUT' | 'CANCELLED'

export type OrderItemAddonSnapshot = {
  name: string
  price: number
}

// ---------------------------------------------------------------------------
// Per-table Row / Insert types. Update is always Partial<Insert> (declared once,
// generically, below) so a column added to Insert never has to be repeated.
// ---------------------------------------------------------------------------

type RestaurantRow = {
  id: string
  name: string
  legal_name: string | null
  address: string | null
  phone: string | null
  email: string | null
  logo_url: string | null
  hours_text: string | null
  is_active: boolean
  created_at: string
  updated_at: string
}
type RestaurantInsert = {
  id?: string
  name: string
  legal_name?: string | null
  address?: string | null
  phone?: string | null
  email?: string | null
  logo_url?: string | null
  hours_text?: string | null
  is_active?: boolean
  created_at?: string
  updated_at?: string
}

type ProfileRow = {
  id: string
  restaurant_id: string | null
  full_name: string
  email: string
  phone: string | null
  role: AppRole
  avatar_url: string | null
  is_active: boolean
  created_at: string
  updated_at: string
}
type ProfileInsert = {
  id: string
  restaurant_id?: string | null
  full_name: string
  email: string
  phone?: string | null
  role: AppRole
  avatar_url?: string | null
  is_active?: boolean
  created_at?: string
  updated_at?: string
}

type RestaurantSettingsRow = {
  id: string
  restaurant_id: string
  currency_code: string
  tax_percent: number
  service_charge_percent: number
  invoice_prefix: string
  next_invoice_sequence: number
  next_order_sequence: number
  low_stock_notifications_enabled: boolean
  hourly_table_charge_enabled: boolean
  created_at: string
  updated_at: string
}
type RestaurantSettingsInsert = {
  id?: string
  restaurant_id: string
  currency_code?: string
  tax_percent?: number
  service_charge_percent?: number
  invoice_prefix?: string
  next_invoice_sequence?: number
  next_order_sequence?: number
  low_stock_notifications_enabled?: boolean
  hourly_table_charge_enabled?: boolean
  created_at?: string
  updated_at?: string
}

type RestaurantTableRow = {
  id: string
  restaurant_id: string
  table_number: string
  capacity: number
  location: string | null
  status: TableStatus
  current_customer_count: number | null
  is_archived: boolean
  qr_token: string
  occupied_at: string | null
  created_at: string
  updated_at: string
}
type RestaurantTableInsert = {
  id?: string
  restaurant_id: string
  table_number: string
  capacity: number
  location?: string | null
  status?: TableStatus
  current_customer_count?: number | null
  is_archived?: boolean
  qr_token?: string
  occupied_at?: string | null
  created_at?: string
  updated_at?: string
}

type TableHourlyRateRow = {
  id: string
  restaurant_id: string
  rate: number
  created_at: string
}
type TableHourlyRateInsert = {
  id?: string
  restaurant_id: string
  rate: number
  created_at?: string
}

type CustomerOrderRequestRow = {
  id: string
  restaurant_id: string
  table_id: string
  customer_name: string | null
  customer_count: number | null
  items: Json
  status: CustomerOrderRequestStatus
  rejection_reason: string | null
  order_id: string | null
  reviewed_by: string | null
  reviewed_at: string | null
  request_token: string
  customer_phone: string | null
  created_at: string
}
type CustomerOrderRequestInsert = {
  id?: string
  restaurant_id: string
  table_id: string
  customer_name?: string | null
  customer_count?: number | null
  items: Json
  status?: CustomerOrderRequestStatus
  rejection_reason?: string | null
  order_id?: string | null
  reviewed_by?: string | null
  reviewed_at?: string | null
  request_token?: string
  customer_phone?: string | null
  created_at?: string
}

type CustomerRow = {
  id: string
  restaurant_id: string
  phone: string
  name: string | null
  email: string | null
  visit_count: number
  total_spent: number
  first_seen_at: string
  last_visit_at: string
  created_at: string
  updated_at: string
}
type CustomerInsert = {
  id?: string
  restaurant_id: string
  phone: string
  name?: string | null
  email?: string | null
  visit_count?: number
  total_spent?: number
  first_seen_at?: string
  last_visit_at?: string
  created_at?: string
  updated_at?: string
}

type MenuCategoryRow = {
  id: string
  restaurant_id: string
  name: string
  display_order: number
  is_active: boolean
  created_at: string
  updated_at: string
}
type MenuCategoryInsert = {
  id?: string
  restaurant_id: string
  name: string
  display_order?: number
  is_active?: boolean
  created_at?: string
  updated_at?: string
}

type MenuItemRow = {
  id: string
  restaurant_id: string
  category_id: string
  name: string
  description: string | null
  image_url: string | null
  base_price: number
  preparation_time_minutes: number | null
  is_vegetarian: boolean
  is_available: boolean
  is_archived: boolean
  created_at: string
  updated_at: string
}
type MenuItemInsert = {
  id?: string
  restaurant_id: string
  category_id: string
  name: string
  description?: string | null
  image_url?: string | null
  base_price: number
  preparation_time_minutes?: number | null
  is_vegetarian?: boolean
  is_available?: boolean
  is_archived?: boolean
  created_at?: string
  updated_at?: string
}

type MenuItemVariantRow = {
  id: string
  menu_item_id: string
  name: string
  price: number
  is_default: boolean
  is_available: boolean
  display_order: number
  created_at: string
  updated_at: string
}
type MenuItemVariantInsert = {
  id?: string
  menu_item_id: string
  name: string
  price: number
  is_default?: boolean
  is_available?: boolean
  display_order?: number
  created_at?: string
  updated_at?: string
}

type MenuItemAddonRow = {
  id: string
  menu_item_id: string
  name: string
  price: number
  is_available: boolean
  display_order: number
  created_at: string
  updated_at: string
}
type MenuItemAddonInsert = {
  id?: string
  menu_item_id: string
  name: string
  price: number
  is_available?: boolean
  display_order?: number
  created_at?: string
  updated_at?: string
}

type OrderRow = {
  id: string
  restaurant_id: string
  order_number: string
  table_id: string | null
  waiter_id: string | null
  customer_name: string | null
  customer_count: number | null
  order_type: OrderType
  order_status: OrderStatus
  subtotal: number
  discount_id: string | null
  discount_amount: number
  service_charge: number
  tax_amount: number
  total_amount: number
  notes: string | null
  cancellation_reason: string | null
  create_idempotency_key: string | null
  closed_at: string | null
  held_until: string | null
  held_note: string | null
  held_at: string | null
  held_table_id: string | null
  held_expiry_notified: boolean
  write_off_reason: string | null
  write_off_at: string | null
  write_off_by: string | null
  customer_id: string | null
  hourly_rate: number | null
  hourly_occupied_hours: number | null
  hourly_charge_amount: number | null
  created_at: string
  updated_at: string
}
type OrderInsert = {
  id?: string
  restaurant_id: string
  order_number: string
  table_id?: string | null
  waiter_id?: string | null
  customer_name?: string | null
  customer_count?: number | null
  order_type?: OrderType
  order_status?: OrderStatus
  subtotal?: number
  discount_id?: string | null
  discount_amount?: number
  service_charge?: number
  tax_amount?: number
  total_amount?: number
  notes?: string | null
  cancellation_reason?: string | null
  create_idempotency_key?: string | null
  closed_at?: string | null
  held_until?: string | null
  held_note?: string | null
  held_at?: string | null
  held_table_id?: string | null
  held_expiry_notified?: boolean
  write_off_reason?: string | null
  write_off_at?: string | null
  write_off_by?: string | null
  customer_id?: string | null
  hourly_rate?: number | null
  hourly_occupied_hours?: number | null
  hourly_charge_amount?: number | null
  created_at?: string
  updated_at?: string
}

type OrderBatchRow = {
  id: string
  restaurant_id: string
  order_id: string
  batch_number: number
  created_by: string | null
  submitted_at: string
  create_idempotency_key: string | null
  created_at: string
  updated_at: string
}
type OrderBatchInsert = {
  id?: string
  restaurant_id?: string
  order_id: string
  batch_number: number
  created_by?: string | null
  submitted_at?: string
  create_idempotency_key?: string | null
  created_at?: string
  updated_at?: string
}

type OrderItemRow = {
  id: string
  restaurant_id: string
  order_id: string
  order_batch_id: string
  menu_item_id: string | null
  variant_id: string | null
  item_name: string
  variant_name: string | null
  unit_price: number
  quantity: number
  addons: OrderItemAddonSnapshot[]
  special_instructions: string | null
  status: OrderItemStatus
  created_at: string
  updated_at: string
}
type OrderItemInsert = {
  id?: string
  restaurant_id?: string
  order_id: string
  order_batch_id: string
  menu_item_id?: string | null
  variant_id?: string | null
  item_name: string
  variant_name?: string | null
  unit_price: number
  quantity: number
  addons?: OrderItemAddonSnapshot[]
  special_instructions?: string | null
  status?: OrderItemStatus
  created_at?: string
  updated_at?: string
}

type OrderItemStatusHistoryRow = {
  id: string
  restaurant_id: string
  order_item_id: string
  previous_status: OrderItemStatus | null
  new_status: OrderItemStatus
  changed_by: string | null
  changed_at: string
}
type OrderItemStatusHistoryInsert = {
  id?: string
  restaurant_id: string
  order_item_id: string
  previous_status?: OrderItemStatus | null
  new_status: OrderItemStatus
  changed_by?: string | null
  changed_at?: string
}

type OrderStatusHistoryRow = {
  id: string
  restaurant_id: string
  order_id: string
  previous_status: OrderStatus | null
  new_status: OrderStatus
  changed_by: string | null
  reason: string | null
  changed_at: string
}
type OrderStatusHistoryInsert = {
  id?: string
  restaurant_id: string
  order_id: string
  previous_status?: OrderStatus | null
  new_status: OrderStatus
  changed_by?: string | null
  reason?: string | null
  changed_at?: string
}

type DiscountRow = {
  id: string
  restaurant_id: string
  name: string
  type: DiscountType
  value: number
  requires_authorization: boolean
  is_active: boolean
  created_at: string
  updated_at: string
}
type DiscountInsert = {
  id?: string
  restaurant_id: string
  name: string
  type: DiscountType
  value: number
  requires_authorization?: boolean
  is_active?: boolean
  created_at?: string
  updated_at?: string
}

type InvoiceRow = {
  id: string
  restaurant_id: string
  order_id: string
  invoice_number: string
  table_number_snapshot: string | null
  waiter_name_snapshot: string | null
  customer_name_snapshot: string | null
  subtotal: number
  discount_amount: number
  service_charge_amount: number
  tax_amount: number
  total_amount: number
  tax_percent_snapshot: number
  service_charge_percent_snapshot: number
  hourly_rate_snapshot: number | null
  hourly_occupied_hours_snapshot: number | null
  hourly_charge_amount_snapshot: number | null
  payment_status: PaymentStatus
  issued_by: string | null
  created_at: string
  updated_at: string
}
type InvoiceInsert = {
  id?: string
  restaurant_id: string
  order_id: string
  invoice_number: string
  table_number_snapshot?: string | null
  waiter_name_snapshot?: string | null
  customer_name_snapshot?: string | null
  subtotal: number
  discount_amount?: number
  service_charge_amount?: number
  tax_amount?: number
  total_amount: number
  tax_percent_snapshot?: number
  service_charge_percent_snapshot?: number
  hourly_rate_snapshot?: number | null
  hourly_occupied_hours_snapshot?: number | null
  hourly_charge_amount_snapshot?: number | null
  payment_status?: PaymentStatus
  issued_by?: string | null
  created_at?: string
  updated_at?: string
}

type InvoiceItemRow = {
  id: string
  restaurant_id: string
  invoice_id: string
  order_item_id: string | null
  item_name: string
  variant_name: string | null
  unit_price: number
  quantity: number
  addons: OrderItemAddonSnapshot[]
  line_total: number
  created_at: string
}
type InvoiceItemInsert = {
  id?: string
  restaurant_id?: string
  invoice_id: string
  order_item_id?: string | null
  item_name: string
  variant_name?: string | null
  unit_price: number
  quantity: number
  addons?: OrderItemAddonSnapshot[]
  line_total: number
  created_at?: string
}

type PaymentRow = {
  id: string
  restaurant_id: string
  invoice_id: string
  amount: number
  method: PaymentMethod
  reference_number: string | null
  notes: string | null
  received_by: string | null
  create_idempotency_key: string | null
  paid_at: string
  created_at: string
  updated_at: string
}
type PaymentInsert = {
  id?: string
  restaurant_id: string
  invoice_id: string
  amount: number
  method: PaymentMethod
  reference_number?: string | null
  notes?: string | null
  received_by?: string | null
  create_idempotency_key?: string | null
  paid_at?: string
  created_at?: string
  updated_at?: string
}

type PaymentRefundRow = {
  id: string
  restaurant_id: string
  payment_id: string
  amount: number
  reason: string
  refunded_by: string | null
  refunded_at: string
  created_at: string
}
type PaymentRefundInsert = {
  id?: string
  restaurant_id?: string
  payment_id: string
  amount: number
  reason: string
  refunded_by?: string | null
  refunded_at?: string
  created_at?: string
}

type NotificationRow = {
  id: string
  restaurant_id: string
  recipient_id: string | null
  recipient_role: AppRole | null
  type: NotificationType
  title: string
  body: string | null
  related_order_id: string | null
  related_table_id: string | null
  related_booking_id: string | null
  is_read: boolean
  created_at: string
}
type NotificationInsert = {
  id?: string
  restaurant_id: string
  recipient_id?: string | null
  recipient_role?: AppRole | null
  type: NotificationType
  title: string
  body?: string | null
  related_order_id?: string | null
  related_table_id?: string | null
  related_booking_id?: string | null
  is_read?: boolean
  created_at?: string
}

type RoomRow = {
  id: string
  restaurant_id: string
  name: string
  room_type: RoomType
  description: string | null
  max_guests: number
  nightly_rate: number
  image_url: string | null
  is_active: boolean
  sort_order: number
  created_at: string
  updated_at: string
}
type RoomInsert = {
  id?: string
  restaurant_id: string
  name: string
  room_type: RoomType
  description?: string | null
  max_guests?: number
  nightly_rate: number
  image_url?: string | null
  is_active?: boolean
  sort_order?: number
  created_at?: string
  updated_at?: string
}

type RoomBookingRow = {
  id: string
  restaurant_id: string
  room_id: string
  booking_reference: string
  guest_name: string
  guest_email: string | null
  guest_phone: string
  num_guests: number
  check_in: string
  check_out: string
  nights: number
  nightly_rate_snapshot: number
  subtotal: number
  discount_amount: number
  tax_percent_snapshot: number
  tax_amount: number
  total_amount: number
  special_requests: string | null
  status: BookingStatus
  payment_status: PaymentStatus
  source: 'WEBSITE' | 'WALK_IN' | 'PHONE'
  confirmed_by: string | null
  cancelled_at: string | null
  cancellation_reason: string | null
  customer_id: string | null
  created_at: string
  updated_at: string
}
type RoomBookingInsert = {
  id?: string
  restaurant_id: string
  room_id: string
  booking_reference?: string
  guest_name: string
  guest_email?: string | null
  guest_phone: string
  num_guests: number
  check_in: string
  check_out: string
  nightly_rate_snapshot: number
  subtotal: number
  discount_amount?: number
  tax_percent_snapshot?: number
  tax_amount?: number
  total_amount: number
  special_requests?: string | null
  status?: BookingStatus
  payment_status?: PaymentStatus
  source?: 'WEBSITE' | 'WALK_IN' | 'PHONE'
  confirmed_by?: string | null
  cancelled_at?: string | null
  cancellation_reason?: string | null
  customer_id?: string | null
  created_at?: string
  updated_at?: string
}

type RoomBookingPaymentRow = {
  id: string
  restaurant_id: string
  booking_id: string
  amount: number
  method: PaymentMethod
  reference_number: string | null
  notes: string | null
  received_by: string | null
  create_idempotency_key: string | null
  paid_at: string
}
type RoomBookingPaymentInsert = {
  id?: string
  restaurant_id: string
  booking_id: string
  amount: number
  method: PaymentMethod
  reference_number?: string | null
  notes?: string | null
  received_by?: string | null
  create_idempotency_key?: string | null
  paid_at?: string
}

type InventoryIngredientRow = {
  id: string
  restaurant_id: string
  name: string
  unit: string
  current_stock: number
  low_stock_threshold: number | null
  is_active: boolean
  created_at: string
  updated_at: string
}
type InventoryIngredientInsert = {
  id?: string
  restaurant_id: string
  name: string
  unit: string
  current_stock?: number
  low_stock_threshold?: number | null
  is_active?: boolean
  created_at?: string
  updated_at?: string
}

type RecipeRow = {
  id: string
  menu_item_id: string
  ingredient_id: string
  quantity_required: number
  created_at: string
  updated_at: string
}
type RecipeInsert = {
  id?: string
  menu_item_id: string
  ingredient_id: string
  quantity_required: number
  created_at?: string
  updated_at?: string
}

type SupplierRow = {
  id: string
  restaurant_id: string
  name: string
  contact_person: string | null
  phone: string | null
  email: string | null
  address: string | null
  is_active: boolean
  created_at: string
  updated_at: string
}
type SupplierInsert = {
  id?: string
  restaurant_id: string
  name: string
  contact_person?: string | null
  phone?: string | null
  email?: string | null
  address?: string | null
  is_active?: boolean
  created_at?: string
  updated_at?: string
}

type PurchaseRow = {
  id: string
  restaurant_id: string
  supplier_id: string | null
  ingredient_id: string
  quantity: number
  unit_cost: number
  total_cost: number
  purchase_date: string
  invoice_reference: string | null
  recorded_by: string | null
  created_at: string
  updated_at: string
}
type PurchaseInsert = {
  id?: string
  restaurant_id: string
  supplier_id?: string | null
  ingredient_id: string
  quantity: number
  unit_cost: number
  total_cost: number
  purchase_date?: string
  invoice_reference?: string | null
  recorded_by?: string | null
  created_at?: string
  updated_at?: string
}

type InventoryTransactionRow = {
  id: string
  restaurant_id: string
  ingredient_id: string
  type: InventoryTransactionType
  quantity_change: number
  reference_order_id: string | null
  reference_order_item_id: string | null
  reference_purchase_id: string | null
  notes: string | null
  created_by: string | null
  created_at: string
}
type InventoryTransactionInsert = {
  id?: string
  restaurant_id: string
  ingredient_id: string
  type: InventoryTransactionType
  quantity_change: number
  reference_order_id?: string | null
  reference_order_item_id?: string | null
  reference_purchase_id?: string | null
  notes?: string | null
  created_by?: string | null
  created_at?: string
}

type ExpenseRow = {
  id: string
  restaurant_id: string
  title: string
  category: ExpenseCategory
  amount: number
  payment_method: PaymentMethod
  expense_date: string
  description: string | null
  receipt_url: string | null
  recorded_by: string | null
  created_at: string
  updated_at: string
}
type ExpenseInsert = {
  id?: string
  restaurant_id: string
  title: string
  category: ExpenseCategory
  amount: number
  payment_method: PaymentMethod
  expense_date?: string
  description?: string | null
  receipt_url?: string | null
  recorded_by?: string | null
  created_at?: string
  updated_at?: string
}

type ClientErrorLogRow = {
  id: string
  occurred_at: string
  context: string
  message: string
  stack: string | null
  user_id: string | null
  restaurant_id: string | null
  url: string | null
  user_agent: string | null
  extra: Json | null
}
type ClientErrorLogInsert = {
  id?: string
  occurred_at?: string
  context: string
  message: string
  stack?: string | null
  user_id?: string | null
  restaurant_id?: string | null
  url?: string | null
  user_agent?: string | null
  extra?: Json | null
}

type AuditLogRow = {
  id: string
  restaurant_id: string | null
  actor_id: string | null
  action: string
  entity_type: string
  entity_id: string | null
  metadata: Json
  created_at: string
}
type AuditLogInsert = {
  id?: string
  restaurant_id?: string | null
  actor_id?: string | null
  action: string
  entity_type: string
  entity_id?: string | null
  metadata?: Json
  created_at?: string
}

type Table<Row, Insert> = {
  Row: Row
  Insert: Insert
  Update: Partial<Insert>
  Relationships: []
}

export type Database = {
  // Lets createClient<Database>(...) infer PostgrestVersion automatically, instead of
  // needing createClient<Database, { PostgrestVersion: '17.1' }>(...).
  __InternalSupabase: {
    PostgrestVersion: '17.1'
  }
  public: {
    Tables: {
      restaurants: Table<RestaurantRow, RestaurantInsert>
      profiles: Table<ProfileRow, ProfileInsert>
      restaurant_settings: Table<RestaurantSettingsRow, RestaurantSettingsInsert>
      restaurant_tables: Table<RestaurantTableRow, RestaurantTableInsert>
      menu_categories: Table<MenuCategoryRow, MenuCategoryInsert>
      menu_items: Table<MenuItemRow, MenuItemInsert>
      menu_item_variants: Table<MenuItemVariantRow, MenuItemVariantInsert>
      menu_item_addons: Table<MenuItemAddonRow, MenuItemAddonInsert>
      orders: Table<OrderRow, OrderInsert>
      order_batches: Table<OrderBatchRow, OrderBatchInsert>
      order_items: Table<OrderItemRow, OrderItemInsert>
      order_item_status_history: Table<OrderItemStatusHistoryRow, OrderItemStatusHistoryInsert>
      order_status_history: Table<OrderStatusHistoryRow, OrderStatusHistoryInsert>
      discounts: Table<DiscountRow, DiscountInsert>
      table_hourly_rates: Table<TableHourlyRateRow, TableHourlyRateInsert>
      invoices: Table<InvoiceRow, InvoiceInsert>
      invoice_items: Table<InvoiceItemRow, InvoiceItemInsert>
      payments: Table<PaymentRow, PaymentInsert>
      payment_refunds: Table<PaymentRefundRow, PaymentRefundInsert>
      notifications: Table<NotificationRow, NotificationInsert>
      inventory_ingredients: Table<InventoryIngredientRow, InventoryIngredientInsert>
      recipes: Table<RecipeRow, RecipeInsert>
      suppliers: Table<SupplierRow, SupplierInsert>
      purchases: Table<PurchaseRow, PurchaseInsert>
      inventory_transactions: Table<InventoryTransactionRow, InventoryTransactionInsert>
      expenses: Table<ExpenseRow, ExpenseInsert>
      audit_logs: Table<AuditLogRow, AuditLogInsert>
      client_error_logs: Table<ClientErrorLogRow, ClientErrorLogInsert>
      customer_order_requests: Table<CustomerOrderRequestRow, CustomerOrderRequestInsert>
      rooms: Table<RoomRow, RoomInsert>
      room_bookings: Table<RoomBookingRow, RoomBookingInsert>
      room_booking_payments: Table<RoomBookingPaymentRow, RoomBookingPaymentInsert>
      customers: Table<CustomerRow, CustomerInsert>
    }
    Views: Record<string, never>
    Functions: {
      create_restaurant_and_admin: {
        Args: {
          p_restaurant_name: string
          p_full_name: string
          p_signup_code: string
          p_phone?: string | null
        }
        Returns: string
      }
      create_order_with_items: {
        Args: {
          p_table_id: string | null
          p_customer_name: string | null
          p_customer_count: number | null
          p_order_type: OrderType
          p_items: Json
          p_notes?: string | null
          p_idempotency_key?: string | null
        }
        Returns: string
      }
      add_order_batch: {
        Args: { p_order_id: string; p_items: Json; p_idempotency_key?: string | null }
        Returns: string
      }
      update_order_item_status: {
        Args: { p_order_item_id: string; p_new_status: OrderItemStatus }
        Returns: undefined
      }
      request_bill: { Args: { p_order_id: string }; Returns: undefined }
      apply_order_discount: {
        Args: { p_order_id: string; p_discount_id: string | null }
        Returns: undefined
      }
      apply_table_hourly_charge: {
        Args: { p_order_id: string; p_hourly_rate: number }
        Returns: undefined
      }
      remove_table_hourly_charge: {
        Args: { p_order_id: string }
        Returns: undefined
      }
      generate_invoice: { Args: { p_order_id: string }; Returns: string }
      record_payment: {
        Args: {
          p_invoice_id: string
          p_amount: number
          p_method: PaymentMethod
          p_reference_number?: string | null
          p_notes?: string | null
          p_idempotency_key?: string | null
        }
        Returns: string
      }
      close_table: { Args: { p_table_id: string }; Returns: undefined }
      process_refund: {
        Args: { p_payment_id: string; p_amount: number; p_reason: string }
        Returns: string
      }
      hold_order_and_release_table: {
        Args: { p_order_id: string; p_minutes?: number; p_note?: string | null }
        Returns: undefined
      }
      resume_held_order: {
        Args: { p_order_id: string; p_table_id: string; p_customer_count?: number | null }
        Returns: undefined
      }
      force_close_order: {
        Args: { p_order_id: string; p_reason: string }
        Returns: undefined
      }
      merge_tables: {
        Args: { p_primary_order_id: string; p_secondary_order_id: string }
        Returns: undefined
      }
      transfer_order_table: {
        Args: { p_order_id: string; p_to_table_id: string; p_customer_count?: number | null }
        Returns: undefined
      }
      record_purchase: {
        Args: {
          p_ingredient_id: string
          p_supplier_id: string | null
          p_quantity: number
          p_unit_cost: number
          p_purchase_date: string
          p_invoice_reference?: string | null
        }
        Returns: string
      }
      log_client_error: {
        Args: {
          p_context: string
          p_message: string
          p_stack?: string | null
          p_url?: string | null
          p_user_agent?: string | null
          p_extra?: Json | null
        }
        Returns: undefined
      }
      resolve_table_by_qr: {
        Args: { p_table_id: string; p_qr_token: string }
        Returns: Json
      }
      submit_customer_order_request: {
        Args: {
          p_table_id: string
          p_qr_token: string
          p_customer_name: string | null
          p_customer_count: number | null
          p_items: Json
          p_customer_phone?: string | null
        }
        Returns: Json
      }
      link_order_to_customer: {
        Args: { p_order_id: string; p_customer_phone: string; p_customer_name?: string | null }
        Returns: string
      }
      get_customer_order_request_status: {
        Args: { p_request_id: string; p_request_token: string }
        Returns: Json
      }
      approve_customer_order_request: {
        Args: { p_request_id: string }
        Returns: string
      }
      reject_customer_order_request: {
        Args: { p_request_id: string; p_reason: string }
        Returns: undefined
      }
      regenerate_table_qr_token: {
        Args: { p_table_id: string }
        Returns: string
      }
      confirm_room_booking: { Args: { p_booking_id: string }; Returns: undefined }
      cancel_room_booking: {
        Args: { p_booking_id: string; p_reason?: string | null }
        Returns: undefined
      }
      check_in_room_booking: { Args: { p_booking_id: string }; Returns: undefined }
      check_out_room_booking: { Args: { p_booking_id: string }; Returns: undefined }
      record_room_booking_payment: {
        Args: {
          p_booking_id: string
          p_amount: number
          p_method: PaymentMethod
          p_reference_number?: string | null
          p_notes?: string | null
          p_idempotency_key?: string | null
        }
        Returns: string
      }
      get_public_hotel_info: { Args: Record<string, never>; Returns: Json }
      get_public_menu: { Args: { p_restaurant_id: string }; Returns: Json }
      check_room_availability: {
        Args: { p_room_id: string; p_check_in: string; p_check_out: string }
        Returns: boolean
      }
      create_room_booking: {
        Args: {
          p_room_id: string
          p_check_in: string
          p_check_out: string
          p_guest_name: string
          p_guest_email: string | null
          p_guest_phone: string
          p_num_guests: number
          p_special_requests?: string | null
        }
        Returns: Json
      }
      get_room_booking_status: {
        Args: { p_booking_reference: string; p_guest_phone: string }
        Returns: Json
      }
    }
    Enums: {
      app_role: AppRole
      order_type: OrderType
      order_status: OrderStatus
      order_item_status: OrderItemStatus
      table_status: TableStatus
      payment_method: PaymentMethod
      payment_status: PaymentStatus
      discount_type: DiscountType
      inventory_transaction_type: InventoryTransactionType
      expense_category: ExpenseCategory
      notification_type: NotificationType
      customer_order_request_status: CustomerOrderRequestStatus
      room_type: RoomType
      booking_status: BookingStatus
    }
  }
}
