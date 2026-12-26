import { createAdminClient } from '@/utils/supabase/admin';

export const MERCHANT_PAYMENT_METHODS = [
  'moncash',
  'natcash',
  'card',
  'paypal',
  'apple_pay',
  'google_pay',
  'crypto',
] as const;

export type MerchantPaymentMethod = (typeof MERCHANT_PAYMENT_METHODS)[number];
export type MerchantPaymentMethodMap = Record<MerchantPaymentMethod, boolean>;

export const DEFAULT_MERCHANT_PAYMENT_METHODS: MerchantPaymentMethodMap = {
  moncash: true,
  natcash: true,
  card: false,
  paypal: false,
  apple_pay: false,
  google_pay: false,
  crypto: false,
};

export interface MerchantPaymentMethodState {
  paypalConfigured?: boolean;
  checkoutExchange?: { customRate: number | null; defaultRate: number };
  marketplacePending?: boolean;
  configured: MerchantPaymentMethodMap;
  eligible: MerchantPaymentMethodMap;
  enabled: MerchantPaymentMethodMap;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

export function normalizeMerchantPaymentMethods(settingsJson: unknown): MerchantPaymentMethodMap {
  const root = isRecord(settingsJson) ? settingsJson : {};
  const stored = isRecord(root.payment_methods) ? root.payment_methods : {};

  return MERCHANT_PAYMENT_METHODS.reduce((result, method) => {
    result[method] = typeof stored[method] === 'boolean'
      ? stored[method] as boolean
      : DEFAULT_MERCHANT_PAYMENT_METHODS[method];
    return result;
  }, { ...DEFAULT_MERCHANT_PAYMENT_METHODS });
}

export function paymentMethodForProvider(provider: string): MerchantPaymentMethod | null {
  const normalized = provider.trim().toLowerCase();
  if (normalized.startsWith('moncash')) return 'moncash';
  if (normalized.startsWith('natcash')) return 'natcash';
  if (normalized === 'carte' || normalized === 'card') return 'card';
  if (normalized === 'paypal') return 'paypal';
  if (normalized === 'apple_pay') return 'apple_pay';
  if (normalized === 'google_pay') return 'google_pay';
  if (normalized === 'crypto') return 'crypto';
  return null;
}

export async function getMerchantPaymentMethodState(merchantId: string): Promise<MerchantPaymentMethodState> {
  const admin = createAdminClient();
  const [{ data: settings }, { data: merchant }] = await Promise.all([
    admin.from('settings').select('settings_json').eq('merchant_id', merchantId).maybeSingle(),
    admin.from('merchants').select('paypal_enabled, has_usd_account').eq('id', merchantId).maybeSingle(),
  ]);

  const configured = normalizeMerchantPaymentMethods(settings?.settings_json);
  const {PayPalService,isPayPalCheckoutConfigured}=await import('./paypal')
  const paypalConfigured = isPayPalCheckoutConfigured();
  const internationalEligible=(await PayPalService.getMerchantUsdAccountState({id:merchantId})).isActive
  const {stripeClient,approvedCardAccount,MarketplacePendingError}=await import('./stripe')
  let marketplacePending = false;
  const cards=internationalEligible && !!await approvedCardAccount(merchantId).then(()=>{
    stripeClient()
    return true
  }).catch(error => {
    marketplacePending = error instanceof MarketplacePendingError;
    return null;
  })
  const eligible: MerchantPaymentMethodMap = {
    moncash: true,
    natcash: true,
    card: cards,
    paypal: internationalEligible && paypalConfigured,
    apple_pay: cards,
    google_pay: cards,
    crypto: false,
  };
  const enabled = MERCHANT_PAYMENT_METHODS.reduce((result, method) => {
    result[method] = configured[method] && eligible[method];
    return result;
  }, { ...DEFAULT_MERCHANT_PAYMENT_METHODS });

  return { configured, eligible, enabled, marketplacePending, paypalConfigured };
}

export async function isMerchantPaymentMethodEnabled(merchantId: string, provider: string) {
  const state = await getMerchantPaymentMethodState(merchantId);
  if (provider.trim().toLowerCase() === 'kobara') {
    return Object.values(state.enabled).some(Boolean);
  }
  const method = paymentMethodForProvider(provider);
  return method ? state.enabled[method] : false;
}

