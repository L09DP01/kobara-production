import {createAdminClient} from '@/utils/supabase/admin'
import {cardFee} from '@/lib/stripe-checks'
import {approvedCardAccount,stripeClient,MarketplacePendingError} from '@/lib/server/payments/stripe'
import {getMerchantPaymentMethodState} from '@/lib/server/payments/merchant-payment-methods'
import {getPaymentProviderConfig} from '@/lib/server/payments/gateway'
import {getClientIp,paymentsLimiter} from '@/lib/server/security/rate-limit'

export async function POST(req:Request){
  let stage = 'REQUEST'
  const denied = (code: string, status = 409) => {
    const trace = crypto.randomUUID().slice(0, 12)
    console.warn(JSON.stringify({event:'stripe_checkout_error',stage,code,status,trace}))
    return Response.json({code,trace,error:'Paiement par carte indisponible.'},
      {status,headers:{'Cache-Control':'no-store'}})
  }
  try{
    if(req.headers.get('origin')!==new URL(req.url).origin || !req.headers.get('content-type')?.startsWith('application/json'))return denied('ORIGIN')
    if(!(await paymentsLimiter.limit('stripe:'+getClientIp(req.headers))).success)return denied('RATE_LIMIT',429)
    const {paymentId,method,quote,expected}=await req.json()
    if(typeof paymentId!=='string'||!['card','apple_pay','google_pay'].includes(method))return denied('REQUEST')
    stage = 'CONFIG'
    const {stripe,pk,mode}=stripeClient()
    stage = 'DATABASE'
    const db=createAdminClient()
    const {data:p,error:readError}=await db.from('payments').select('*').eq('id',paymentId).eq('environment',mode)
      .in('provider',['carte','kobara','stripe']).eq('status','pending').is('paypal_order_id',null).maybeSingle()
    if(readError)return denied('DATABASE',503)
    if(!p)return denied('SESSION')
    if(!(Date.parse(p.expires_at)>Date.now()))return denied('EXPIRED',410)
    if(!['USD','HTG'].includes(p.currency))return denied('CURRENCY')
    stage = 'MERCHANT'
    const account=await approvedCardAccount(p.merchant_id)
    const {enabled}=await getMerchantPaymentMethodState(p.merchant_id)
    if(!enabled[method as 'card'|'apple_pay'|'google_pay'])return denied('METHOD')
    const destination=account.mode==='connect'?account.account:null
    if(destination){
      stage = 'CONNECT'
      const connected=await stripe.accounts.retrieve(destination)
      if(!connected.charges_enabled||!connected.payouts_enabled||connected.country!=='US'||connected.capabilities?.transfers!=='active')return denied('CONNECT')
    }
    stage = 'EXCHANGE'
    const rate=p.currency==='USD'?1:(await getPaymentProviderConfig()).paypal_htg_per_usd
    const amount=Math.round(100*(p.stripe_locked?Number(p.amount_usd):Number(p.amount)/rate))
    if(!Number.isSafeInteger(amount)||amount<=0)return denied('EXCHANGE')
    stage = 'AMOUNT'
    const fee=cardFee(amount)
    if(quote===true)return Response.json({pk,amount,mode},{headers:{'Cache-Control':'no-store'}})
    if(expected!==amount)return denied('QUOTE_CHANGED')
    stage = 'LOCK'
    if(!p.stripe_locked){
      const {data:locked}=await db.from('payments').update({
        stripe_locked:true,stripe_destination:destination,provider:'stripe',payment_source:method,payment_method:method,
        amount_usd:amount/100,fee_amount_usd:fee/100,net_amount_usd:(amount-fee)/100
      }).eq('id',paymentId).eq('status','pending').eq('provider',p.provider).eq('stripe_locked',false)
        .is('paypal_order_id',null).select('id').maybeSingle()
      if(!locked)return denied('LOCK')
    }else if(p.stripe_destination!==destination||p.payment_source!==method)return denied('SESSION')
    stage = 'INTENT'
    const pi=p.stripe_intent_id?await stripe.paymentIntents.retrieve(p.stripe_intent_id):
      await stripe.paymentIntents.create({
        amount,currency:'usd',allowed_payment_method_types:['card'],
        metadata:{kobara_id:paymentId,merchant_id:p.merchant_id},
        ...(destination?{transfer_data:{destination},application_fee_amount:fee}:{})
      },{idempotencyKey:'kobara:'+mode+':'+paymentId})
    if(pi.livemode!==(mode==='live')||pi.amount!==amount||pi.currency!=='usd'||pi.metadata.kobara_id!==paymentId)return denied('INTENT')
    stage = 'BIND'
    if(!p.stripe_intent_id){
      const {data:bound}=await db.from('payments').update({stripe_intent_id:pi.id})
        .eq('id',paymentId).eq('stripe_locked',true).eq('status','pending').select('id').single()
      if(!bound)return denied('BIND')
    }
    return Response.json({clientSecret:pi.client_secret,pk,amount,mode},{headers:{'Cache-Control':'no-store'}})
  }catch(error){
    if(error instanceof MarketplacePendingError)return denied('MARKETPLACE')
    if(stage==='AMOUNT' && error instanceof Error && error.message==='Montant insuffisant')return denied('MINIMUM',422)
    return denied(stage,503)
  }
}
