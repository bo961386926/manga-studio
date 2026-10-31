// 支付闭环 HTTP 全链路测试：下单 →（手动）管理员确认 → 积分/VIP 入账 → 对账。
// 锁死的行为：确认幂等（重复确认 422）、VIP 续期叠加、取消后不可确认、对账汇总。
import test from 'node:test';
import assert from 'node:assert/strict';
import { ensureMigrated, resetIdentityTables, startTestServer, pool } from './helpers.js';
import { app } from '../index.js';
import { confirmOrder } from '../payments/index.js';
import { refundAlipayOrder } from '../payments/alipay-refunds.js';

process.env.NODE_ENV = 'test';

let server;
let baseUrl;
let userCookie;
let userCsrf;
let adminCookie;
let adminCsrf;

const registerAndLogin = async (email) => {
  await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password: '1234567890' }),
  });
  const login = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password: '1234567890' }),
  });
  const body = await login.json();
  return { cookie: (login.headers.get('set-cookie') || '').split(';')[0], csrfToken: body.csrfToken };
};

const authHeaders = (cookie, csrf) => ({ 'content-type': 'application/json', cookie, 'x-csrf-token': csrf });

const userPost = (path, body) => fetch(`${baseUrl}${path}`, { method: 'POST', headers: authHeaders(userCookie, userCsrf), body: JSON.stringify(body || {}) });
const userGet = (path) => fetch(`${baseUrl}${path}`, { headers: authHeaders(userCookie, userCsrf) });
const adminGet = (path) => fetch(`${baseUrl}${path}`, { headers: authHeaders(adminCookie, adminCsrf) });
const adminPost = (path, body) => fetch(`${baseUrl}${path}`, { method: 'POST', headers: authHeaders(adminCookie, adminCsrf), body: JSON.stringify(body || {}) });

const balanceOf = async (userId) => {
  const { rows } = await pool.query(`SELECT balance FROM credit_accounts WHERE user_id=$1`, [userId]);
  return rows[0]?.balance ?? null;
};
const userIdByEmail = async (email) => {
  const { rows } = await pool.query(`SELECT id FROM users WHERE email=$1`, [email]);
  return rows[0].id;
};

test.before(async () => {
  await ensureMigrated();
  await resetIdentityTables();
  process.env.EMAIL_VERIFICATION_DISABLED = 'true';
  ({ server, baseUrl } = await startTestServer());
  const u = await registerAndLogin(`pay-user-${Date.now()}@test.local`);
  userCookie = u.cookie; userCsrf = u.csrfToken;
  const adminEmail = `pay-admin-${Date.now()}@test.local`;
  const a = await registerAndLogin(adminEmail);
  adminCookie = a.cookie; adminCsrf = a.csrfToken;
  await pool.query(`UPDATE users SET role='admin' WHERE email=$1`, [adminEmail]);
});

test.after(async () => {
  delete process.env.EMAIL_VERIFICATION_DISABLED;
  await new Promise((resolve) => server.close(resolve));
  await pool.end();
});

test('SKU 目录可读且只暴露 manual 通道', async () => {
  const res = await userGet('/api/payments/skus');
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.ok(body.skus.length >= 4);
  assert.ok(body.skus.every((s) => s.amountCents >= 0 && s.title));
  assert.deepEqual(body.channels.map((c) => c.key), ['manual']);
});

test('支付下单必须携带 CSRF 凭据', async () => {
  const res = await fetch(`${baseUrl}/api/payments/orders`, { method: 'POST', headers: { 'content-type': 'application/json', cookie: userCookie }, body: JSON.stringify({ skuCode: 'credits_small' }) });
  assert.equal(res.status, 403);
});

test('继续支付必须验证登录与订单归属', async () => {
  const created = await (await userPost('/api/payments/orders', { skuCode: 'credits_small' })).json();
  const anonymous = await fetch(`${baseUrl}/api/payments/orders/${created.order.orderNo}/pay`, { method: 'POST' });
  assert.equal(anonymous.status, 401);
  const otherUser = await adminPost(`/api/payments/orders/${created.order.orderNo}/pay`);
  assert.equal(otherUser.status, 404);
  const noCsrf = await fetch(`${baseUrl}/api/payments/orders/${created.order.orderNo}/pay`, { method: 'POST', headers: { cookie: userCookie } });
  assert.equal(noCsrf.status, 403);
});

test('下单（积分 SKU）→ pending + 转账说明', async () => {
  const res = await userPost('/api/payments/orders', { skuCode: 'credits_small' });
  assert.equal(res.status, 201);
  const { order, pay } = await res.json();
  assert.match(order.orderNo, /^MS\d{8}/);
  assert.equal(order.status, 'pending');
  assert.equal(order.amountCents, 990);
  assert.match(pay.instructions, /转账/);
  assert.match(pay.instructions, /订单号/);
});

test('管理员确认 → 积分到账（幂等：重复确认 422）', async () => {
  const created = await (await userPost('/api/payments/orders', { skuCode: 'credits_small' })).json();
  const uid = await userIdByEmail((await pool.query(`SELECT email FROM users WHERE id=(SELECT user_id FROM payment_orders WHERE order_no=$1)`, [created.order.orderNo])).rows[0].email);
  const before = await balanceOf(uid);

  const ok1 = await adminPost(`/api/admin/payments/orders/${created.order.orderNo}/confirm`, { providerRef: '转账凭证-001' });
  assert.equal(ok1.status, 200);
  const ok1Body = await ok1.json();
  assert.equal(ok1Body.result.kind, 'credits');
  assert.equal(ok1Body.result.credits, 1000);
  assert.equal(ok1Body.userBalance, (before ?? 0) + 1000);

  const again = await adminPost(`/api/admin/payments/orders/${created.order.orderNo}/confirm`, {});
  assert.equal(again.status, 422);
  assert.equal((await again.json()).code, 'NOT_CONFIRMABLE');
  assert.equal(await balanceOf(uid), (before ?? 0) + 1000); // 没有重复入账
});

test('VIP 订单确认 → 权益到账，续购叠加到期日', async () => {
  const o1 = await (await userPost('/api/payments/orders', { skuCode: 'vip_month' })).json();
  const r1 = await adminPost(`/api/admin/payments/orders/${o1.order.orderNo}/confirm`, {});
  assert.equal(r1.status, 200);
  const exp1 = new Date((await r1.json()).result.expiresAt);
  assert.ok(exp1 - Date.now() > 29 * 86400000, '首次应约 30 天');

  const o2 = await (await userPost('/api/payments/orders', { skuCode: 'vip_month' })).json();
  const r2 = await adminPost(`/api/admin/payments/orders/${o2.order.orderNo}/confirm`, {});
  assert.equal(r2.status, 200);
  const exp2 = new Date((await r2.json()).result.expiresAt);
  assert.ok(exp2 - exp1 > 29 * 86400000, '续购应从上次到期日叠加约 30 天');
});

test('同一用户的会员订单并发入账时不丢失续期', async () => {
  const userId = (await pool.query("SELECT id FROM users WHERE role != 'admin' LIMIT 1")).rows[0].id;
  await pool.query("DELETE FROM user_entitlements WHERE user_id=$1 AND entitlement_key='vip'", [userId]);
  for (const orderNo of ['VIP_CONCURRENT_1', 'VIP_CONCURRENT_2']) {
    await pool.query("INSERT INTO payment_orders (order_no,user_id,sku_code,title,kind,amount_cents,payload,channel) VALUES ($1,$2,'vip_month','VIP','vip',2900,$3,'manual')", [orderNo, userId, JSON.stringify({ days: 30 })]);
  }
  const adminId = (await pool.query("SELECT id FROM users WHERE role='admin' LIMIT 1")).rows[0].id;
  await Promise.all(['VIP_CONCURRENT_1', 'VIP_CONCURRENT_2'].map((orderNo) => confirmOrder({ orderNo, adminId })));
  const entitlement = await pool.query("SELECT expires_at FROM user_entitlements WHERE user_id=$1 AND entitlement_key='vip'", [userId]);
  assert.ok(new Date(entitlement.rows[0].expires_at) - Date.now() > 59 * 86400000);
});

test('永久会员购买会员时不会被降级为有期限会员', async () => {
  const userId = (await pool.query("SELECT id FROM users WHERE role != 'admin' LIMIT 1")).rows[0].id;
  await pool.query("UPDATE user_entitlements SET expires_at=NULL,enabled=TRUE WHERE user_id=$1 AND entitlement_key='vip'", [userId]);
  await pool.query("INSERT INTO payment_orders (order_no,user_id,sku_code,title,kind,amount_cents,payload,channel) VALUES ($1,$2,'vip_month','VIP','vip',2900,$3,'manual')", ['VIP_PERMANENT_1', userId, JSON.stringify({ days: 30 })]);
  const adminId = (await pool.query("SELECT id FROM users WHERE role='admin' LIMIT 1")).rows[0].id;
  await confirmOrder({ orderNo: 'VIP_PERMANENT_1', adminId });
  const row = await pool.query("SELECT expires_at FROM user_entitlements WHERE user_id=$1 AND entitlement_key='vip'", [userId]);
  assert.equal(row.rows[0].expires_at, null);
});

test('用户取消 pending 订单后，管理员不可再确认', async () => {
  const o = await (await userPost('/api/payments/orders', { skuCode: 'credits_large' })).json();
  const cancel = await userPost(`/api/payments/orders/${o.order.orderNo}/cancel`);
  assert.equal(cancel.status, 200);
  const confirm = await adminPost(`/api/admin/payments/orders/${o.order.orderNo}/confirm`, {});
  assert.equal(confirm.status, 422);
  assert.equal((await confirm.json()).code, 'NOT_CONFIRMABLE');
});

test('未知 SKU / 未知通道 → 422', async () => {
  assert.equal((await userPost('/api/payments/orders', { skuCode: 'nope' })).status, 422);
  assert.equal((await userPost('/api/payments/orders', { skuCode: 'vip_month', channel: 'alipay_qr' })).status, 422);
});

test('对账端点：paid 汇总与逐日分组', async () => {
  const res = await adminGet('/api/admin/payments/reconcile?days=30');
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.ok(body.totals.orders >= 3);
  // 实际 paid：1×credits_small(990) + 2×vip_month(5800) = 6790（重复确认不重复计）
  assert.ok(body.totals.amount_cents >= 990 + 2900 * 2);
  assert.ok(body.byDay.length >= 1);
  assert.ok(body.byDay.every((r) => r.orders > 0 && r.amount_cents > 0));
  const list = await (await adminGet('/api/admin/payments/orders?status=paid')).json();
  assert.ok(list.orders.every((o) => typeof o.orderNo === 'string' && Number.isInteger(o.amountCents)));
});

test('普通用户不可访问管理端支付端点', async () => {
  const res = await userGet('/api/admin/payments/orders');
  assert.ok([401, 403].includes(res.status));
});

test('退款入口要求管理员权限和 CSRF 凭据', async () => {
  const path = '/api/admin/payments/orders/unknown/refunds';
  assert.equal((await userPost(path, { requestNo: 'req-1', amountCents: 990 })).status, 403);
  const missingCsrf = await fetch(`${baseUrl}${path}`, { method: 'POST', headers: { 'content-type': 'application/json', cookie: adminCookie }, body: JSON.stringify({ requestNo: 'req-1', amountCents: 990 }) });
  assert.equal(missingCsrf.status, 403);
  assert.equal((await adminPost(path, { requestNo: 'req-1', amountCents: 990 })).status, 422);
});

test('支付宝订单只能凭匹配通知入账，重复通知不会重复发放', async () => {
  const uid = await userIdByEmail((await pool.query('SELECT email FROM users WHERE role != $1 LIMIT 1', ['admin'])).rows[0].email);
  await pool.query("INSERT INTO payment_orders (order_no,user_id,sku_code,title,kind,amount_cents,payload,channel) VALUES ($1,$2,'credits_small','test','credits',990,$3,'alipay_web')", ['ALIPAY_TEST_1', uid, JSON.stringify({ credits: 1000 })]);
  const config = { appId: 'app-1', sellerId: 'seller-1' };
  const notification = { app_id: 'app-1', seller_id: 'seller-1', out_trade_no: 'ALIPAY_TEST_1', total_amount: '9.90', trade_status: 'TRADE_SUCCESS', trade_no: 'trade-1', notify_id: 'notify-1' };
  const before = await balanceOf(uid);
  await assert.rejects(confirmOrder({ orderNo: 'ALIPAY_TEST_1', adminId: null }));
  await assert.rejects(confirmOrder({ orderNo: 'ALIPAY_TEST_1', notification: { ...notification, total_amount: '0.01' }, config, providerRef: 'trade-1' }));
  await confirmOrder({ orderNo: 'ALIPAY_TEST_1', notification, config, providerRef: 'trade-1' });
  await confirmOrder({ orderNo: 'ALIPAY_TEST_1', notification, config, providerRef: 'trade-1' });
  assert.equal(await balanceOf(uid), (before ?? 0) + 1000);
  await pool.query("INSERT INTO payment_orders (order_no,user_id,sku_code,title,kind,amount_cents,payload,channel) VALUES ($1,$2,'credits_small','test','credits',990,$3,'alipay_web')", ['ALIPAY_TEST_2', uid, JSON.stringify({ credits: 1000 })]);
  const queryResult = { code: '10000', out_trade_no: 'ALIPAY_TEST_2', total_amount: '9.90', trade_status: 'TRADE_SUCCESS', trade_no: 'trade-2' };
  await assert.rejects(confirmOrder({ orderNo: 'ALIPAY_TEST_2', queryResult: { ...queryResult, total_amount: '9.91' }, providerRef: 'trade-2' }));
  await confirmOrder({ orderNo: 'ALIPAY_TEST_2', queryResult, providerRef: 'trade-2' });
  await confirmOrder({ orderNo: 'ALIPAY_TEST_2', queryResult, providerRef: 'trade-2' });
  assert.equal(await balanceOf(uid), (before ?? 0) + 2000);
});

test('支付宝网页下单使用沙箱配置生成支付表单', { skip: process.env.ALIPAY_SANDBOX_TEST !== '1' }, async () => {
  process.env.ALIPAY_MODE = 'sandbox';
  process.env.ALIPAY_RETURN_URL = 'http://localhost:3001/alipay/return';
  try {
    const res = await userPost('/api/payments/orders', { skuCode: 'credits_small', channel: 'alipay_web' });
    assert.equal(res.status, 201);
    const body = await res.json();
    assert.equal(body.pay.mode, 'alipay_web');
    assert.match(body.pay.paymentHtml, /<form/i);
    const duplicate = await userPost('/api/payments/orders', { skuCode: 'credits_small', channel: 'alipay_web' });
    assert.equal(duplicate.status, 422);
    assert.equal((await duplicate.json()).code, 'PAYMENT_PENDING');
    if (process.env.ALIPAY_SANDBOX_QUERY_TEST === '1') {
      const resumed = await userPost(`/api/payments/orders/${body.order.orderNo}/pay`);
      assert.equal(resumed.status, 200);
      const resumedBody = await resumed.json();
      assert.equal(resumedBody.status, 'pending');
      assert.match(resumedBody.pay.paymentHtml, /<form/i);
    }
  } finally {
    delete process.env.ALIPAY_MODE;
    delete process.env.ALIPAY_RETURN_URL;
  }
});

test('支付宝通知拒绝伪造签名，回跳页面不宣称付款成功', { skip: process.env.ALIPAY_SANDBOX_TEST !== '1' }, async () => {
  process.env.ALIPAY_MODE = 'sandbox';
  try {
    const notify = await fetch(`${baseUrl}/api/alipay/notify`, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: 'out_trade_no=unknown&sign=bad' });
    assert.equal(await notify.text(), 'fail');
    const page = await fetch(`${baseUrl}/alipay/return?trade_status=TRADE_SUCCESS`);
    assert.equal(page.status, 200);
    assert.match(await page.text(), /确认支付结果/);
  } finally { delete process.env.ALIPAY_MODE; }
});

test('全额退款先回收积分，超额或部分退款拒绝，重试不重复扣除', async () => {
  const uid = (await pool.query("SELECT id FROM users WHERE role != 'admin' LIMIT 1")).rows[0].id;
  await pool.query("INSERT INTO payment_orders (order_no,user_id,sku_code,title,kind,amount_cents,payload,channel,status,paid_at) VALUES ($1,$2,'credits_small','test','credits',990,$3,'alipay_web','paid',NOW())", ['ALIPAY_REFUND_1', uid, JSON.stringify({ credits: 1000 })]);
  await pool.query('UPDATE credit_accounts SET balance=1200 WHERE user_id=$1', [uid]);
  let calls = 0;
  const ops = { refund: async () => { calls++; if (calls === 1) throw new Error('timeout'); return { code: '10000', fund_change: 'Y', out_trade_no: 'ALIPAY_REFUND_1', refund_fee: '9.90' }; } };
  await assert.rejects(refundAlipayOrder({ orderNo: 'ALIPAY_REFUND_1', requestNo: 'refund-part', amountCents: 600, ops }));
  await assert.rejects(refundAlipayOrder({ orderNo: 'ALIPAY_REFUND_1', requestNo: 'refund-1', amountCents: 990, ops }));
  assert.equal(await balanceOf(uid), 200);
  await assert.rejects(refundAlipayOrder({ orderNo: 'ALIPAY_REFUND_1', requestNo: 'refund-2', amountCents: 990, ops }));
  assert.equal((await refundAlipayOrder({ orderNo: 'ALIPAY_REFUND_1', requestNo: 'refund-1', amountCents: 990, ops })).status, 'confirmed');
  await refundAlipayOrder({ orderNo: 'ALIPAY_REFUND_1', requestNo: 'refund-1', amountCents: 990, ops });
  assert.equal(await balanceOf(uid), 200);
  assert.equal((await pool.query('SELECT status FROM payment_orders WHERE order_no=$1', ['ALIPAY_REFUND_1'])).rows[0].status, 'refunded');
  assert.equal(calls, 2);
  const reconcile = await (await adminGet('/api/admin/payments/reconcile?days=30')).json();
  assert.ok(Number(reconcile.totals.refunded_amount_cents) >= 990);
  assert.equal(Number(reconcile.totals.net_amount_cents), Number(reconcile.totals.amount_cents) - Number(reconcile.totals.refunded_amount_cents));
  assert.ok(reconcile.byDay.some((row) => row.channel === 'alipay_web' && row.sku_code === 'credits_small'));
});

test('余额不足退款不调用支付宝并转人工处理', async () => {
  const uid = (await pool.query("SELECT id FROM users WHERE role != 'admin' LIMIT 1")).rows[0].id;
  await pool.query("INSERT INTO payment_orders (order_no,user_id,sku_code,title,kind,amount_cents,payload,channel,status) VALUES ($1,$2,'credits_small','test','credits',990,$3,'alipay_web','paid')", ['ALIPAY_REFUND_2', uid, JSON.stringify({ credits: 1000 })]);
  let called = false;
  await assert.rejects(refundAlipayOrder({ orderNo: 'ALIPAY_REFUND_2', requestNo: 'refund-low', amountCents: 990, ops: { refund: async () => { called = true; } } }), /人工/);
  assert.equal(called, false);
});
