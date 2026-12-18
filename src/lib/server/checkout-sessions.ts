import 'server-only';
import { createAdminClient } from '@/utils/supabase/admin';
import { verifyCheckoutToken, checkoutStatus, checkoutMethods } from '@/lib/checkout-session-security';
import { getMerchantPaymentMethodState } from '@/lib/server/payments/merchant-payment-methods';
import { paymentsLimiter, getClientIp } from '@/lib/server/security/rate-limit';

export async function readCheckoutSession(request: Request, id: string, frame = false) {
  const origin = request.headers.get('origin');
  const token = request.headers.get('authorization')?.replace(/^Bearer /, '') || '';
  if (!origin || !/^[a-f0-9-]{36}$/.test(id) || token.length !== 43) return null;
  if (!(await paymentsLimiter.limit('session:' + getClientIp(request.headers))).success) return null;
  const db = createAdminClient();
  if (frame && origin !== new URL(request.url).origin) return null;
  const { data: session, error } = await db.from('kobara_checkout_sessions').select('*')
    .eq('id', id).maybeSingle();
  if (error || !session || !verifyCheckoutToken(token, session.token_hash)) return null;
  if (!frame && session.origin !== origin) return null;
  const {data: authorized}=await db.from('kobara_checkout_origins').select('origin')
    .eq('merchant_id',session.merchant_id).eq('environment',session.environment).eq('origin',session.origin).maybeSingle();
  if(!authorized)return null;
  const { data: payment } = await db.from('payments')
    .select('id,merchant_id,environment,amount,currency,status,expires_at,kobara_reference')
    .eq('id', session.payment_id).eq('merchant_id', session.merchant_id)
    .eq('environment', session.environment).maybeSingle();
  if (!payment) return null;
  const state = await getMerchantPaymentMethodState(session.merchant_id);
  const {data: merchant}=await db.from('merchants').select('status,kyc_status,account_access')
    .eq('id',session.merchant_id).maybeSingle();
  const canStart=merchant?.status==='active'&&merchant.kyc_status==='approved'&&
    !['suspended','permanently_closed'].includes(merchant.account_access||'');
  let widget=null;
  if(session.widget_id){
    const {data}=await db.from('kobara_payment_widgets').select('id,name,methods,appearance')
      .eq('id',session.widget_id).eq('merchant_id',session.merchant_id).eq('environment',session.environment).eq('active',true).maybeSingle();
    widget=data;
  }
  const expiresAt = new Date(Math.min(Date.parse(session.expires_at), Date.parse(payment.expires_at))).toISOString();
  return {
    id: session.id, payment_id: payment.id, order_reference: session.order_reference,parent_origin:session.origin,
    amount: payment.amount, currency: payment.currency, environment: payment.environment,
    status: checkoutStatus(payment.status, expiresAt), expires_at: expiresAt,
    widget,
    payment_methods: checkoutMethods(!canStart||session.widget_id&&!widget?[]:widget?widget.methods:session.payment_methods, state.enabled)
      .filter(method=>session.payment_methods.includes(method)),
  };
}

export function sessionResponse(request: Request, data: unknown, status = 200) {
  return Response.json(data, { status, headers: {
    'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': request.headers.get('origin') || 'null',
    'Vary': 'Origin', 'X-Content-Type-Options': 'nosniff',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type',
  } });
}
