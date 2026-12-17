import {createAdminClient} from '@/utils/supabase/admin'
import {cardFee} from '@/lib/stripe-checks'
import {getRuntimeEnvironmentValue as env} from '@/lib/server/runtime-env'
import {approvedCardAccount,stripeClient} from '@/lib/server/payments/stripe'
import {getMerchantPaymentMethodState} from '@/lib/server/payments/merchant-payment-methods'
import {getPaymentProviderConfig} from '@/lib/server/payments/gateway'
import {getClientIp,paymentsLimiter} from '@/lib/server/security/rate-limit'

export async function POST(req:Request){
  let stage='request'
  const denied=()=>{
    console.warn('stripe_checkout_denied',{stage})
    return Response.json({error:'Paiement par carte indisponible.',stage},{status:409})
  }
  try{
    if(req.headers.get('origin')!==new URL(req.url).origin || !req.headers.get('content-type')?.startsWith('application/json'))return denied()
    if(!(await paymentsLimiter.limit('stripe:'+getClientIp(req.headers))).success)return new Response(null,{status:429})
    const {paymentId,method,quote,expected}=await req.json()
    if(typeof paymentId!=='string'||!['card','apple_pay','google_pay'].includes(method))return denied()
    stage='configuration'
    const {stripe,pk,mode}=stripeClient()
    stage='order'
    const db=createAdminClient()
    const {data:p,error}=await db.from('payments').select('*,merchants(business_name)').eq('id',paymentId).eq('environment',mode)
      .in('provider',['carte','kobara','stripe']).eq('status','pending').is('paypal_order_id',null).maybeSingle()
    if(error){stage='order_lookup';return denied()}
    if(!p || !(Date.parse(p.expires_at)>Date.now()) || !['USD','HTG'].includes(p.currency))return denied()
    if(p.payment_link_id){
      stage='link'
      const {data:link}=await db.from('payment_links').select('expires_at,metadata')
        .eq('id',p.payment_link_id).eq('merchant_id',p.merchant_id).eq('environment',mode).eq('status','active').maybeSingle()
      if(!link||link.metadata?.source==='shopify'||(link.expires_at&&!(Date.parse(link.expires_at)>Date.now())))return denied()
    }
    stage='merchant'
    if(p.checkout_methods&&!p.checkout_methods.includes(method))return denied()
    const account=await approvedCardAccount(p.merchant_id)
    const {enabled}=await getMerchantPaymentMethodState(p.merchant_id)
    if(!enabled[method as 'card'|'apple_pay'|'google_pay'])return denied()
    const destination=account.mode==='connect'?account.account:null
    if(destination){
      const connected=await stripe.accounts.retrieve(destination)
      if(!connected.charges_enabled||!connected.payouts_enabled||connected.country!=='US'||connected.capabilities?.transfers!=='active')return denied()
    }
    stage='amount'
    const rate=p.currency==='USD'?1:p.stripe_locked?p.metadata?.stripe_conversion?.rate:(await getPaymentProviderConfig()).paypal_htg_per_usd
    if(!p.stripe_locked&&!(Number(rate)>0))return denied()
    const amount=Math.round(100*(p.stripe_locked?Number(p.amount_usd):Number(p.amount)/rate))
    const fee=p.stripe_locked?Math.round(Number(p.fee_amount_usd)*100):
      cardFee(amount,Number(env('STRIPE_FEE_BPS')||350),Number(env('STRIPE_FEE_FIXED_CENTS')||80))
    if(!Number.isSafeInteger(amount)||!Number.isSafeInteger(fee)||fee<0||amount<=fee)return denied()
    if(quote===true)return Response.json({pk,amount,merchant:p.merchants?.business_name,reference:p.kobara_reference,
      original:p.amount,currency:p.currency},{headers:{'Cache-Control':'no-store'}})
    if(expected!==amount)return denied()
    stage='lock'
    if(!p.stripe_locked){
      const {data:locked}=await db.from('payments').update({
        stripe_locked:true,stripe_destination:destination,provider:'stripe',payment_source:method,payment_method:method,
        metadata:{...p.metadata,stripe_conversion:{original:p.amount,currency:p.currency,rate,processing_currency:'USD',at:new Date().toISOString()}},
        amount_usd:amount/100,fee_amount_usd:fee/100,net_amount_usd:(amount-fee)/100
      }).eq('id',paymentId).eq('status','pending').eq('provider',p.provider).eq('stripe_locked',false)
        .is('paypal_order_id',null).select('id').maybeSingle()
      if(!locked)return denied()
    }else if(p.stripe_destination!==destination||p.payment_source!==method)return denied()
    stage='intent'
    const pi=p.stripe_intent_id?await stripe.paymentIntents.retrieve(p.stripe_intent_id):
      await stripe.paymentIntents.create({
        amount,currency:'usd',allowed_payment_method_types:['card'],
        metadata:{kobara_id:paymentId,merchant_id:p.merchant_id,kobara_order_id:p.kobara_reference||paymentId,
          kobara_merchant_id:p.merchant_id,kobara_transaction_id:paymentId,payment_link_id:p.payment_link_id||'',
          original_currency:p.currency,original_amount:String(p.amount),processing_mode:account.mode},
        ...(destination?{transfer_data:{destination},application_fee_amount:fee}:{})
      },{idempotencyKey:'kobara:'+mode+':'+paymentId})
    if(pi.livemode!==(mode==='live')||pi.amount!==amount||pi.currency!=='usd'||pi.metadata.kobara_id!==paymentId)return denied()
    if(pi.metadata.merchant_id!==p.merchant_id||!['requires_payment_method','requires_confirmation','requires_action'].includes(pi.status)){
      stage='intent_state';return denied()
    }
    if(!p.stripe_intent_id){
      const {data:bound}=await db.from('payments').update({stripe_intent_id:pi.id})
        .eq('id',paymentId).eq('stripe_locked',true).eq('status','pending').select('id').single()
      if(!bound)return denied()
    }
    return Response.json({clientSecret:pi.client_secret},{headers:{'Cache-Control':'no-store'}})
  }catch{
    return denied()
  }
}
