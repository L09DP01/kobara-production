import Stripe from 'stripe'
import {matchesPayment,verifyStripeEvent} from '@/lib/stripe-checks'
import {createAdminClient} from '@/utils/supabase/admin'
import {stripeClient} from '@/lib/server/payments/stripe'
import {onPaymentSucceeded} from '@/lib/server/payments/on-payment-succeeded'
import {withSettlementAuditMetadata} from '@/lib/payment-settlement'

export async function POST(req:Request){
  const {stripe,mode,signing}=stripeClient()
  let event:Stripe.Event
  try{
    event=await verifyStripeEvent(stripe,await req.text(),req.headers.get('stripe-signature')||'',signing,mode)
  }catch{return new Response(null,{status:400})}
  if(event.type!=='payment_intent.succeeded')return new Response(null,{status:204})
  const pi=event.data.object
  if(!pi.metadata.kobara_id)return new Response(null,{status:204})
  const db=createAdminClient()
  const {data:p,error}=await db.from('payments').select('*').eq('id',pi.metadata.kobara_id)
    .eq('merchant_id',pi.metadata.merchant_id).eq('stripe_intent_id',pi.id).eq('environment',mode)
    .eq('stripe_locked',true).eq('provider','stripe').single()
  if(error||!p)return new Response(null,{status:503})
  if(!matchesPayment(pi,p))return new Response(null,{status:400})
  if(p.status==='succeeded')return new Response(null,{status:204})
  if(p.status!=='pending'){
    console.error('Stripe reconciliation required',{paymentId:p.id,eventId:event.id})
    return new Response(null,{status:409})
  }
  const {data:paid,error:failed}=await db.from('payments').update({
    status:'succeeded',paid_at:new Date(event.created*1000).toISOString(),currency:'USD',
    amount:p.amount_usd,fee_amount:p.fee_amount_usd,net_amount:p.net_amount_usd,
    metadata:{...withSettlementAuditMetadata(p,'USD'),payment_processor:'stripe',stripe_intent_id:pi.id}
  }).eq('id',p.id).eq('stripe_intent_id',pi.id).eq('status','pending').select('id').maybeSingle()
  if(failed)return new Response(null,{status:503})
  if(paid&&mode==='live')await onPaymentSucceeded(p.id)
  return new Response(null,{status:204})
}
