import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { AlipaySdk } from 'alipay-sdk';

const sandboxPath = fileURLToPath(new URL('../../.alipay-sandbox.json', import.meta.url));

export function loadAlipayConfig(env = process.env) {
  if (env.ALIPAY_MODE === 'sandbox') {
    const data = JSON.parse(fs.readFileSync(sandboxPath, 'utf8'));
    const app = data.appIds?.[0];
    const config = { appId: app?.appId, privateKey: app?.appPrivatePkcsKey, alipayPublicKey: app?.alipayPublicKey, sellerId: data.sandboxAccounts?.partner?.userId, gateway: 'https://openapi-sandbox.dl.alipaydev.com/gateway.do' };
    if (Object.values(config).some((v) => !v)) throw new Error('沙箱配置不完整');
    return config;
  }
  if (env.ALIPAY_MODE !== 'production') throw new Error('请配置 ALIPAY_MODE');
  const config = { appId: env.ALIPAY_APP_ID, privateKey: env.ALIPAY_PRIVATE_KEY, alipayPublicKey: env.ALIPAY_PUBLIC_KEY, sellerId: env.ALIPAY_SELLER_ID, gateway: 'https://openapi.alipay.com/gateway.do' };
  if (Object.values(config).some((v) => !v)) throw new Error('支付宝生产配置不完整');
  return config;
}

export function createAlipaySdk(config) {
  return new AlipaySdk({ appId: config.appId, privateKey: config.privateKey, alipayPublicKey: config.alipayPublicKey, gateway: config.gateway, signType: 'RSA2', camelcase: false });
}

export function createPaymentForm(sdk, order, { returnUrl, notifyUrl }) {
  if (!returnUrl || !Number.isSafeInteger(order.amount_cents) || order.amount_cents < 1) throw new Error('支付参数不完整');
  const options = { returnUrl, bizContent: { out_trade_no: order.order_no, total_amount: `${Math.floor(order.amount_cents / 100)}.${String(order.amount_cents % 100).padStart(2, '0')}`, subject: order.title, product_code: 'FAST_INSTANT_TRADE_PAY' } };
  if (notifyUrl) options.notifyUrl = notifyUrl;
  return sdk.pageExec('alipay.trade.page.pay', 'POST', options);
}

export function createTradeOperations(sdk) {
  const invoke = (method, bizContent) => sdk.exec(method, { bizContent }, { validateSign: true });
  return {
    query: (orderNo) => invoke('alipay.trade.query', { out_trade_no: orderNo }),
    close: (orderNo) => invoke('alipay.trade.close', { out_trade_no: orderNo }),
    refund: (orderNo, amount, requestNo) => invoke('alipay.trade.refund', { out_trade_no: orderNo, refund_amount: amount, out_request_no: requestNo }),
    queryRefund: (orderNo, requestNo) => invoke('alipay.trade.fastpay.refund.query', { out_trade_no: orderNo, out_request_no: requestNo }),
  };
}
