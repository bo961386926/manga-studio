import test from 'node:test';
import assert from 'node:assert/strict';
import { validatePaidNotification, validateTradeQuery, resumeTradeDecision } from '../payments/alipay-contract.js';
import { createPaymentForm, createTradeOperations, loadAlipayConfig, createAlipaySdk } from '../payments/alipay-gateway.js';
import { processAlipayNotification } from '../payments/alipay-notify.js';

const config = { appId: 'app-1', sellerId: 'seller-1' };
const order = { order_no: 'order-1', amount_cents: 990, channel: 'alipay_web' };
const notification = { app_id: 'app-1', seller_id: 'seller-1', out_trade_no: 'order-1', total_amount: '9.90', trade_status: 'TRADE_SUCCESS', trade_no: 'trade-1', notify_id: 'notice-1' };

test('accepts only matching successful payment notifications', () => {
  assert.equal(validatePaidNotification(notification, order, config), true);
  for (const change of [{ total_amount: '9.91' }, { seller_id: 'other' }, { app_id: 'other' }, { trade_status: 'WAIT_BUYER_PAY' }, { out_biz_no: 'refund' }, { trade_no: '' }]) {
    assert.equal(validatePaidNotification({ ...notification, ...change }, order, config), false);
  }
});

test('verified trade query must match order number, amount and paid status', () => {
  const result = { code: '10000', out_trade_no: 'order-1', total_amount: '9.90', trade_no: 'trade-1', trade_status: 'TRADE_SUCCESS' };
  assert.equal(validateTradeQuery(result, order), true);
  for (const change of [{ total_amount: '9.91' }, { out_trade_no: 'other' }, { code: '40004' }, { trade_status: 'WAIT_BUYER_PAY' }]) {
    assert.equal(validateTradeQuery({ ...result, ...change }, order), false);
  }
});

test('resume is allowed only for the same unpaid or not-yet-created trade', () => {
  assert.equal(resumeTradeDecision({ code: '40004', sub_code: 'ACQ.TRADE_NOT_EXIST' }, order), 'resume');
  assert.equal(resumeTradeDecision({ code: '10000', out_trade_no: 'order-1', total_amount: '9.90', trade_status: 'WAIT_BUYER_PAY' }, order), 'resume');
  assert.equal(resumeTradeDecision({ code: '10000', out_trade_no: 'order-1', total_amount: '9.90', trade_status: 'TRADE_SUCCESS', trade_no: 'trade-1' }, order), 'paid');
  assert.equal(resumeTradeDecision({ code: '10000', out_trade_no: 'other', total_amount: '9.90', trade_status: 'WAIT_BUYER_PAY' }, order), 'unknown');
  assert.equal(resumeTradeDecision({ code: '20000' }, order), 'unknown');
});

test('website payment uses a POST form and the server order price', () => {
  let received;
  const sdk = { pageExec: (...args) => { received = args; return '<form></form>'; } };
  assert.equal(createPaymentForm(sdk, { order_no: 'order-1', amount_cents: 990, title: 'credits' }, { returnUrl: 'http://localhost:3001/alipay/return' }), '<form></form>');
  assert.equal(received[0], 'alipay.trade.page.pay');
  assert.equal(received[1], 'POST');
  assert.equal(received[2].bizContent.total_amount, '9.90');
  assert.equal(received[2].bizContent.product_code, 'FAST_INSTANT_TRADE_PAY');
});

test('trade operations use official transaction methods', async () => {
  const calls = [];
  const ops = createTradeOperations({ exec: async (...args) => { calls.push(args); return { code: '10000' }; } });
  await ops.query('order-1');
  await ops.close('order-1');
  await ops.refund('order-1', '1.00', 'refund-1');
  await ops.queryRefund('order-1', 'refund-1');
  assert.deepEqual(calls.map(([method]) => method), ['alipay.trade.query', 'alipay.trade.close', 'alipay.trade.refund', 'alipay.trade.fastpay.refund.query']);
});

test('sandbox configuration initializes the real SDK without exposing credentials', { skip: process.env.ALIPAY_SANDBOX_TEST !== '1' }, () => {
  const config = loadAlipayConfig({ ALIPAY_MODE: 'sandbox' });
  const sdk = createAlipaySdk(config);
  assert.equal(typeof sdk.checkNotifySignV2, 'function');
  assert.equal(typeof sdk.pageExec, 'function');
  assert.match(createPaymentForm(sdk, { order_no: 'SANDBOX_TEST_ORDER', amount_cents: 1, title: 'test' }, { returnUrl: 'http://localhost:3001/alipay/return' }), /<form/i);
});

test('notification must pass signature verification before the order can be settled', async () => {
  let settled = 0;
  const settle = async () => { settled++; };
  assert.equal(await processAlipayNotification(notification, { sdk: { checkNotifySignV2: () => false }, config, getOrder: async () => order, settle }), 'fail');
  assert.equal(settled, 0);
  assert.equal(await processAlipayNotification(notification, { sdk: { checkNotifySignV2: () => true }, config, getOrder: async () => order, settle }), 'success');
  assert.equal(settled, 1);
  assert.equal(await processAlipayNotification({ ...notification, total_amount: '0.01' }, { sdk: { checkNotifySignV2: () => true }, config, getOrder: async () => order, settle }), 'fail');
  assert.equal(settled, 1);
  assert.equal(await processAlipayNotification({ ...notification, trade_status: 'WAIT_BUYER_PAY' }, { sdk: { checkNotifySignV2: () => true }, config, getOrder: async () => order, settle }), 'success');
  assert.equal(settled, 1);
  assert.equal(await processAlipayNotification(notification, { sdk: { checkNotifySignV2: () => true }, config, getOrder: async () => ({ ...order, status: 'refunded', provider_ref: 'trade-1' }), settle }), 'success');
  assert.equal(settled, 1);
});
