// Hand-written to match supabase/migrations/*.sql exactly. Once a live Supabase project
// exists, this can be regenerated with:
//   supabase gen types typescript --project-id <ref> > src/integrations/supabase/types.ts
// Keep it in sync with the migrations until then.

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type AppRole = 'OWNER' | 'ADMIN' | 'WAITER' | 'CHEF'
export type OrderType = 'DINE_IN' | 'TAKEAWAY' | 'DELIVERY'
export type OrderStatus =
  | 'OPEN'
  | 'IN_PROGRESS'
  | 'READY'
  | 'SERVED'
  | 'BILL_REQUESTED'
  | 'COMPLETED'
  | 'CANCELLED'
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
  | 'BILL_REQUESTED'
  | 'LOW_STOCK'
  | 'PAYMENT_RECORDED'
  | 'GENERAL'

export interface OrderItemAddonSnapshot {
  name: string
  price: number
}

// ---------------------------------------------------------------------------
// Per-table Row / Insert types. Update is always Partial<Insert> (declared once,
// generically, below) so a column added to Insert never has to be repeated.
// ---------------------------------------------------------------------------

interface RestaurantRow {
  id: string
  name: string
  legal_name: string | null
  address: string | null
  phone: string | null
  email: string | null
  logo_url: string | null
  is_active: boolean
  created_at: string
  updated_at: string
}
interface RestaurantInsert {
  id?: string
  name: string
  legal_name?: string | null
  address?: string | null
  phone?: string | null
  email?: string | null
  logo_url?: string | null
  is_active?: boolean
  created_at?: string
  updated_at?: string
}

interface ProfileRow {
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
interface ProfileInsert {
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

interface RestaurantSettingsRow {
  id: string
  restaurant_id: string
  currency_code: string
  tax_percent: number
  service_charge_percent: number
  invoice_prefix: string
  next_invoice_sequence: number
  next_order_sequence: number
  low_stock_notifications_enabled: boolean
  created_at: string
  updated_at: string
}
interface RestaurantSettingsInsert {
  id?: string
  restaurant_id: string
  currency_code?: string
  tax_percent?: number
  service_charge_percent?: number
  invoice_prefix?: string
  next_invoice_sequence?: number
  next_order_sequence?: number
  low_stock_notifications_enabled?: boolean
  created_at?: string
  updated_at?: string
}

interface RestaurantTableRow {
  id: string
  restaurant_id: string
  table_number: string
  capacity: number
  location: string | null
  status: TableStatus
  current_customer_count: number | null
  is_archived: boolean
  created_at: string
  updated_at: string
}
interface RestaurantTableInsert {
  id?: string
  restaurant_id: string
  table_number: string
  capacity: number
  location?: string | null
  status?: TableStatus
  current_customer_count?: number | null
  is_archived?: boolean
  created_at?: string
  updated_at?: string
}

interface MenuCategoryRow {
  id: string
  restaurant_id: string
  name: string
  display_order: number
  is_active: boolean
  created_at: string
  updated_at: string
}
interface MenuCategoryInsert {
  id?: string
  restaurant_id: string
  name: string
  display_order?: number
  is_active?: boolean
  created_at?: string
  updated_at?: string
}

interface MenuItemRow {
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
interface MenuItemInsert {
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

interface MenuItemVariantRow {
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
interface MenuItemVariantInsert {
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

interface MenuItemAddonRow {
  id: string
  menu_item_id: string
  name: string
  price: number
  is_available: boolean
  display_order: number
  created_at: string
  updated_at: string
}
interface MenuItemAddonInsert {
  id?: string
  menu_item_id: string
  name: string
  price: number
  is_available?: boolean
  display_order?: number
  created_at?: string
  updated_at?: string
}

interface OrderRow {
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
  created_at: string
  updated_at: string
}
interface OrderInsert {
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
  created_at?: string
  updated_at?: string
}

interface OrderBatchRow {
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
interface OrderBatchInsert {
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

interface OrderItemRow {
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
interface OrderItemInsert {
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

interface OrderItemStatusHistoryRow {
  id: string
  restaurant_id: string
  order_item_id: string
  previous_status: OrderItemStatus | null
  new_status: OrderItemStatus
  changed_by: string | null
  changed_at: string
}
interface OrderItemStatusHistoryInsert {
  id?: string
  restaurant_id: string
  order_item_id: string
  previous_status?: OrderItemStatus | null
  new_status: OrderItemStatus
  changed_by?: string | null
  changed_at?: string
}

interface OrderStatusHistoryRow {
  id: string
  restaurant_id: string
  order_id: string
  previous_status: OrderStatus | null
  new_status: OrderStatus
  changed_by: string | null
  reason: string | null
  changed_at: string
}
interface OrderStatusHistoryInsert {
  id?: string
  restaurant_id: string
  order_id: string
  previous_status?: OrderStatus | null
  new_status: OrderStatus
  changed_by?: string | null
  reason?: string | null
  changed_at?: string
}

interface DiscountRow {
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
interface DiscountInsert {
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

interface InvoiceRow {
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
  payment_status: PaymentStatus
  issued_by: string | null
  created_at: string
  updated_at: string
}
interface InvoiceInsert {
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
  payment_status?: PaymentStatus
  issued_by?: string | null
  created_at?: string
  updated_at?: string
}

interface InvoiceItemRow {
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
interface InvoiceItemInsert {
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

interface PaymentRow {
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
interface PaymentInsert {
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

interface PaymentRefundRow {
  id: string
  restaurant_id: string
  payment_id: string
  amount: number
  reason: string
  refunded_by: string | null
  refunded_at: string
  created_at: string
}
interface PaymentRefundInsert {
  id?: string
  restaurant_id?: string
  payment_id: string
  amount: number
  reason: string
  refunded_by?: string | null
  refunded_at?: string
  created_at?: string
}

interface NotificationRow {
  id: string
  restaurant_id: string
  recipient_id: string | null
  recipient_role: AppRole | null
  type: NotificationType
  title: string
  body: string | null
  related_order_id: string | null
  related_table_id: string | null
  is_read: boolean
  created_at: string
}
interface NotificationInsert {
  id?: string
  restaurant_id: string
  recipient_id?: string | null
  recipient_role?: AppRole | null
  type: NotificationType
  title: string
  body?: string | null
  related_order_id?: string | null
  related_table_id?: string | null
  is_read?: boolean
  created_at?: string
}

interface InventoryIngredientRow {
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
interface InventoryIngredientInsert {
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

interface RecipeRow {
  id: string
  menu_item_id: string
  ingredient_id: string
  quantity_required: number
  created_at: string
  updated_at: string
}
interface RecipeInsert {
  id?: string
  menu_item_id: string
  ingredient_id: string
  quantity_required: number
  created_at?: string
  updated_at?: string
}

interface SupplierRow {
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
interface SupplierInsert {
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

interface PurchaseRow {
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
interface PurchaseInsert {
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

interface InventoryTransactionRow {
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
interface InventoryTransactionInsert {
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

interface ExpenseRow {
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
interface ExpenseInsert {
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

interface AuditLogRow {
  id: string
  restaurant_id: string | null
  actor_id: string | null
  action: string
  entity_type: string
  entity_id: string | null
  metadata: Json
  created_at: string
}
interface AuditLogInsert {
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

export interface Database {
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
    }
    Views: Record<string, never>
    Functions: {
      create_restaurant_and_owner: {
        Args: { p_restaurant_name: string; p_full_name: string; p_phone?: string | null }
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
    }
  }
}
