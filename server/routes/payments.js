// 支付订单路由：用户下单/查单/取消 + 管理员确认/对账。
import { Router } from 'express';
import { requireUser, requireAdmin, adminLimiter, csrfProtection, wrap } from '../auth/middleware.js';
import { PolicyError } from '../model-gateway/policy.js';
import {
  createOrder, getUserOrders, getOrderByNo, cancelOrder, confirmOrder, listOrders, reconcileSummary, listChannels, getChannel,
} from '../payments/index.js';
import { SKUS } from '../payments/skus.js';
import { getBalance } from '../credits.js';
import { loadAlipayConfig, createAlipaySdk, createTradeOperations } from '../payments/alipay-gateway.js';
import { validateTradeQuery, resumeTradeDecision } from '../payments/alipay-contract.js';
import { refundAlipayOrder } from '../payments/alipay-refunds.js';
import { pool } from '../db.js';

const errStatus = (e) => (['UNKNOWN_SKU', 'UNKNOWN_CHANNEL', 'NOT_CANCELLABLE', 'NOT_CONFIRMABLE', 'CHANNEL_NOT_CONFIGURED', 'PAYMENT_PENDING'].includes(e?.code) ? 422 : 502);
const sendErr = (res, e) => {
  if (e instanceof PolicyError || e?.code) {
    if (errStatus(e) >= 500) console.error('[payments] server error:', e);
    return res.status(errStatus(e)).json({ error: e.message, code: e.code });
  }
  throw e;
};

// ---------- 用户端 ----------
export const paymentsRouter = Router();
paymentsRouter.use(wrap(requireUser), wrap(csrfProtection));

paymentsRouter.get('/skus', (req, res) => {
  res.json({
    skus: Object.entries(SKUS).map(([code, s]) => ({ code, ...s })),
    channels: listChannels().filter((c) => c.key === 'manual' || (c.key === 'alipay_web' && ['sandbox', 'production'].includes(process.env.ALIPAY_MODE))),
  });
});

paymentsRouter.post(
  '/orders',
  wrap(async (req, res) => {
    try {
      const { skuCode, channel = 'manual' } = req.body || {};
      const { order, pay } = await createOrder({ userId: req.user.user_id, skuCode, channel });
      res.status(201).json({ order: { orderNo: order.order_no, title: order.title, kind: order.kind, amountCents: order.amount_cents, status: order.status, createdAt: order.created_at }, pay });
    } catch (e) { sendErr(res, e); }
  })
);

paymentsRouter.get(
  '/orders',
  wrap(async (req, res) => {
    const rows = await getUserOrders({ userId: req.user.user_id });
    res.json({ orders: rows.map((o) => ({ orderNo: o.order_no, skuCode: o.sku_code, title: o.title, kind: o.kind, amountCents: o.amount_cents, currency: o.currency, channel: o.channel, status: o.status, providerRef: o.provider_ref, paidAt: o.paid_at, createdAt: o.created_at })) });
  })
);

paymentsRouter.get(
  '/orders/:orderNo',
  wrap(async (req, res) => {
    let order = await getOrderByNo(req.params.orderNo);
    if (!order || order.user_id !== req.user.user_id) return res.status(404).json({ error: '订单不存在' });
    if (order.channel === 'alipay_web' && order.status === 'pending') {
      try {
        const queryResult = await createTradeOperations(createAlipaySdk(loadAlipayConfig())).query(order.order_no);
        if (validateTradeQuery(queryResult, order)) {
          const settled = await confirmOrder({ orderNo: order.order_no, providerRef: queryResult.trade_no, queryResult });
          order = settled.order;
        }
      } catch {
        // A failed query is not proof of payment; leave the order pending for retry.
      }
    }
    res.json({ order: { orderNo: order.order_no, status: order.status, kind: order.kind, amountCents: order.amount_cents, title: order.title } });
  })
);

paymentsRouter.post(
  '/orders/:orderNo/pay',
  wrap(async (req, res) => {
    const order = await getOrderByNo(req.params.orderNo);
    if (!order || order.user_id !== req.user.user_id) return res.status(404).json({ error: '订单不存在' });
    if (order.channel !== 'alipay_web' || order.status !== 'pending') return res.status(422).json({ error: '该订单不能继续支付' });
    try {
      const prepared = getChannel('alipay_web').prepare();
      const result = await createTradeOperations(prepared.sdk).query(order.order_no);
      const decision = resumeTradeDecision(result, order);
      if (decision === 'paid') {
        await confirmOrder({ orderNo: order.order_no, providerRef: result.trade_no, queryResult: result });
        return res.json({ status: 'paid' });
      }
      if (decision !== 'resume') return res.status(409).json({ error: '支付状态暂不明确，请稍后查询，避免重复付款' });
      const latest = await getOrderByNo(order.order_no);
      if (!latest || latest.status !== 'pending') return res.status(409).json({ error: '订单状态已变更，请刷新订单' });
      return res.json({ status: 'pending', pay: getChannel('alipay_web').createPayment({ order: latest, prepared }) });
    } catch {
      return res.status(503).json({ error: '无法确认支付状态，请稍后重试' });
    }
  })
);

paymentsRouter.post(
  '/orders/:orderNo/cancel',
  wrap(async (req, res) => {
    try {
      await cancelOrder({ userId: req.user.user_id, orderNo: req.params.orderNo });
      res.json({ ok: true });
    } catch (e) { sendErr(res, e); }
  })
);

// ---------- 管理端（/api/admin/payments/*）----------
export const adminPaymentsRouter = Router();
adminPaymentsRouter.use(wrap(requireUser), wrap(requireAdmin), wrap(csrfProtection), adminLimiter);

adminPaymentsRouter.get(
  '/orders',
  wrap(async (req, res) => {
    const status = ['pending', 'paid', 'cancelled', 'expired', 'refunded'].includes(req.query.status) ? req.query.status : undefined;
    const orders = await listOrders({ status, limit: 100 });
    res.json({ orders: orders.map((o) => ({ orderNo: o.order_no, skuCode: o.sku_code, title: o.title, kind: o.kind, amountCents: o.amount_cents, channel: o.channel, status: o.status, providerRef: o.provider_ref, paidAt: o.paid_at, createdAt: o.created_at, user_email: o.user_email })) });
  })
);

adminPaymentsRouter.post('/orders/:orderNo/refunds', wrap(async (req, res) => {
  const { requestNo, amountCents } = req.body || {};
  const order = await getOrderByNo(req.params.orderNo);
  if (!order || order.channel !== 'alipay_web' || !['paid', 'refunded'].includes(order.status)) return res.status(422).json({ error: '订单不可退款' });
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(requestNo || '') || !Number.isSafeInteger(amountCents) || amountCents !== order.amount_cents) return res.status(422).json({ error: '仅支持使用有效请求号的全额退款' });
  try {
    const ops = createTradeOperations(createAlipaySdk(loadAlipayConfig()));
    const refund = await refundAlipayOrder({ orderNo: order.order_no, requestNo, amountCents, ops });
    return res.status(refund.status === 'confirmed' ? 200 : 202).json({ requestNo, status: refund.status });
  } catch (err) {
    const recorded = await pool.query('SELECT status FROM alipay_refunds WHERE order_no=$1 AND request_no=$2', [order.order_no, requestNo]);
    if (recorded.rows[0]) return res.status(202).json({ requestNo, status: recorded.rows[0].status, message: '退款结果待确认，请使用相同请求号重试' });
    if (typeof err.message === 'string' && /人工处理|仅支持全额|不一致|超过订单金额|订单不可退款/.test(err.message)) return res.status(422).json({ error: err.message });
    return res.status(503).json({ error: '退款暂不可用，请稍后重试' });
  }
}));

adminPaymentsRouter.get('/orders/:orderNo/refunds/:requestNo', wrap(async (req, res) => {
  const { rows } = await pool.query('SELECT request_no,amount_cents,status,created_at,updated_at FROM alipay_refunds WHERE order_no=$1 AND request_no=$2', [req.params.orderNo, req.params.requestNo]);
  if (!rows[0]) return res.status(404).json({ error: '退款记录不存在' });
  return res.json({ refund: rows[0] });
}));

adminPaymentsRouter.post(
  '/orders/:orderNo/confirm',
  wrap(async (req, res) => {
    try {
      const { order, result } = await confirmOrder({
        orderNo: req.params.orderNo, adminId: req.user.user_id, providerRef: req.body?.providerRef || null,
      });
      res.json({ ok: true, orderNo: order.order_no, result, userBalance: await getBalance(order.user_id) });
    } catch (e) { sendErr(res, e); }
  })
);

adminPaymentsRouter.get(
  '/reconcile',
  wrap(async (req, res) => {
    const days = Math.min(Math.max(parseInt(req.query.days, 10) || 30, 1), 365);
    res.json(await reconcileSummary({ days }));
  })
);
