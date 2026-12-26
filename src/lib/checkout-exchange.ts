export type CheckoutFx = {
  htg_per_usd: number;
  source: 'merchant' | 'kobara';
  locked_at: string;
  amount_usd: number;
  original_quote: { amount: number; fee_amount: number | null; net_amount: number | null; currency: 'HTG' };
};

export function validCheckoutRate(rate: unknown): rate is number {
  return typeof rate === 'number' && Number.isFinite(rate) && rate >= 1 && rate <= 1000 &&
    /^\d+(?:\.\d{1,4})?$/.test(String(rate));
}

function validGlobalRate(rate: number) {
  return Number.isFinite(rate) && rate >= 1 && rate <= 1000;
}

type Payment = { amount: number | string; currency: string; checkout_fx?: CheckoutFx | null; amount_usd?: number | string | null; stripe_locked?: boolean; paypal_order_id?: string | null };

export function checkoutAmountUsd(payment: Payment, defaultRate: number): number {
  if ((payment.stripe_locked || payment.paypal_order_id) && payment.amount_usd != null) return Number(payment.amount_usd);
  if (payment.currency === 'USD') return Number(payment.amount);
  if (payment.currency !== 'HTG') throw new Error('CHECKOUT_CURRENCY_INVALID');
  if (payment.checkout_fx) {
    if (!validGlobalRate(payment.checkout_fx.htg_per_usd) || !Number.isFinite(payment.checkout_fx.amount_usd) ||
        payment.checkout_fx.original_quote.amount !== Number(payment.amount)) throw new Error('CHECKOUT_FX_INVALID');
    return payment.checkout_fx.amount_usd;
  }
  if (!validGlobalRate(defaultRate)) throw new Error('CHECKOUT_FX_INVALID');
  return Math.round(Number(payment.amount) / defaultRate * 100) / 100;
}

export function checkoutExchangeAudit(payment: { checkout_fx?: CheckoutFx | null }, settlementCurrency: string) {
  const fx = payment.checkout_fx;
  return settlementCurrency === 'USD' && fx ? {
    htg_per_usd: fx.htg_per_usd,
    source: fx.source,
    locked_at: fx.locked_at,
    original_currency: 'HTG',
    processing_currency: 'USD',
    original_amount: fx.original_quote.amount,
    processing_amount: fx.amount_usd,
  } : undefined;
}
