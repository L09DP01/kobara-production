import {createAdminClient} from '@/utils/supabase/admin'
import {cardFee} from '@/lib/stripe-checks'
import {approvedCardAccount,stripeClient} from '@/lib/server/payments/stripe'
import {getMerchantPaymentMethodState} from '@/lib/server/payments/merchant-payment-methods'
import {getPaymentProviderConfig} from '@/lib/server/payments/gateway'
import {getClientIp,paymentsLimiter} from '@/lib/server/security/rate-limit'

export async function POST(req:Request){
  const denied=()=>Response.json({error:'Paiement par carte indisponible.'},{status:409})
  try{
    if(req.headers.get('origin')!==new URL(req.url).origin || !req.headers.get('content-type')?.startsWith('application/json'))return denied()
    if(!(await paymentsLimiter.limit('stripe:'+getClientIp(req.headers))).success)return new Response(null,{status:429})
    const {paymentId,method,quote,expected}=await req.json()
    if(typeof paymentId!=='string'||!['card','apple_pay','google_pay'].includes(method))return denied()
    const {stripe,pk,mode}=stripeClient()
    const db=createAdminClient()
    const {data:p}=await db.from('payments').select('*').eq('id',paymentId).eq('environment',mode)
      .in('provider',['carte','kobara','stripe']).eq('status','pending').is('paypal_order_id',null).single()
    if(!p || !(Date.parse(p.expires_at)>Date.now()) || !['USD','HTG'].includes(p.currency))return denied()
    const account=await approvedCardAccount(p.merchant_id)
    const {enabled}=await getMerchantPaymentMethodState(p.merchant_id)
    if(!enabled[method as 'card'|'apple_pay'|'google_pay'])return denied()
    const destination=account.mode==='connect'?account.account:null
    if(destination){
      const connected=await stripe.accounts.retrieve(destination)
      if(!connected.charges_enabled||!connected.payouts_enabled||connected.country!=='US'||connected.capabilities?.transfers!=='active')return denied()
    }
    const rate=p.currency==='USD'?1:(await getPaymentProviderConfig()).paypal_htg_per_usd
    const amount=Math.round(100*(p.stripe_locked?Number(p.amount_usd):Number(p.amount)/rate))
    const fee=cardFee(amount)
    if(quote===true)return Response.json({pk,amount,mode},{headers:{'Cache-Control':'no-store'}})
    if(expected!==amount)return denied()
    if(!p.stripe_locked){
      const {data:locked}=await db.from('payments').update({
        stripe_locked:true,stripe_destination:destination,provider:'stripe',payment_source:method,payment_method:method,
        amount_usd:amount/100,fee_amount_usd:fee/100,net_amount_usd:(amount-fee)/100
      }).eq('id',paymentId).eq('status','pending').eq('provider',p.provider).eq('stripe_locked',false)
        .is('paypal_order_id',null).select('id').maybeSingle()
      if(!locked)return denied()
    }else if(p.stripe_destination!==destination||p.payment_source!==method)return denied()
    const pi=p.stripe_intent_id?await stripe.paymentIntents.retrieve(p.stripe_intent_id):
      await stripe.paymentIntents.create({
        amount,currency:'usd',allowed_payment_method_types:['card'],
        metadata:{kobara_id:paymentId,merchant_id:p.merchant_id},
        ...(destination?{transfer_data:{destination},application_fee_amount:fee}:{})
      },{idempotencyKey:'kobara:'+mode+':'+paymentId})
    if(pi.livemode!==(mode==='live')||pi.amount!==amount||pi.currency!=='usd'||pi.metadata.kobara_id!==paymentId)return denied()
    if(!p.stripe_intent_id){
      const {data:bound}=await db.from('payments').update({stripe_intent_id:pi.id})
        .eq('id',paymentId).eq('stripe_locked',true).eq('status','pending').select('id').single()
      if(!bound)return denied()
    }
    return Response.json({clientSecret:pi.client_secret,pk,amount,mode},{headers:{'Cache-Control':'no-store'}})
  }catch{
    return denied()
  }
}
