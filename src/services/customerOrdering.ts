import { supabase } from '@/integrations/supabase/client'
import type { OrderItemInput } from '@/services/orders'
import type { TableStatus, OrderStatus, CustomerOrderRequestStatus } from '@/integrations/supabase/types'
import {
  initiateGatewayPayment,
  verifyGatewayPayment,
  type InitiateGatewayPaymentResult,
  type PaymentGateway,
  type VerifyGatewayPaymentResult,
} from '@/services/paymentGateway'

export interface ResolvedTable {
  restaurant_id: string
  restaurant_name: string
  table_id: string
  table_number: string
  capacity: number
  status: TableStatus
}

export interface CustomerOrderRequestStatusResult {
  status: CustomerOrderRequestStatus
  rejection_reason: string | null
  order_id: string | null
  order_status: OrderStatus | null
  payment_token: string | null
}

export type OrderBillForPayment =
  | { status: 'AWAITING_INVOICE' }
  | {
      status: string
      invoice_id: string
      invoice_number: string
      total_amount: number
      amount_paid: number
      balance_due: number
      order_status: string
    }

export async function resolveTableByQr(tableId: string, qrToken: string): Promise<ResolvedTable> {
  const { data, error } = await supabase.rpc('resolve_table_by_qr', { p_table_id: tableId, p_qr_token: qrToken })
  if (error) throw error
  return data as unknown as ResolvedTable
}

export async function submitCustomerOrderRequest(input: {
  tableId: string
  qrToken: string
  customerName: string | null
  customerCount: number | null
  customerPhone: string | null
  items: OrderItemInput[]
}): Promise<{ request_id: string; request_token: string }> {
  const { data, error } = await supabase.rpc('submit_customer_order_request', {
    p_table_id: input.tableId,
    p_qr_token: input.qrToken,
    p_customer_name: input.customerName,
    p_customer_count: input.customerCount,
    p_items: input.items,
    p_customer_phone: input.customerPhone,
  })
  if (error) throw error
  return data as unknown as { request_id: string; request_token: string }
}

export async function getCustomerOrderRequestStatus(
  requestId: string,
  requestToken: string,
): Promise<CustomerOrderRequestStatusResult> {
  const { data, error } = await supabase.rpc('get_customer_order_request_status', {
    p_request_id: requestId,
    p_request_token: requestToken,
  })
  if (error) throw error
  return data as unknown as CustomerOrderRequestStatusResult
}

export async function getOrderBillForPayment(orderId: string, paymentToken: string): Promise<OrderBillForPayment> {
  const { data, error } = await supabase.rpc('get_order_bill_for_payment', {
    p_order_id: orderId,
    p_payment_token: paymentToken,
  })
  if (error) throw error
  return data as unknown as OrderBillForPayment
}

export async function initiateOrderGatewayPayment(input: {
  orderId: string
  paymentToken: string
  gateway: PaymentGateway
  returnUrl: string
}): Promise<InitiateGatewayPaymentResult> {
  return initiateGatewayPayment({
    domain: 'restaurant_order',
    orderId: input.orderId,
    ownershipKey: input.paymentToken,
    gateway: input.gateway,
    returnUrl: input.returnUrl,
  })
}

export async function verifyOrderGatewayPayment(input: {
  intentId: string
  gateway: PaymentGateway
  rawParams: Record<string, string>
}): Promise<VerifyGatewayPaymentResult> {
  return verifyGatewayPayment({
    domain: 'restaurant_order',
    intentId: input.intentId,
    gateway: input.gateway,
    rawParams: input.rawParams,
  })
}

export { listCategories, listMenuItemsWithOptions } from '@/services/menu'
