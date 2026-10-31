// Signature verification must precede these business checks.
function amountMatches(value, cents) {
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(String(value ?? ''));
  return !!match && Number.isSafeInteger(cents) && BigInt(match[1]) * 100n + BigInt((match[2] || '').padEnd(2, '0')) === BigInt(cents);
}

export function validateNotificationFields(params, order, config) {
  if (!params || !order || !config || !params.notify_id || !params.trade_no) return false;
  if (params.app_id !== config.appId || params.out_trade_no !== order.order_no) return false;
  if (!(config.sellerId && params.seller_id === config.sellerId) && !(config.sellerEmail && params.seller_email === config.sellerEmail)) return false;
  return amountMatches(params.total_amount, order.amount_cents);
}

export function validatePaidNotification(params, order, config) {
  return validateNotificationFields(params, order, config) && ['TRADE_SUCCESS', 'TRADE_FINISHED'].includes(params.trade_status) && !params.out_biz_no && !params.gmt_refund && !params.refund_fee;
}

export function validateTradeQuery(result, order) {
  return !!result && !!order && result.code === '10000' && !!result.trade_no && result.out_trade_no === order.order_no && ['TRADE_SUCCESS', 'TRADE_FINISHED'].includes(result.trade_status) && amountMatches(result.total_amount, order.amount_cents);
}

export function resumeTradeDecision(result, order) {
  if (!result || !order) return 'unknown';
  if (validateTradeQuery(result, order)) return 'paid';
  if (result.code === '40004' && result.sub_code === 'ACQ.TRADE_NOT_EXIST') return 'resume';
  if (result.code === '10000' && result.out_trade_no === order.order_no && result.trade_status === 'WAIT_BUYER_PAY' && amountMatches(result.total_amount, order.amount_cents)) return 'resume';
  return 'unknown';
}
