// Generated from the live, linked Supabase project ("RMS", thcfhrbpktotgpnyibxa) via:
//   supabase gen types typescript --project-id thcfhrbpktotgpnyibxa > src/integrations/supabase/types.ts
// then hand-patched in two small ways — reapply both if regenerating:
//   1. The `addons` jsonb column on `order_items`/`invoice_items` is narrowed from the
//      generic `Json` the generator infers to `OrderItemAddonSnapshot[]`, since every call
//      site in this app (including raw `.select('...,addons')` queries that read the
//      `Database` type directly) treats it as that shape.
//   2. The convenience type aliases at the bottom (`AppRole`, `OrderStatus`, etc.) are
//      re-derived from `Database['public']['Enums']` so existing imports elsewhere in
//      src/ (e.g. `import type { AppRole } from '@/integrations/supabase/types'`) don't
//      need to change. These stay accurate automatically as long as enum names don't change.

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type OrderItemAddonSnapshot = {
  name: string
  price: number
}

type GeneratedDatabase = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.1"
  }
  graphql_public: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      graphql: {
        Args: {
          extensions?: Json
          operationName?: string
          query?: string
          variables?: Json
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  public: {
    Tables: {
      audit_logs: {
        Row: {
          action: string
          actor_id: string | null
          created_at: string
          entity_id: string | null
          entity_type: string
          id: string
          metadata: NonNullable<Json>
          restaurant_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          created_at?: string
          entity_id?: string | null
          entity_type: string
          id?: string
          metadata?: NonNullable<Json>
          restaurant_id?: string | null
        }
        Update: {
          action?: string
          actor_id?: string | null
          created_at?: string
          entity_id?: string | null
          entity_type?: string
          id?: string
          metadata?: NonNullable<Json>
          restaurant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "audit_logs_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "audit_logs_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      client_error_logs: {
        Row: {
          context: string
          extra: Json | null
          id: string
          message: string
          occurred_at: string
          restaurant_id: string | null
          stack: string | null
          url: string | null
          user_agent: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          context: string
          extra?: Json | null
          id?: string
          message: string
          occurred_at?: string
          restaurant_id?: string | null
          stack?: string | null
          url?: string | null
          user_agent?: string | null
          user_id?: string | null
        }
        Update: {
          context?: string
          extra?: Json | null
          id?: string
          message?: string
          occurred_at?: string
          restaurant_id?: string | null
          stack?: string | null
          url?: string | null
          user_agent?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      customer_order_requests: {
        Row: {
          created_at: string
          customer_count: number | null
          customer_name: string | null
          customer_phone: string | null
          id: string
          items: NonNullable<Json>
          order_id: string | null
          rejection_reason: string | null
          request_token: string
          restaurant_id: string
          reviewed_at: string | null
          reviewed_by: string | null
          status: Database["public"]["Enums"]["customer_order_request_status"]
          table_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          customer_count?: number | null
          customer_name?: string | null
          customer_phone?: string | null
          id?: string
          items: NonNullable<Json>
          order_id?: string | null
          rejection_reason?: string | null
          request_token?: string
          restaurant_id: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: Database["public"]["Enums"]["customer_order_request_status"]
          table_id: string
        }
        Update: {
          created_at?: string
          customer_count?: number | null
          customer_name?: string | null
          customer_phone?: string | null
          id?: string
          items?: NonNullable<Json>
          order_id?: string | null
          rejection_reason?: string | null
          request_token?: string
          restaurant_id?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: Database["public"]["Enums"]["customer_order_request_status"]
          table_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "customer_order_requests_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_order_requests_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_order_requests_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_order_requests_table_id_fkey"
            columns: ["table_id"]
            isOneToOne: false
            referencedRelation: "restaurant_tables"
            referencedColumns: ["id"]
          },
        ]
      }
      customers: {
        Row: {
          created_at: string
          email: string | null
          first_seen_at: string
          id: string
          last_visit_at: string
          name: string | null
          phone: string
          restaurant_id: string
          total_spent: number
          updated_at: string
          visit_count: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email?: string | null
          first_seen_at?: string
          id?: string
          last_visit_at?: string
          name?: string | null
          phone: string
          restaurant_id: string
          total_spent?: number
          updated_at?: string
          visit_count?: number
        }
        Update: {
          created_at?: string
          email?: string | null
          first_seen_at?: string
          id?: string
          last_visit_at?: string
          name?: string | null
          phone?: string
          restaurant_id?: string
          total_spent?: number
          updated_at?: string
          visit_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "customers_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      discounts: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          name: string
          requires_authorization: boolean
          restaurant_id: string
          type: Database["public"]["Enums"]["discount_type"]
          updated_at: string
          value: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
          requires_authorization?: boolean
          restaurant_id: string
          type: Database["public"]["Enums"]["discount_type"]
          updated_at?: string
          value: number
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          requires_authorization?: boolean
          restaurant_id?: string
          type?: Database["public"]["Enums"]["discount_type"]
          updated_at?: string
          value?: number
        }
        Relationships: [
          {
            foreignKeyName: "discounts_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      expenses: {
        Row: {
          amount: number
          category: Database["public"]["Enums"]["expense_category"]
          created_at: string
          description: string | null
          expense_date: string
          id: string
          payment_method: Database["public"]["Enums"]["payment_method"]
          receipt_url: string | null
          recorded_by: string | null
          restaurant_id: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          category: Database["public"]["Enums"]["expense_category"]
          created_at?: string
          description?: string | null
          expense_date?: string
          id?: string
          payment_method: Database["public"]["Enums"]["payment_method"]
          receipt_url?: string | null
          recorded_by?: string | null
          restaurant_id: string
          title: string
          updated_at?: string
        }
        Update: {
          amount?: number
          category?: Database["public"]["Enums"]["expense_category"]
          created_at?: string
          description?: string | null
          expense_date?: string
          id?: string
          payment_method?: Database["public"]["Enums"]["payment_method"]
          receipt_url?: string | null
          recorded_by?: string | null
          restaurant_id?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "expenses_recorded_by_fkey"
            columns: ["recorded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expenses_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      inventory_ingredients: {
        Row: {
          created_at: string
          current_stock: number
          id: string
          is_active: boolean
          low_stock_threshold: number | null
          name: string
          restaurant_id: string
          unit: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          current_stock?: number
          id?: string
          is_active?: boolean
          low_stock_threshold?: number | null
          name: string
          restaurant_id: string
          unit: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          current_stock?: number
          id?: string
          is_active?: boolean
          low_stock_threshold?: number | null
          name?: string
          restaurant_id?: string
          unit?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "inventory_ingredients_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      inventory_transactions: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          ingredient_id: string
          notes: string | null
          quantity_change: number
          reference_order_id: string | null
          reference_order_item_id: string | null
          reference_purchase_id: string | null
          restaurant_id: string
          type: Database["public"]["Enums"]["inventory_transaction_type"]
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          ingredient_id: string
          notes?: string | null
          quantity_change: number
          reference_order_id?: string | null
          reference_order_item_id?: string | null
          reference_purchase_id?: string | null
          restaurant_id: string
          type: Database["public"]["Enums"]["inventory_transaction_type"]
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          ingredient_id?: string
          notes?: string | null
          quantity_change?: number
          reference_order_id?: string | null
          reference_order_item_id?: string | null
          reference_purchase_id?: string | null
          restaurant_id?: string
          type?: Database["public"]["Enums"]["inventory_transaction_type"]
        }
        Relationships: [
          {
            foreignKeyName: "inventory_transactions_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_transactions_ingredient_id_fkey"
            columns: ["ingredient_id"]
            isOneToOne: false
            referencedRelation: "inventory_ingredients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_transactions_reference_order_id_fkey"
            columns: ["reference_order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_transactions_reference_order_item_id_fkey"
            columns: ["reference_order_item_id"]
            isOneToOne: false
            referencedRelation: "order_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_transactions_reference_purchase_id_fkey"
            columns: ["reference_purchase_id"]
            isOneToOne: false
            referencedRelation: "purchases"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_transactions_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      invoice_items: {
        Row: {
          addons: OrderItemAddonSnapshot[]
          created_at: string
          id: string
          invoice_id: string
          item_name: string
          line_total: number
          order_item_id: string | null
          quantity: number
          restaurant_id: string
          unit_price: number
          variant_name: string | null
        }
        ComputedFields: never
        Insert: {
          addons?: OrderItemAddonSnapshot[]
          created_at?: string
          id?: string
          invoice_id: string
          item_name: string
          line_total: number
          order_item_id?: string | null
          quantity: number
          restaurant_id: string
          unit_price: number
          variant_name?: string | null
        }
        Update: {
          addons?: OrderItemAddonSnapshot[]
          created_at?: string
          id?: string
          invoice_id?: string
          item_name?: string
          line_total?: number
          order_item_id?: string | null
          quantity?: number
          restaurant_id?: string
          unit_price?: number
          variant_name?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "invoice_items_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoice_items_order_item_id_fkey"
            columns: ["order_item_id"]
            isOneToOne: false
            referencedRelation: "order_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoice_items_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      invoices: {
        Row: {
          created_at: string
          customer_name_snapshot: string | null
          discount_amount: number
          hourly_charge_amount_snapshot: number | null
          hourly_occupied_hours_snapshot: number | null
          hourly_rate_snapshot: number | null
          id: string
          invoice_number: string
          issued_by: string | null
          order_id: string
          payment_status: Database["public"]["Enums"]["payment_status"]
          restaurant_id: string
          service_charge_amount: number
          service_charge_percent_snapshot: number
          subtotal: number
          table_number_snapshot: string | null
          tax_amount: number
          tax_percent_snapshot: number
          total_amount: number
          updated_at: string
          waiter_name_snapshot: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          customer_name_snapshot?: string | null
          discount_amount?: number
          hourly_charge_amount_snapshot?: number | null
          hourly_occupied_hours_snapshot?: number | null
          hourly_rate_snapshot?: number | null
          id?: string
          invoice_number: string
          issued_by?: string | null
          order_id: string
          payment_status?: Database["public"]["Enums"]["payment_status"]
          restaurant_id: string
          service_charge_amount?: number
          service_charge_percent_snapshot?: number
          subtotal: number
          table_number_snapshot?: string | null
          tax_amount?: number
          tax_percent_snapshot?: number
          total_amount: number
          updated_at?: string
          waiter_name_snapshot?: string | null
        }
        Update: {
          created_at?: string
          customer_name_snapshot?: string | null
          discount_amount?: number
          hourly_charge_amount_snapshot?: number | null
          hourly_occupied_hours_snapshot?: number | null
          hourly_rate_snapshot?: number | null
          id?: string
          invoice_number?: string
          issued_by?: string | null
          order_id?: string
          payment_status?: Database["public"]["Enums"]["payment_status"]
          restaurant_id?: string
          service_charge_amount?: number
          service_charge_percent_snapshot?: number
          subtotal?: number
          table_number_snapshot?: string | null
          tax_amount?: number
          tax_percent_snapshot?: number
          total_amount?: number
          updated_at?: string
          waiter_name_snapshot?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "invoices_issued_by_fkey"
            columns: ["issued_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: true
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      menu_categories: {
        Row: {
          created_at: string
          display_order: number
          id: string
          is_active: boolean
          name: string
          restaurant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          display_order?: number
          id?: string
          is_active?: boolean
          name: string
          restaurant_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          display_order?: number
          id?: string
          is_active?: boolean
          name?: string
          restaurant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "menu_categories_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      menu_item_addons: {
        Row: {
          created_at: string
          display_order: number
          id: string
          is_available: boolean
          menu_item_id: string
          name: string
          price: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          display_order?: number
          id?: string
          is_available?: boolean
          menu_item_id: string
          name: string
          price: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          display_order?: number
          id?: string
          is_available?: boolean
          menu_item_id?: string
          name?: string
          price?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "menu_item_addons_menu_item_id_fkey"
            columns: ["menu_item_id"]
            isOneToOne: false
            referencedRelation: "menu_items"
            referencedColumns: ["id"]
          },
        ]
      }
      menu_item_variants: {
        Row: {
          created_at: string
          display_order: number
          id: string
          is_available: boolean
          is_default: boolean
          menu_item_id: string
          name: string
          price: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          display_order?: number
          id?: string
          is_available?: boolean
          is_default?: boolean
          menu_item_id: string
          name: string
          price: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          display_order?: number
          id?: string
          is_available?: boolean
          is_default?: boolean
          menu_item_id?: string
          name?: string
          price?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "menu_item_variants_menu_item_id_fkey"
            columns: ["menu_item_id"]
            isOneToOne: false
            referencedRelation: "menu_items"
            referencedColumns: ["id"]
          },
        ]
      }
      menu_items: {
        Row: {
          base_price: number
          category_id: string
          created_at: string
          description: string | null
          id: string
          image_url: string | null
          is_archived: boolean
          is_available: boolean
          is_vegetarian: boolean
          name: string
          preparation_time_minutes: number | null
          restaurant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          base_price: number
          category_id: string
          created_at?: string
          description?: string | null
          id?: string
          image_url?: string | null
          is_archived?: boolean
          is_available?: boolean
          is_vegetarian?: boolean
          name: string
          preparation_time_minutes?: number | null
          restaurant_id: string
          updated_at?: string
        }
        Update: {
          base_price?: number
          category_id?: string
          created_at?: string
          description?: string | null
          id?: string
          image_url?: string | null
          is_archived?: boolean
          is_available?: boolean
          is_vegetarian?: boolean
          name?: string
          preparation_time_minutes?: number | null
          restaurant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "menu_items_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "menu_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "menu_items_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          body: string | null
          created_at: string
          id: string
          is_read: boolean
          recipient_id: string | null
          recipient_role: Database["public"]["Enums"]["app_role"] | null
          related_booking_id: string | null
          related_order_id: string | null
          related_table_id: string | null
          restaurant_id: string
          title: string
          type: Database["public"]["Enums"]["notification_type"]
        }
        ComputedFields: never
        Insert: {
          body?: string | null
          created_at?: string
          id?: string
          is_read?: boolean
          recipient_id?: string | null
          recipient_role?: Database["public"]["Enums"]["app_role"] | null
          related_booking_id?: string | null
          related_order_id?: string | null
          related_table_id?: string | null
          restaurant_id: string
          title: string
          type: Database["public"]["Enums"]["notification_type"]
        }
        Update: {
          body?: string | null
          created_at?: string
          id?: string
          is_read?: boolean
          recipient_id?: string | null
          recipient_role?: Database["public"]["Enums"]["app_role"] | null
          related_booking_id?: string | null
          related_order_id?: string | null
          related_table_id?: string | null
          restaurant_id?: string
          title?: string
          type?: Database["public"]["Enums"]["notification_type"]
        }
        Relationships: [
          {
            foreignKeyName: "notifications_recipient_id_fkey"
            columns: ["recipient_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_related_booking_id_fkey"
            columns: ["related_booking_id"]
            isOneToOne: false
            referencedRelation: "room_bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_related_order_id_fkey"
            columns: ["related_order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_related_table_id_fkey"
            columns: ["related_table_id"]
            isOneToOne: false
            referencedRelation: "restaurant_tables"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      order_batches: {
        Row: {
          batch_number: number
          create_idempotency_key: string | null
          created_at: string
          created_by: string | null
          id: string
          order_id: string
          restaurant_id: string
          submitted_at: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          batch_number: number
          create_idempotency_key?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          order_id: string
          restaurant_id: string
          submitted_at?: string
          updated_at?: string
        }
        Update: {
          batch_number?: number
          create_idempotency_key?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          order_id?: string
          restaurant_id?: string
          submitted_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_batches_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_batches_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_batches_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      order_item_status_history: {
        Row: {
          changed_at: string
          changed_by: string | null
          id: string
          new_status: Database["public"]["Enums"]["order_item_status"]
          order_item_id: string
          previous_status:
            | Database["public"]["Enums"]["order_item_status"]
            | null
          restaurant_id: string
        }
        ComputedFields: never
        Insert: {
          changed_at?: string
          changed_by?: string | null
          id?: string
          new_status: Database["public"]["Enums"]["order_item_status"]
          order_item_id: string
          previous_status?:
            | Database["public"]["Enums"]["order_item_status"]
            | null
          restaurant_id: string
        }
        Update: {
          changed_at?: string
          changed_by?: string | null
          id?: string
          new_status?: Database["public"]["Enums"]["order_item_status"]
          order_item_id?: string
          previous_status?:
            | Database["public"]["Enums"]["order_item_status"]
            | null
          restaurant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_item_status_history_changed_by_fkey"
            columns: ["changed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_item_status_history_order_item_id_fkey"
            columns: ["order_item_id"]
            isOneToOne: false
            referencedRelation: "order_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_item_status_history_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      order_items: {
        Row: {
          addons: OrderItemAddonSnapshot[]
          created_at: string
          id: string
          item_name: string
          menu_item_id: string | null
          order_batch_id: string
          order_id: string
          quantity: number
          restaurant_id: string
          special_instructions: string | null
          status: Database["public"]["Enums"]["order_item_status"]
          unit_price: number
          updated_at: string
          variant_id: string | null
          variant_name: string | null
        }
        ComputedFields: never
        Insert: {
          addons?: OrderItemAddonSnapshot[]
          created_at?: string
          id?: string
          item_name: string
          menu_item_id?: string | null
          order_batch_id: string
          order_id: string
          quantity: number
          restaurant_id: string
          special_instructions?: string | null
          status?: Database["public"]["Enums"]["order_item_status"]
          unit_price: number
          updated_at?: string
          variant_id?: string | null
          variant_name?: string | null
        }
        Update: {
          addons?: OrderItemAddonSnapshot[]
          created_at?: string
          id?: string
          item_name?: string
          menu_item_id?: string | null
          order_batch_id?: string
          order_id?: string
          quantity?: number
          restaurant_id?: string
          special_instructions?: string | null
          status?: Database["public"]["Enums"]["order_item_status"]
          unit_price?: number
          updated_at?: string
          variant_id?: string | null
          variant_name?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "order_items_menu_item_id_fkey"
            columns: ["menu_item_id"]
            isOneToOne: false
            referencedRelation: "menu_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_order_batch_id_fkey"
            columns: ["order_batch_id"]
            isOneToOne: false
            referencedRelation: "order_batches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "menu_item_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      order_status_history: {
        Row: {
          changed_at: string
          changed_by: string | null
          id: string
          new_status: Database["public"]["Enums"]["order_status"]
          order_id: string
          previous_status: Database["public"]["Enums"]["order_status"] | null
          reason: string | null
          restaurant_id: string
        }
        ComputedFields: never
        Insert: {
          changed_at?: string
          changed_by?: string | null
          id?: string
          new_status: Database["public"]["Enums"]["order_status"]
          order_id: string
          previous_status?: Database["public"]["Enums"]["order_status"] | null
          reason?: string | null
          restaurant_id: string
        }
        Update: {
          changed_at?: string
          changed_by?: string | null
          id?: string
          new_status?: Database["public"]["Enums"]["order_status"]
          order_id?: string
          previous_status?: Database["public"]["Enums"]["order_status"] | null
          reason?: string | null
          restaurant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_status_history_changed_by_fkey"
            columns: ["changed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_status_history_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_status_history_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      order_payment_intents: {
        Row: {
          amount: number
          created_payment_id: string | null
          failure_reason: string | null
          gateway: Database["public"]["Enums"]["payment_method"]
          gateway_transaction_id: string | null
          id: string
          initiated_at: string
          merchant_txn_id: string
          order_id: string
          restaurant_id: string
          status: Database["public"]["Enums"]["gateway_payment_intent_status"]
          verified_at: string | null
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_payment_id?: string | null
          failure_reason?: string | null
          gateway: Database["public"]["Enums"]["payment_method"]
          gateway_transaction_id?: string | null
          id?: string
          initiated_at?: string
          merchant_txn_id: string
          order_id: string
          restaurant_id: string
          status?: Database["public"]["Enums"]["gateway_payment_intent_status"]
          verified_at?: string | null
        }
        Update: {
          amount?: number
          created_payment_id?: string | null
          failure_reason?: string | null
          gateway?: Database["public"]["Enums"]["payment_method"]
          gateway_transaction_id?: string | null
          id?: string
          initiated_at?: string
          merchant_txn_id?: string
          order_id?: string
          restaurant_id?: string
          status?: Database["public"]["Enums"]["gateway_payment_intent_status"]
          verified_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "order_payment_intents_created_payment_id_fkey"
            columns: ["created_payment_id"]
            isOneToOne: false
            referencedRelation: "payments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_payment_intents_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_payment_intents_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      orders: {
        Row: {
          cancellation_reason: string | null
          closed_at: string | null
          create_idempotency_key: string | null
          created_at: string
          customer_count: number | null
          customer_id: string | null
          customer_link: string | null
          customer_name: string | null
          customer_payment_token: string | null
          discount_amount: number
          discount_id: string | null
          held_at: string | null
          held_expiry_notified: boolean
          held_note: string | null
          held_table_id: string | null
          held_until: string | null
          hourly_charge_amount: number | null
          hourly_occupied_hours: number | null
          hourly_rate: number | null
          id: string
          notes: string | null
          order_number: string
          order_status: Database["public"]["Enums"]["order_status"]
          order_type: Database["public"]["Enums"]["order_type"]
          restaurant_id: string
          service_charge: number
          subtotal: number
          table_id: string | null
          tax_amount: number
          total_amount: number
          updated_at: string
          waiter_id: string | null
          write_off_at: string | null
          write_off_by: string | null
          write_off_reason: string | null
        }
        ComputedFields: never
        Insert: {
          cancellation_reason?: string | null
          closed_at?: string | null
          create_idempotency_key?: string | null
          created_at?: string
          customer_count?: number | null
          customer_id?: string | null
          customer_link?: string | null
          customer_name?: string | null
          customer_payment_token?: string | null
          discount_amount?: number
          discount_id?: string | null
          held_at?: string | null
          held_expiry_notified?: boolean
          held_note?: string | null
          held_table_id?: string | null
          held_until?: string | null
          hourly_charge_amount?: number | null
          hourly_occupied_hours?: number | null
          hourly_rate?: number | null
          id?: string
          notes?: string | null
          order_number: string
          order_status?: Database["public"]["Enums"]["order_status"]
          order_type?: Database["public"]["Enums"]["order_type"]
          restaurant_id: string
          service_charge?: number
          subtotal?: number
          table_id?: string | null
          tax_amount?: number
          total_amount?: number
          updated_at?: string
          waiter_id?: string | null
          write_off_at?: string | null
          write_off_by?: string | null
          write_off_reason?: string | null
        }
        Update: {
          cancellation_reason?: string | null
          closed_at?: string | null
          create_idempotency_key?: string | null
          created_at?: string
          customer_count?: number | null
          customer_id?: string | null
          customer_link?: string | null
          customer_name?: string | null
          customer_payment_token?: string | null
          discount_amount?: number
          discount_id?: string | null
          held_at?: string | null
          held_expiry_notified?: boolean
          held_note?: string | null
          held_table_id?: string | null
          held_until?: string | null
          hourly_charge_amount?: number | null
          hourly_occupied_hours?: number | null
          hourly_rate?: number | null
          id?: string
          notes?: string | null
          order_number?: string
          order_status?: Database["public"]["Enums"]["order_status"]
          order_type?: Database["public"]["Enums"]["order_type"]
          restaurant_id?: string
          service_charge?: number
          subtotal?: number
          table_id?: string | null
          tax_amount?: number
          total_amount?: number
          updated_at?: string
          waiter_id?: string | null
          write_off_at?: string | null
          write_off_by?: string | null
          write_off_reason?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "orders_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_discount_id_fkey"
            columns: ["discount_id"]
            isOneToOne: false
            referencedRelation: "discounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_held_table_id_fkey"
            columns: ["held_table_id"]
            isOneToOne: false
            referencedRelation: "restaurant_tables"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_table_id_fkey"
            columns: ["table_id"]
            isOneToOne: false
            referencedRelation: "restaurant_tables"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_waiter_id_fkey"
            columns: ["waiter_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_write_off_by_fkey"
            columns: ["write_off_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_refunds: {
        Row: {
          amount: number
          created_at: string
          id: string
          payment_id: string
          reason: string
          refunded_at: string
          refunded_by: string | null
          restaurant_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          id?: string
          payment_id: string
          reason: string
          refunded_at?: string
          refunded_by?: string | null
          restaurant_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          id?: string
          payment_id?: string
          reason?: string
          refunded_at?: string
          refunded_by?: string | null
          restaurant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "payment_refunds_payment_id_fkey"
            columns: ["payment_id"]
            isOneToOne: false
            referencedRelation: "payments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_refunds_refunded_by_fkey"
            columns: ["refunded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_refunds_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      payments: {
        Row: {
          amount: number
          create_idempotency_key: string | null
          created_at: string
          gateway_transaction_id: string | null
          id: string
          invoice_id: string
          method: Database["public"]["Enums"]["payment_method"]
          notes: string | null
          paid_at: string
          received_by: string | null
          reference_number: string | null
          restaurant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          create_idempotency_key?: string | null
          created_at?: string
          gateway_transaction_id?: string | null
          id?: string
          invoice_id: string
          method: Database["public"]["Enums"]["payment_method"]
          notes?: string | null
          paid_at?: string
          received_by?: string | null
          reference_number?: string | null
          restaurant_id: string
          updated_at?: string
        }
        Update: {
          amount?: number
          create_idempotency_key?: string | null
          created_at?: string
          gateway_transaction_id?: string | null
          id?: string
          invoice_id?: string
          method?: Database["public"]["Enums"]["payment_method"]
          notes?: string | null
          paid_at?: string
          received_by?: string | null
          reference_number?: string | null
          restaurant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "payments_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_received_by_fkey"
            columns: ["received_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          email: string
          full_name: string
          id: string
          is_active: boolean
          phone: string | null
          restaurant_id: string | null
          role: Database["public"]["Enums"]["app_role"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          created_at?: string
          email: string
          full_name: string
          id: string
          is_active?: boolean
          phone?: string | null
          restaurant_id?: string | null
          role: Database["public"]["Enums"]["app_role"]
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          email?: string
          full_name?: string
          id?: string
          is_active?: boolean
          phone?: string | null
          restaurant_id?: string | null
          role?: Database["public"]["Enums"]["app_role"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "profiles_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      purchases: {
        Row: {
          created_at: string
          id: string
          ingredient_id: string
          invoice_reference: string | null
          purchase_date: string
          quantity: number
          recorded_by: string | null
          restaurant_id: string
          supplier_id: string | null
          total_cost: number
          unit_cost: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          ingredient_id: string
          invoice_reference?: string | null
          purchase_date?: string
          quantity: number
          recorded_by?: string | null
          restaurant_id: string
          supplier_id?: string | null
          total_cost: number
          unit_cost: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          ingredient_id?: string
          invoice_reference?: string | null
          purchase_date?: string
          quantity?: number
          recorded_by?: string | null
          restaurant_id?: string
          supplier_id?: string | null
          total_cost?: number
          unit_cost?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "purchases_ingredient_id_fkey"
            columns: ["ingredient_id"]
            isOneToOne: false
            referencedRelation: "inventory_ingredients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchases_recorded_by_fkey"
            columns: ["recorded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchases_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchases_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      recipes: {
        Row: {
          created_at: string
          id: string
          ingredient_id: string
          menu_item_id: string
          quantity_required: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          ingredient_id: string
          menu_item_id: string
          quantity_required: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          ingredient_id?: string
          menu_item_id?: string
          quantity_required?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "recipes_ingredient_id_fkey"
            columns: ["ingredient_id"]
            isOneToOne: false
            referencedRelation: "inventory_ingredients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recipes_menu_item_id_fkey"
            columns: ["menu_item_id"]
            isOneToOne: false
            referencedRelation: "menu_items"
            referencedColumns: ["id"]
          },
        ]
      }
      restaurant_settings: {
        Row: {
          created_at: string
          currency_code: string
          hotel_module_enabled: boolean
          hourly_table_charge_enabled: boolean
          id: string
          invoice_prefix: string
          low_stock_notifications_enabled: boolean
          next_invoice_sequence: number
          next_order_sequence: number
          restaurant_id: string
          restaurant_module_enabled: boolean
          service_charge_percent: number
          tax_percent: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          currency_code?: string
          hotel_module_enabled?: boolean
          hourly_table_charge_enabled?: boolean
          id?: string
          invoice_prefix?: string
          low_stock_notifications_enabled?: boolean
          next_invoice_sequence?: number
          next_order_sequence?: number
          restaurant_id: string
          restaurant_module_enabled?: boolean
          service_charge_percent?: number
          tax_percent?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          currency_code?: string
          hotel_module_enabled?: boolean
          hourly_table_charge_enabled?: boolean
          id?: string
          invoice_prefix?: string
          low_stock_notifications_enabled?: boolean
          next_invoice_sequence?: number
          next_order_sequence?: number
          restaurant_id?: string
          restaurant_module_enabled?: boolean
          service_charge_percent?: number
          tax_percent?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "restaurant_settings_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: true
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      restaurant_tables: {
        Row: {
          capacity: number
          created_at: string
          current_customer_count: number | null
          id: string
          is_archived: boolean
          location: string | null
          occupied_at: string | null
          qr_token: string
          reserved_until: string | null
          restaurant_id: string
          status: Database["public"]["Enums"]["table_status"]
          table_number: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          capacity: number
          created_at?: string
          current_customer_count?: number | null
          id?: string
          is_archived?: boolean
          location?: string | null
          occupied_at?: string | null
          qr_token?: string
          reserved_until?: string | null
          restaurant_id: string
          status?: Database["public"]["Enums"]["table_status"]
          table_number: string
          updated_at?: string
        }
        Update: {
          capacity?: number
          created_at?: string
          current_customer_count?: number | null
          id?: string
          is_archived?: boolean
          location?: string | null
          occupied_at?: string | null
          qr_token?: string
          reserved_until?: string | null
          restaurant_id?: string
          status?: Database["public"]["Enums"]["table_status"]
          table_number?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "restaurant_tables_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      restaurants: {
        Row: {
          address: string | null
          created_at: string
          email: string | null
          hours_text: string | null
          id: string
          is_active: boolean
          legal_name: string | null
          logo_url: string | null
          name: string
          phone: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          created_at?: string
          email?: string | null
          hours_text?: string | null
          id?: string
          is_active?: boolean
          legal_name?: string | null
          logo_url?: string | null
          name: string
          phone?: string | null
          updated_at?: string
        }
        Update: {
          address?: string | null
          created_at?: string
          email?: string | null
          hours_text?: string | null
          id?: string
          is_active?: boolean
          legal_name?: string | null
          logo_url?: string | null
          name?: string
          phone?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      room_booking_payment_intents: {
        Row: {
          amount: number
          booking_id: string
          created_booking_payment_id: string | null
          failure_reason: string | null
          gateway: Database["public"]["Enums"]["payment_method"]
          gateway_transaction_id: string | null
          id: string
          initiated_at: string
          merchant_txn_id: string
          restaurant_id: string
          status: Database["public"]["Enums"]["gateway_payment_intent_status"]
          verified_at: string | null
        }
        ComputedFields: never
        Insert: {
          amount: number
          booking_id: string
          created_booking_payment_id?: string | null
          failure_reason?: string | null
          gateway: Database["public"]["Enums"]["payment_method"]
          gateway_transaction_id?: string | null
          id?: string
          initiated_at?: string
          merchant_txn_id: string
          restaurant_id: string
          status?: Database["public"]["Enums"]["gateway_payment_intent_status"]
          verified_at?: string | null
        }
        Update: {
          amount?: number
          booking_id?: string
          created_booking_payment_id?: string | null
          failure_reason?: string | null
          gateway?: Database["public"]["Enums"]["payment_method"]
          gateway_transaction_id?: string | null
          id?: string
          initiated_at?: string
          merchant_txn_id?: string
          restaurant_id?: string
          status?: Database["public"]["Enums"]["gateway_payment_intent_status"]
          verified_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "room_booking_payment_intents_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "room_bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "room_booking_payment_intents_created_booking_payment_id_fkey"
            columns: ["created_booking_payment_id"]
            isOneToOne: false
            referencedRelation: "room_booking_payments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "room_booking_payment_intents_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      room_booking_payments: {
        Row: {
          amount: number
          booking_id: string
          create_idempotency_key: string | null
          gateway_transaction_id: string | null
          id: string
          method: Database["public"]["Enums"]["payment_method"]
          notes: string | null
          paid_at: string
          received_by: string | null
          reference_number: string | null
          restaurant_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          booking_id: string
          create_idempotency_key?: string | null
          gateway_transaction_id?: string | null
          id?: string
          method: Database["public"]["Enums"]["payment_method"]
          notes?: string | null
          paid_at?: string
          received_by?: string | null
          reference_number?: string | null
          restaurant_id: string
        }
        Update: {
          amount?: number
          booking_id?: string
          create_idempotency_key?: string | null
          gateway_transaction_id?: string | null
          id?: string
          method?: Database["public"]["Enums"]["payment_method"]
          notes?: string | null
          paid_at?: string
          received_by?: string | null
          reference_number?: string | null
          restaurant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "room_booking_payments_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "room_bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "room_booking_payments_received_by_fkey"
            columns: ["received_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "room_booking_payments_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      room_bookings: {
        Row: {
          booking_reference: string
          cancellation_reason: string | null
          cancelled_at: string | null
          check_in: string
          check_out: string
          confirmed_by: string | null
          created_at: string
          customer_id: string | null
          discount_amount: number
          guest_email: string | null
          guest_name: string
          guest_phone: string
          id: string
          nightly_rate_snapshot: number
          nights: number | null
          num_guests: number
          payment_status: Database["public"]["Enums"]["payment_status"]
          restaurant_id: string
          room_id: string
          source: string
          special_requests: string | null
          status: Database["public"]["Enums"]["booking_status"]
          subtotal: number
          tax_amount: number
          tax_percent_snapshot: number
          total_amount: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          booking_reference?: string
          cancellation_reason?: string | null
          cancelled_at?: string | null
          check_in: string
          check_out: string
          confirmed_by?: string | null
          created_at?: string
          customer_id?: string | null
          discount_amount?: number
          guest_email?: string | null
          guest_name: string
          guest_phone: string
          id?: string
          nightly_rate_snapshot: number
          nights?: never
          num_guests: number
          payment_status?: Database["public"]["Enums"]["payment_status"]
          restaurant_id: string
          room_id: string
          source?: string
          special_requests?: string | null
          status?: Database["public"]["Enums"]["booking_status"]
          subtotal: number
          tax_amount?: number
          tax_percent_snapshot?: number
          total_amount: number
          updated_at?: string
        }
        Update: {
          booking_reference?: string
          cancellation_reason?: string | null
          cancelled_at?: string | null
          check_in?: string
          check_out?: string
          confirmed_by?: string | null
          created_at?: string
          customer_id?: string | null
          discount_amount?: number
          guest_email?: string | null
          guest_name?: string
          guest_phone?: string
          id?: string
          nightly_rate_snapshot?: number
          nights?: never
          num_guests?: number
          payment_status?: Database["public"]["Enums"]["payment_status"]
          restaurant_id?: string
          room_id?: string
          source?: string
          special_requests?: string | null
          status?: Database["public"]["Enums"]["booking_status"]
          subtotal?: number
          tax_amount?: number
          tax_percent_snapshot?: number
          total_amount?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "room_bookings_confirmed_by_fkey"
            columns: ["confirmed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "room_bookings_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "room_bookings_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "room_bookings_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "rooms"
            referencedColumns: ["id"]
          },
        ]
      }
      rooms: {
        Row: {
          created_at: string
          description: string | null
          id: string
          image_url: string | null
          is_active: boolean
          max_guests: number
          name: string
          nightly_rate: number
          restaurant_id: string
          room_type: Database["public"]["Enums"]["room_type"]
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          image_url?: string | null
          is_active?: boolean
          max_guests?: number
          name: string
          nightly_rate: number
          restaurant_id: string
          room_type: Database["public"]["Enums"]["room_type"]
          sort_order?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          image_url?: string | null
          is_active?: boolean
          max_guests?: number
          name?: string
          nightly_rate?: number
          restaurant_id?: string
          room_type?: Database["public"]["Enums"]["room_type"]
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "rooms_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      rpc_rate_limits: {
        Row: {
          bucket: string
          call_count: number
          rate_key: string
          window_start: string
        }
        ComputedFields: never
        Insert: {
          bucket: string
          call_count?: number
          rate_key: string
          window_start: string
        }
        Update: {
          bucket?: string
          call_count?: number
          rate_key?: string
          window_start?: string
        }
        Relationships: []
      }
      signup_codes: {
        Row: {
          code: string
          created_at: string
          id: string
          is_active: boolean
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          id?: string
          is_active?: boolean
        }
        Update: {
          code?: string
          created_at?: string
          id?: string
          is_active?: boolean
        }
        Relationships: []
      }
      suppliers: {
        Row: {
          address: string | null
          contact_person: string | null
          created_at: string
          email: string | null
          id: string
          is_active: boolean
          name: string
          phone: string | null
          restaurant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          contact_person?: string | null
          created_at?: string
          email?: string | null
          id?: string
          is_active?: boolean
          name: string
          phone?: string | null
          restaurant_id: string
          updated_at?: string
        }
        Update: {
          address?: string | null
          contact_person?: string | null
          created_at?: string
          email?: string | null
          id?: string
          is_active?: boolean
          name?: string
          phone?: string | null
          restaurant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "suppliers_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      table_hourly_rates: {
        Row: {
          created_at: string
          id: string
          rate: number
          restaurant_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          rate: number
          restaurant_id: string
        }
        Update: {
          created_at?: string
          id?: string
          rate?: number
          restaurant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "table_hourly_rates_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      add_customer_spend: {
        Args: { p_amount: number; p_customer_id: string }
        Returns: undefined
      }
      add_order_batch: {
        Args: { p_idempotency_key?: string; p_items: Json; p_order_id: string }
        Returns: string
      }
      apply_order_discount: {
        Args: { p_discount_id: string; p_order_id: string }
        Returns: undefined
      }
      apply_table_hourly_charge: {
        Args: { p_hourly_rate: number; p_order_id: string }
        Returns: undefined
      }
      approve_customer_order_request: {
        Args: { p_request_id: string }
        Returns: string
      }
      cancel_room_booking: {
        Args: { p_booking_id: string; p_reason?: string }
        Returns: undefined
      }
      check_in_room_booking: {
        Args: { p_booking_id: string }
        Returns: undefined
      }
      check_out_room_booking: {
        Args: { p_booking_id: string }
        Returns: undefined
      }
      check_room_availability: {
        Args: { p_check_in: string; p_check_out: string; p_room_id: string }
        Returns: boolean
      }
      close_table:
        | { Args: { p_table_id: string }; Returns: undefined }
        | {
            Args: { restaurant_id: string; table_id: number }
            Returns: undefined
          }
      confirm_room_booking: {
        Args: { p_booking_id: string }
        Returns: undefined
      }
      create_gateway_payment_intent: {
        Args: {
          p_amount?: number
          p_booking_id?: string
          p_domain: string
          p_gateway: Database["public"]["Enums"]["payment_method"]
          p_order_id?: string
          p_ownership_key: string
        }
        Returns: Json
      }
      create_order_with_items: {
        Args: {
          p_customer_count: number
          p_customer_name: string
          p_idempotency_key?: string
          p_items: Json
          p_notes?: string
          p_order_type: Database["public"]["Enums"]["order_type"]
          p_table_id: string
        }
        Returns: string
      }
      create_restaurant_and_admin: {
        Args: {
          p_full_name: string
          p_phone?: string
          p_restaurant_name: string
          p_signup_code: string
        }
        Returns: string
      }
      create_room_booking: {
        Args: {
          p_check_in: string
          p_check_out: string
          p_guest_email: string
          p_guest_name: string
          p_guest_phone: string
          p_num_guests: number
          p_room_id: string
          p_special_requests?: string
        }
        Returns: Json
      }
      current_restaurant_id: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      current_role: {
        Args: Record<PropertyKey, never>
        Returns: Database["public"]["Enums"]["app_role"]
      }
      deduct_inventory_for_order: {
        Args: { p_order_id: string }
        Returns: undefined
      }
      enforce_rate_limit: {
        Args: {
          p_bucket: string
          p_key: string
          p_max_calls: number
          p_window_seconds: number
        }
        Returns: undefined
      }
      force_close_order: {
        Args: { p_order_id: string; p_reason: string }
        Returns: undefined
      }
      generate_invoice: { Args: { p_order_id: string }; Returns: string }
      get_customer_order_request_status: {
        Args: { p_request_id: string; p_request_token: string }
        Returns: Json
      }
      get_order_bill_for_payment: {
        Args: { p_order_id: string; p_payment_token: string }
        Returns: Json
      }
      get_public_hotel_info: { Args: Record<PropertyKey, never>; Returns: Json }
      get_public_menu: { Args: { p_restaurant_id: string }; Returns: Json }
      get_room_booking_status: {
        Args: { p_booking_reference: string; p_guest_phone: string }
        Returns: Json
      }
      hold_order_and_release_table: {
        Args: { p_minutes?: number; p_note?: string; p_order_id: string }
        Returns: undefined
      }
      insert_priced_order_items: {
        Args: {
          p_items: Json
          p_order_batch_id: string
          p_order_id: string
          p_restaurant_id: string
        }
        Returns: undefined
      }
      is_active_staff: {
        Args: {
          p_restaurant_id: string
          p_roles?: Database["public"]["Enums"]["app_role"][]
        }
        Returns: boolean
      }
      link_order_to_customer: {
        Args: {
          p_customer_name?: string
          p_customer_phone: string
          p_order_id: string
        }
        Returns: string
      }
      log_client_error: {
        Args: {
          p_context: string
          p_extra?: Json
          p_message: string
          p_stack?: string
          p_url?: string
          p_user_agent?: string
        }
        Returns: undefined
      }
      merge_tables: {
        Args: { p_primary_order_id: string; p_secondary_order_id: string }
        Returns: undefined
      }
      notify_expired_holds: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      process_refund: {
        Args: { p_amount: number; p_payment_id: string; p_reason: string }
        Returns: string
      }
      recompute_order_status: {
        Args: { p_order_id: string }
        Returns: undefined
      }
      recompute_order_totals: {
        Args: { p_order_id: string }
        Returns: undefined
      }
      record_payment: {
        Args: {
          p_amount: number
          p_idempotency_key?: string
          p_invoice_id: string
          p_method: Database["public"]["Enums"]["payment_method"]
          p_notes?: string
          p_reference_number?: string
        }
        Returns: string
      }
      record_purchase: {
        Args: {
          p_ingredient_id: string
          p_invoice_reference?: string
          p_purchase_date: string
          p_quantity: number
          p_supplier_id: string
          p_unit_cost: number
        }
        Returns: string
      }
      record_room_booking_payment: {
        Args: {
          p_amount: number
          p_booking_id: string
          p_idempotency_key?: string
          p_method: Database["public"]["Enums"]["payment_method"]
          p_notes?: string
          p_reference_number?: string
        }
        Returns: string
      }
      regenerate_table_qr_token: {
        Args: { p_table_id: string }
        Returns: string
      }
      reject_customer_order_request: {
        Args: { p_reason: string; p_request_id: string }
        Returns: undefined
      }
      remove_table_hourly_charge: {
        Args: { p_order_id: string }
        Returns: undefined
      }
      request_bill: { Args: { p_order_id: string }; Returns: undefined }
      resolve_table_by_qr: {
        Args: { p_qr_token: string; p_table_id: string }
        Returns: Json
      }
      resume_held_order: {
        Args: {
          p_customer_count?: number
          p_order_id: string
          p_table_id: string
        }
        Returns: undefined
      }
      submit_customer_order_request: {
        Args: {
          p_customer_count: number
          p_customer_name: string
          p_customer_phone?: string
          p_items: Json
          p_qr_token: string
          p_table_id: string
        }
        Returns: Json
      }
      transfer_order_table: {
        Args: {
          p_customer_count?: number
          p_order_id: string
          p_to_table_id: string
        }
        Returns: undefined
      }
      update_order_item_status: {
        Args: {
          p_new_status: Database["public"]["Enums"]["order_item_status"]
          p_order_item_id: string
        }
        Returns: undefined
      }
      upsert_customer_visit: {
        Args: { p_name?: string; p_phone: string; p_restaurant_id: string }
        Returns: string
      }
      verify_and_record_gateway_payment: {
        Args: {
          p_domain: string
          p_failure_reason?: string
          p_gateway_status: string
          p_gateway_transaction_id?: string
          p_intent_id: string
        }
        Returns: Json
      }
      write_audit_log: {
        Args: {
          p_action: string
          p_actor_id: string
          p_entity_id: string
          p_entity_type: string
          p_metadata?: Json
          p_restaurant_id: string
        }
        Returns: undefined
      }
    }
    Enums: {
      app_role:
        | "OWNER"
        | "ADMIN"
        | "SERVICE"
        | "CHEF"
        | "RESTRODESK"
        | "HOTELDESK"
      booking_status:
        | "PENDING"
        | "CONFIRMED"
        | "CHECKED_IN"
        | "CHECKED_OUT"
        | "CANCELLED"
      customer_order_request_status: "PENDING" | "APPROVED" | "REJECTED"
      discount_type: "PERCENTAGE" | "FIXED_AMOUNT"
      expense_category:
        | "RENT"
        | "ELECTRICITY"
        | "WATER"
        | "SALARY"
        | "RAW_MATERIALS"
        | "MAINTENANCE"
        | "MARKETING"
        | "OTHER"
      gateway_payment_intent_status:
        | "INITIATED"
        | "VERIFIED"
        | "FAILED"
        | "EXPIRED"
      inventory_transaction_type:
        | "PURCHASE"
        | "CONSUMPTION"
        | "ADJUSTMENT"
        | "WASTE"
      notification_type:
        | "NEW_ORDER"
        | "ORDER_READY"
        | "BILL_REQUESTED"
        | "LOW_STOCK"
        | "PAYMENT_RECORDED"
        | "GENERAL"
        | "CUSTOMER_ORDER_REQUEST"
        | "ORDER_SERVED"
        | "NEW_BOOKING"
        | "HOLD_EXPIRED"
      order_item_status:
        | "NEW"
        | "ACCEPTED"
        | "PREPARING"
        | "READY"
        | "SERVED"
        | "CANCELLED"
      order_status:
        | "OPEN"
        | "IN_PROGRESS"
        | "READY"
        | "SERVED"
        | "BILL_REQUESTED"
        | "COMPLETED"
        | "CANCELLED"
        | "WRITTEN_OFF"
      order_type: "DINE_IN" | "TAKEAWAY" | "DELIVERY"
      payment_method:
        | "CASH"
        | "CARD"
        | "ESEWA"
        | "KHALTI"
        | "BANK_TRANSFER"
        | "OTHER"
      payment_status: "UNPAID" | "PARTIALLY_PAID" | "PAID" | "REFUNDED"
      room_type: "ROOM_WITH_KITCHEN" | "ROOM_ONLY"
      table_status:
        | "AVAILABLE"
        | "OCCUPIED"
        | "RESERVED"
        | "BILL_REQUESTED"
        | "CLEANING"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

// The generator infers every optional RPC arg as `T | undefined` (never `| null`), because
// it only has the SQL parameter's declared type to go on, not whether callers may pass an
// explicit `null` for an omitted value — which every RPC in this app's service layer does
// (e.g. `p_notes: input.notes ?? null`). Widen every function's Args the same way the old
// hand-written version of this file did explicitly, so that pattern keeps type-checking.
type AllowNull<T> = { [K in keyof T]: T[K] | null }

export type Database = Omit<GeneratedDatabase, 'public'> & {
  public: Omit<GeneratedDatabase['public'], 'Functions'> & {
    Functions: {
      [F in keyof GeneratedDatabase['public']['Functions']]: Omit<
        GeneratedDatabase['public']['Functions'][F],
        'Args'
      > & { Args: AllowNull<GeneratedDatabase['public']['Functions'][F]['Args']> }
    }
  }
}

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      app_role: [
        "OWNER",
        "ADMIN",
        "SERVICE",
        "CHEF",
        "RESTRODESK",
        "HOTELDESK",
      ],
      booking_status: [
        "PENDING",
        "CONFIRMED",
        "CHECKED_IN",
        "CHECKED_OUT",
        "CANCELLED",
      ],
      customer_order_request_status: ["PENDING", "APPROVED", "REJECTED"],
      discount_type: ["PERCENTAGE", "FIXED_AMOUNT"],
      expense_category: [
        "RENT",
        "ELECTRICITY",
        "WATER",
        "SALARY",
        "RAW_MATERIALS",
        "MAINTENANCE",
        "MARKETING",
        "OTHER",
      ],
      gateway_payment_intent_status: [
        "INITIATED",
        "VERIFIED",
        "FAILED",
        "EXPIRED",
      ],
      inventory_transaction_type: [
        "PURCHASE",
        "CONSUMPTION",
        "ADJUSTMENT",
        "WASTE",
      ],
      notification_type: [
        "NEW_ORDER",
        "ORDER_READY",
        "BILL_REQUESTED",
        "LOW_STOCK",
        "PAYMENT_RECORDED",
        "GENERAL",
        "CUSTOMER_ORDER_REQUEST",
        "ORDER_SERVED",
        "NEW_BOOKING",
        "HOLD_EXPIRED",
      ],
      order_item_status: [
        "NEW",
        "ACCEPTED",
        "PREPARING",
        "READY",
        "SERVED",
        "CANCELLED",
      ],
      order_status: [
        "OPEN",
        "IN_PROGRESS",
        "READY",
        "SERVED",
        "BILL_REQUESTED",
        "COMPLETED",
        "CANCELLED",
        "WRITTEN_OFF",
      ],
      order_type: ["DINE_IN", "TAKEAWAY", "DELIVERY"],
      payment_method: [
        "CASH",
        "CARD",
        "ESEWA",
        "KHALTI",
        "BANK_TRANSFER",
        "OTHER",
      ],
      payment_status: ["UNPAID", "PARTIALLY_PAID", "PAID", "REFUNDED"],
      room_type: ["ROOM_WITH_KITCHEN", "ROOM_ONLY"],
      table_status: [
        "AVAILABLE",
        "OCCUPIED",
        "RESERVED",
        "BILL_REQUESTED",
        "CLEANING",
      ],
    },
  },
} as const

// ---------------------------------------------------------------------------
// Convenience aliases, re-derived from the Enums above so existing imports
// throughout src/ keep working without reaching through Database['public']['Enums'].
// ---------------------------------------------------------------------------

// OWNER is retired (merged into ADMIN in migration 0025) and never assigned anymore,
// but the enum value still exists in the live DB, so it stays here to keep this exhaustive.
export type AppRole = Database['public']['Enums']['app_role']
export type OrderType = Database['public']['Enums']['order_type']
export type OrderStatus = Database['public']['Enums']['order_status']
export type OrderItemStatus = Database['public']['Enums']['order_item_status']
export type TableStatus = Database['public']['Enums']['table_status']
export type PaymentMethod = Database['public']['Enums']['payment_method']
export type PaymentStatus = Database['public']['Enums']['payment_status']
export type DiscountType = Database['public']['Enums']['discount_type']
export type InventoryTransactionType = Database['public']['Enums']['inventory_transaction_type']
export type ExpenseCategory = Database['public']['Enums']['expense_category']
export type NotificationType = Database['public']['Enums']['notification_type']
export type CustomerOrderRequestStatus = Database['public']['Enums']['customer_order_request_status']
export type RoomType = Database['public']['Enums']['room_type']
export type BookingStatus = Database['public']['Enums']['booking_status']
