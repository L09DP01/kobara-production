import 'server-only';
import { createAdminClient } from '@/utils/supabase/admin';
import { validCheckoutRate } from '@/lib/checkout-exchange';

export async function getMerchantCheckoutRate(merchantId: string): Promise<number | null> {
  const { data, error } = await createAdminClient().from('merchant_checkout_exchange_rates')
    .select('htg_per_usd').eq('merchant_id', merchantId).maybeSingle();
  if (error) {
    // During rolling deployment an unapplied migration must not break legacy checkout.
    if (error.code === '42P01' || error.code === 'PGRST205') return null;
    throw new Error('CHECKOUT_RATE_UNAVAILABLE');
  }
  if (!data) return null;
  const rate = Number(data.htg_per_usd);
  if (!validCheckoutRate(rate)) throw new Error('CHECKOUT_RATE_INVALID');
  return rate;
}
