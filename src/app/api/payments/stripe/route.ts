import {createAdminClient} from '@/utils/supabase/admin'
import {cardFee} from '@/lib/stripe-checks'
import {getRuntimeEnvironmentValue as env} from '@/lib/server/runtime-env'
import {approvedCardAccount,stripeClient,MarketplacePendingError} from '@/lib/server/payments/stripe'
import {getMerchantPaymentMethodState} from '@/lib/server/payments/merchant-payment-methods'
import {getPaymentProviderConfig} from '@/lib/server/payments/gateway'
import {getClientIp,paymentsLimiter} from '@/lib/server/security/rate-limit'
import {authorizedCardOptions} from '@/lib/card-category'
import {checkoutAmountUsd, checkoutExchangeAudit} from '@/lib/checkout-exchange'

export async function POST(req:Request){
  let stage = 'REQUEST'
  const denied = (code: string, status = 409) => {
    const trace = crypto.randomUUID().slice(0, 12)
    console.warn(JSON.stringify({event:'stripe_checkout_error',stage,code,status,trace}))
    const publicCode=['EXPIRED','QUOTE_CHANGED','RATE_LIMIT'].includes(code)?code:'PAYMENT_UNAVAILABLE'
    return Response.json({code:publicCode,error:'Le paiement ne peut pas être effectué pour le moment. Vérifiez votre commande avant de réessayer.'},
      {status,headers:{'Cache-Control':'no-store'}})
  }
  try{
    if(req.headers.get('origin')!==new URL(req.url).origin || !req.headers.get('content-type')?.startsWith('application/json'))return denied('ORIGIN')
    if(!(await paymentsLimiter.limit('stripe:'+getClientIp(req.headers))).success)return denied('RATE_LIMIT',429)
    const {paymentId,method,quote,expected}=await req.json()
    if(typeof paymentId!=='string'||!['card','apple_pay','google_pay','card_group'].includes(method)||method==='card_group'&&quote!==true)return denied('REQUEST')
    stage = 'CONFIG'
    const {stripe,pk,mode}=stripeClient()
    stage = 'DATABASE'
    const db=createAdminClient()
    const {data:p,error:readError}=await db.from('payments').select('*,merchants(business_name)').eq('id',paymentId).eq('environment',mode)
      .in('provider',['carte','kobara','stripe']).eq('status','pending').is('paypal_order_id',null).maybeSingle()
    if(readError)return denied('DATABASE',503)
    if(!p)return denied('SESSION')
    if(!(Date.parse(p.expires_at)>Date.now()))return denied('EXPIRED',410)
    if(!['USD','HTG'].includes(p.currency))return denied('CURRENCY')
    if(p.payment_link_id){
      stage='link'
      const {data:link}=await db.from('payment_links').select('expires_at,metadata')
        .eq('id',p.payment_link_id).eq('merchant_id',p.merchant_id).eq('environment',mode).eq('status','active').maybeSingle()
      if(!link||link.metadata?.source==='shopify'||(link.expires_at&&!(Date.parse(link.expires_at)>Date.now())))return denied('SESSION')
    }
    stage='MERCHANT'
    const account=await approvedCardAccount(p.merchant_id)
    const {enabled}=await getMerchantPaymentMethodState(p.merchant_id)
    const methods=authorizedCardOptions(enabled,p.checkout_methods,p.stripe_locked?p.payment_source:null)
    if(!methods.length||method!=='card_group'&&!methods.includes(method))return denied('METHOD')
    const destination=account.mode==='connect'?account.account:null
    if(destination){
      stage = 'CONNECT'
      const connected=await stripe.accounts.retrieve(destination)
      if(!connected.charges_enabled||!connected.payouts_enabled||connected.country!=='US'||connected.capabilities?.transfers!=='active')return denied('CONNECT')
    }
    stage='EXCHANGE'
    const rate=p.currency==='USD'?1:p.checkout_fx?.htg_per_usd??(p.stripe_locked?p.metadata?.stripe_conversion?.rate:(await getPaymentProviderConfig()).paypal_htg_per_usd)
    if(!p.stripe_locked&&!(Number(rate)>0))return denied('EXCHANGE')
    const amount=Math.round(100*checkoutAmountUsd(p,Number(rate)))
    stage='AMOUNT'
    const fee=p.stripe_locked?Math.round(Number(p.fee_amount_usd)*100):
      cardFee(amount,Number(env('STRIPE_FEE_BPS')||350),Number(env('STRIPE_FEE_FIXED_CENTS')||80))
    if(!Number.isSafeInteger(amount)||!Number.isSafeInteger(fee)||fee<0||amount<=fee)return denied('AMOUNT')
    if(quote===true)return Response.json({pk,amount,methods,merchant:p.merchants?.business_name,reference:p.kobara_reference,
      original:p.amount,currency:p.currency,exchange_rate:checkoutExchangeAudit(p,'USD')},{headers:{'Cache-Control':'no-store'}})
    if(expected!==amount)return denied('QUOTE_CHANGED')
    stage='LOCK'
    if(!p.stripe_locked){
      const {data:locked}=await db.from('payments').update({
        stripe_locked:true,stripe_destination:destination,provider:'stripe',payment_source:method,payment_method:method,
        metadata:{...p.metadata,stripe_conversion:{original:p.amount,currency:p.currency,rate,processing_currency:'USD',at:p.checkout_fx?.locked_at??new Date().toISOString()}},
        amount_usd:amount/100,fee_amount_usd:fee/100,net_amount_usd:(amount-fee)/100
      }).eq('id',paymentId).eq('status','pending').eq('provider',p.provider).eq('stripe_locked',false)
        .is('paypal_order_id',null).select('id').maybeSingle()
      if(!locked)return denied('LOCK')
    }else if(p.stripe_destination!==destination||p.payment_source!==method)return denied('SESSION')
    stage = 'INTENT'
    const pi=p.stripe_intent_id?await stripe.paymentIntents.retrieve(p.stripe_intent_id):
      await stripe.paymentIntents.create({
        amount,currency:'usd',allowed_payment_method_types:['card'],
        metadata:{kobara_id:paymentId,merchant_id:p.merchant_id,kobara_order_id:p.kobara_reference||paymentId,
          kobara_merchant_id:p.merchant_id,kobara_transaction_id:paymentId,payment_link_id:p.payment_link_id||'',
          original_currency:p.currency,original_amount:String(p.amount),processing_mode:account.mode},
        ...(destination?{transfer_data:{destination},application_fee_amount:fee}:{})
      },{idempotencyKey:'kobara:'+mode+':'+paymentId})
    if(pi.livemode!==(mode==='live')||pi.amount!==amount||pi.currency!=='usd'||pi.metadata.kobara_id!==paymentId)return denied('INTENT')
    if(pi.metadata.merchant_id!==p.merchant_id||!['requires_payment_method','requires_confirmation','requires_action'].includes(pi.status)){
      stage='intent_state';return denied('INTENT')
    }
    stage='BIND'
    if(!p.stripe_intent_id){
      const {data:bound}=await db.from('payments').update({stripe_intent_id:pi.id})
        .eq('id',paymentId).eq('stripe_locked',true).eq('status','pending').select('id').single()
      if(!bound)return denied('BIND')
    }
    return Response.json({clientSecret:pi.client_secret},{headers:{'Cache-Control':'no-store'}})
  }catch(error){
    if(error instanceof MarketplacePendingError)return denied('MARKETPLACE')
    if(stage==='AMOUNT' && error instanceof Error && error.message==='Montant insuffisant')return denied('MINIMUM',422)
    return denied(stage,503)
  }
}
