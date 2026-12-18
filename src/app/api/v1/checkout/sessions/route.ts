import { NextRequest } from 'next/server';
import { createHmac } from 'node:crypto';
import { z } from 'zod';
import { authenticateApiRequest } from '@/lib/server/auth/api-auth';
import { createAdminClient } from '@/utils/supabase/admin';
import { CHECKOUT_METHODS, checkoutOrigin, checkoutMethods, hashCheckoutToken } from '@/lib/checkout-session-security';
import { getMerchantPaymentMethodState } from '@/lib/server/payments/merchant-payment-methods';
import { getRuntimeEnvironmentValue } from '@/lib/server/runtime-env';
import { paymentsLimiter, getClientIp } from '@/lib/server/security/rate-limit';

const input = z.object({
  payment_id: z.string().uuid(), origin: z.string().max(300),
  order_reference: z.string().min(1).max(200),
  payment_methods: z.array(z.enum(CHECKOUT_METHODS)).min(1).max(6),
  widget_id:z.string().uuid().optional(),
}).strict();

// Attach a browser session to an existing server-created payment. No charge is created here.
export async function POST(request: NextRequest) {
  const respond = (body: unknown, status = 200) => Response.json(body, {status, headers:{'Cache-Control':'no-store'}});
  try {
    if (!request.headers.get('authorization')?.startsWith('Bearer kbr_sk_')) return respond({error:'SECRET_KEY_REQUIRED'},401);
    const auth = await authenticateApiRequest(request, {requiredScope:'payments:create',allowSandbox:true});
    if (auth.error || !auth.merchantId || !auth.environment) return respond({error:'UNAUTHORIZED'},401);
    if (!(await paymentsLimiter.limit('session-create:'+getClientIp(request.headers))).success) return respond({error:'RATE_LIMIT'},429);
    const parsed = input.safeParse(await request.json());
    if (!parsed.success) return respond({error:'INVALID_SESSION_REQUEST'},400);
    const body = parsed.data;
    let origin: string;
    try { origin = checkoutOrigin(body.origin); } catch { return respond({error:'INVALID_ORIGIN'},400); }
    const secret = getRuntimeEnvironmentValue('CHECKOUT_SESSION_SECRET');
    if (!secret || secret.length < 32) return respond({error:'SESSION_CONFIGURATION_REQUIRED'},503);
    const db = createAdminClient();
    const {data: allowed, error: originsError} = await db.from('kobara_checkout_origins').select('origin')
      .eq('merchant_id',auth.merchantId).eq('environment',auth.environment).eq('origin',origin).maybeSingle();
    if (originsError || !allowed) return respond({error:'ORIGIN_NOT_AUTHORIZED'},403);
    const {data: payment, error} = await db.from('payments').select('id,status,expires_at,checkout_methods')
      .eq('id',body.payment_id).eq('merchant_id',auth.merchantId).eq('environment',auth.environment).maybeSingle();
    if (error || !payment) return respond({error:'PAYMENT_NOT_FOUND'},404);
    if (payment.status !== 'pending' || !(Date.parse(payment.expires_at)>Date.now())) return respond({error:'PAYMENT_NOT_AVAILABLE'},409);
    const {enabled} = await getMerchantPaymentMethodState(auth.merchantId);
    const methods = checkoutMethods(body.payment_methods,enabled)
      .filter(method => !payment.checkout_methods || payment.checkout_methods.includes(method));
    if (methods.length !== new Set(body.payment_methods).size) return respond({error:'METHOD_NOT_AUTHORIZED'},403);
    if(body.widget_id){
      const {data:widget}=await db.from('kobara_payment_widgets').select('methods').eq('id',body.widget_id)
        .eq('merchant_id',auth.merchantId).eq('environment',auth.environment).eq('active',true).maybeSingle();
      if(!widget||methods.some(method=>!widget.methods.includes(method)))return respond({error:'WIDGET_NOT_AUTHORIZED'},403);
    }
    // Stable scoped token permits a retry without storing its plaintext value.
    const token = createHmac('sha256',secret).update(JSON.stringify([auth.merchantId,auth.environment,payment.id,origin])).digest('base64url');
    const row = {merchant_id:auth.merchantId,payment_id:payment.id,environment:auth.environment,
      origin,token_hash:hashCheckoutToken(token),order_reference:body.order_reference,
      payment_methods:methods,expires_at:payment.expires_at,widget_id:body.widget_id||null};
    const {error: inserted} = await db.from('kobara_checkout_sessions').upsert(row,
      {onConflict:'merchant_id,environment,payment_id,origin',ignoreDuplicates:true});
    if (inserted) return respond({error:'SESSION_STORAGE_UNAVAILABLE'},503);
    const {data: session} = await db.from('kobara_checkout_sessions').select('id,order_reference,payment_methods,expires_at,token_hash,widget_id')
      .eq('merchant_id',auth.merchantId).eq('environment',auth.environment).eq('payment_id',payment.id).eq('origin',origin).single();
    if (!session) return respond({error:'SESSION_STORAGE_UNAVAILABLE'},503);
    if (session.token_hash !== hashCheckoutToken(token) || session.order_reference !== body.order_reference || session.widget_id!==(body.widget_id||null)||
      JSON.stringify(session.payment_methods) !== JSON.stringify(methods)) return respond({error:'SESSION_CONFLICT'},409);
    return respond({data:{id:session.id,client_token:token,payment_id:payment.id,expires_at:session.expires_at}});
  } catch { return respond({error:'SESSION_INITIALIZATION_UNAVAILABLE'},503); }
}
