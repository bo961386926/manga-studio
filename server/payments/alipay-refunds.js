import { pool } from '../db.js';

function sameAmount(value, cents) {
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(String(value ?? ''));
  return Boolean(match) && BigInt(match[1]) * 100n + BigInt((match[2] || '').padEnd(2, '0')) === BigInt(cents);
}

// Reserve every requested amount, including uncertain results, before making a
// remote call. Retries keep the original request number and amount.
export async function refundAlipayOrder({ orderNo, requestNo, amountCents, ops }) {
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(requestNo || '') || !Number.isSafeInteger(amountCents) || amountCents <= 0) throw new Error('退款参数无效');
  const client = await pool.connect();
  let reservation;
  try {
    await client.query('BEGIN');
    const { rows } = await client.query('SELECT * FROM payment_orders WHERE order_no=$1 FOR UPDATE', [orderNo]);
    const order = rows[0];
    if (!order || order.channel !== 'alipay_web' || !['paid', 'refunded'].includes(order.status)) throw new Error('订单不可退款');
    if (amountCents !== order.amount_cents) throw new Error('仅支持全额退款');
    const existing = await client.query('SELECT * FROM alipay_refunds WHERE request_no=$1', [requestNo]);
    reservation = existing.rows[0];
    if (reservation) {
      if (reservation.order_no !== orderNo || reservation.amount_cents !== amountCents) throw new Error('退款请求号与原请求不一致');
    } else {
      if (order.status !== 'paid') throw new Error('订单不可退款');
      const totals = await client.query('SELECT COALESCE(SUM(amount_cents),0) AS reserved FROM alipay_refunds WHERE order_no=$1', [orderNo]);
      if (BigInt(totals.rows[0].reserved) + BigInt(amountCents) > BigInt(order.amount_cents)) throw new Error('退款金额超过订单金额');
      if (order.kind === 'credits') {
        const credits = order.payload?.credits;
        if (!Number.isSafeInteger(credits) || credits <= 0) throw new Error('权益异常，请人工处理');
        const account = await client.query('SELECT balance FROM credit_accounts WHERE user_id=$1 FOR UPDATE', [order.user_id]);
        if (!account.rows[0] || account.rows[0].balance < credits) throw new Error('积分余额不足，请人工处理');
        const updated = await client.query('UPDATE credit_accounts SET balance=balance-$2,updated_at=NOW() WHERE user_id=$1 RETURNING balance', [order.user_id, credits]);
        await client.query("INSERT INTO credit_ledger (user_id,delta,balance_after,reason,ref_type,ref_id,idempotency_key) VALUES ($1,$2,$3,'revoke','payment_order',$4,$5)", [order.user_id, -credits, updated.rows[0].balance, order.id, `payrefund:${order.id}`]);
      } else {
        throw new Error('会员退款须核验使用情况，请人工处理');
      }
      const inserted = await client.query('INSERT INTO alipay_refunds (request_no,order_no,amount_cents) VALUES ($1,$2,$3) RETURNING *', [requestNo, orderNo, amountCents]);
      reservation = inserted.rows[0];
    }
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally { client.release(); }
  if (reservation.status === 'confirmed') return reservation;
  const amount = `${Math.floor(amountCents / 100)}.${String(amountCents % 100).padStart(2, '0')}`;
  const result = await ops.refund(orderNo, amount, requestNo);
  let confirmed = result.code === '10000' && result.fund_change === 'Y' && result.out_trade_no === orderNo && sameAmount(result.refund_fee, amountCents);
  if (!confirmed && typeof ops.queryRefund === 'function') {
    const query = await ops.queryRefund(orderNo, requestNo);
    confirmed = query.code === '10000' && query.refund_status === 'REFUND_SUCCESS' && query.out_trade_no === orderNo && query.out_request_no === requestNo && sameAmount(query.refund_amount, amountCents);
  }
  if (!confirmed) return reservation;
  const finalizer = await pool.connect();
  try {
    await finalizer.query('BEGIN');
    const updated = await finalizer.query("UPDATE alipay_refunds SET status='confirmed',updated_at=NOW() WHERE request_no=$1 AND order_no=$2 RETURNING *", [requestNo, orderNo]);
    await finalizer.query("UPDATE payment_orders SET status='refunded',updated_at=NOW() WHERE order_no=$1 AND status='paid'", [orderNo]);
    await finalizer.query('COMMIT');
    return updated.rows[0];
  } catch (err) {
    await finalizer.query('ROLLBACK');
    throw err;
  } finally { finalizer.release(); }
}
