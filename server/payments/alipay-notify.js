import { validatePaidNotification, validateNotificationFields } from './alipay-contract.js';

export async function processAlipayNotification(params, { sdk, config, getOrder, settle }) {
  try {
    if (!sdk.checkNotifySignV2(params)) return 'fail';
    const order = await getOrder(params.out_trade_no);
    if (!validateNotificationFields(params, order, config) || order.channel !== 'alipay_web') return 'fail';
    if (!validatePaidNotification(params, order, config)) return 'success';
    if (order.status === 'refunded') return order.provider_ref === params.trade_no ? 'success' : 'fail';
    await settle({ orderNo: params.out_trade_no, providerRef: params.trade_no, notification: params, config });
    return 'success';
  } catch {
    return 'fail';
  }
}
