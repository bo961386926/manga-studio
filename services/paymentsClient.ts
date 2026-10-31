// 支付客户端：SKU/下单/查单/取消 + 管理端确认与对账。
import { apiFetch } from './storageService';

export interface SkuDTO { code: string; kind: 'credits' | 'vip'; title: string; amountCents: number; currency: string; payload: { credits?: number; days?: number }; }
export interface OrderDTO {
  orderNo: string; skuCode: string; title: string; kind: string; amountCents: number;
  currency: string; channel: string; status: string; providerRef?: string | null;
  paidAt?: string | null; createdAt: string; user_email?: string;
}
export interface CreateOrderResult { order: OrderDTO; pay: { mode: string; instructions?: string; paymentHtml?: string }; }

export const listSkus = async (): Promise<{ skus: SkuDTO[]; channels: { key: string; label: string }[] }> =>
  apiFetch('/payments/skus');

export const createOrder = async (skuCode: string, channel = 'manual'): Promise<CreateOrderResult> =>
  apiFetch('/payments/orders', {
    method: 'POST',
    body: JSON.stringify({ skuCode, channel }),
  });

export const myOrders = async (): Promise<{ orders: OrderDTO[] }> => apiFetch('/payments/orders');

export const checkOrder = async (orderNo: string): Promise<{ order: OrderDTO }> =>
  apiFetch(`/payments/orders/${encodeURIComponent(orderNo)}`);

export const resumeOrder = async (orderNo: string): Promise<{ status: 'pending' | 'paid'; pay?: { paymentHtml: string } }> =>
  apiFetch(`/payments/orders/${encodeURIComponent(orderNo)}/pay`, { method: 'POST' });

export const cancelOrder = async (orderNo: string): Promise<{ ok: boolean }> =>
  apiFetch(`/payments/orders/${orderNo}/cancel`, { method: 'POST' });

export const adminListOrders = async (status?: string): Promise<{ orders: OrderDTO[] }> =>
  apiFetch(`/admin/payments/orders${status ? `?status=${status}` : ''}`);

export const adminConfirm = async (orderNo: string, providerRef?: string): Promise<{ ok: boolean; result: any; userBalance?: number }> =>
  apiFetch(`/admin/payments/orders/${orderNo}/confirm`, {
    method: 'POST',
    body: JSON.stringify({ providerRef }),
  });

export const adminRefund = async (orderNo: string, amountCents: number): Promise<{ status: 'pending' | 'confirmed'; requestNo: string; message?: string }> =>
  apiFetch(`/admin/payments/orders/${encodeURIComponent(orderNo)}/refunds`, {
    method: 'POST',
    body: JSON.stringify({ requestNo: `RF${orderNo}`, amountCents }),
  });

export const adminReconcile = async (days = 30): Promise<{
  byDay: { day: string; channel: string; sku_code: string; orders: string; amount_cents: string }[];
  totals: { orders: string; amount_cents: string; refunded_amount_cents: string; net_amount_cents: string; vip_orders: string; credits_orders: string };
}> => apiFetch(`/admin/payments/reconcile?days=${days}`);
