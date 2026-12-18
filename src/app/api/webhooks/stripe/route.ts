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
  if(event.type==='refund.created'||event.type==='refund.updated'||event.type==='refund.failed'||
    event.type==='charge.refunded'||event.type==='charge.dispute.created'||event.type==='charge.dispute.updated'||
    event.type==='charge.dispute.closed'||event.type==='payment_intent.processing'||event.type==='payment_intent.canceled'||
    event.type==='payment_intent.payment_failed'||event.type==='payment_intent.succeeded'){
    const obj=event.data.object
    const ref=obj.object==='payment_intent'?obj.id:obj.payment_intent
    const intent=typeof ref==='string'?ref:ref?.id
    if(!intent)return new Response(null,{status:204})
    const {error}=await createAdminClient().from('kobara_stripe_events').insert({
      event_id:event.id,environment:mode,event_type:event.type,object_id:obj.id,intent_id:intent,
      amount_minor:obj.object==='charge'?obj.amount_refunded:obj.amount,currency:obj.currency,
      occurred_at:new Date(event.created*1000).toISOString()
    })
    if(error&&error.code!=='23505')return new Response(null,{status:503})
    if(obj.object!=='payment_intent'){
      const db=createAdminClient()
      const {data:payment,error:lookup}=await db.from('payments').select('*')
        .eq('environment',mode).eq('stripe_intent_id',intent).eq('stripe_locked',true).eq('provider','stripe').maybeSingle()
      if(lookup)return new Response(null,{status:503})
      if(!payment)return new Response(null,{status:204})
      if(!['succeeded','refunded'].includes(payment.status))return new Response(null,{status:503})
      try{
        const pi=await stripe.paymentIntents.retrieve(intent)
        if(pi.livemode!==(mode==='live')||pi.metadata.kobara_id!==payment.id||
          pi.metadata.merchant_id!==payment.merchant_id||!matchesPayment(pi,payment)){
          return new Response(null,{status:400})
        }
        let refunded=0,disputed=0,lost=0
        for await(const refund of stripe.refunds.list({payment_intent:intent,limit:100})){
          if(refund.currency!=='usd')throw Error()
          if(refund.status==='succeeded')refunded+=refund.amount
        }
        for await(const dispute of stripe.disputes.list({payment_intent:intent,limit:100})){
          if(dispute.currency!=='usd')throw Error()
          if(dispute.status==='lost')lost+=dispute.amount
          else if(['needs_response','under_review'].includes(dispute.status))disputed+=dispute.amount
          else if(!['won','prevented','warning_closed','warning_needs_response','warning_under_review'].includes(dispute.status))throw Error()
        }
        const {error:failed}=await db.rpc('reconcile_stripe_adjustment',{
          p_payment:payment.id,p_revision:payment.stripe_adjustment_version,p_event:event.id,
          p_refunded:refunded,p_disputed:disputed,p_lost:lost
        })
        if(failed)throw Error()
      }catch{
        console.error('Stripe adjustment reconciliation failed',{eventId:event.id})
        return new Response(null,{status:503})
      }
    }
  }
  if(event.type==='payment_intent.payment_failed'){
    const intent=event.data.object
    if(!intent.metadata.kobara_id||!intent.metadata.merchant_id)return new Response(null,{status:204})
    const db=createAdminClient()
    const {data:payment,error}=await db.from('payments').select('metadata')
      .eq('id',intent.metadata.kobara_id).eq('merchant_id',intent.metadata.merchant_id)
      .eq('stripe_intent_id',intent.id).eq('environment',mode).eq('provider','stripe')
      .eq('stripe_locked',true).eq('status','pending').maybeSingle()
    if(error)return new Response(null,{status:503})
    if(payment){
      const {error:saveError}=await db.from('payments').update({
        metadata:{...payment.metadata,stripe_attempt_refused:true}
      }).eq('id',intent.metadata.kobara_id).eq('stripe_intent_id',intent.id)
        .eq('environment',mode).eq('status','pending')
      if(saveError)return new Response(null,{status:503})
    }
    return new Response(null,{status:204})
  }
  if(event.type!=='payment_intent.succeeded')return new Response(null,{status:204})
  const pi=event.data.object
  if(!pi.metadata.kobara_id)return new Response(null,{status:204})
  const db=createAdminClient()
  const {data:p,error}=await db.from('payments').select('*').eq('id',pi.metadata.kobara_id)
    .eq('merchant_id',pi.metadata.merchant_id).eq('stripe_intent_id',pi.id).eq('environment',mode)
    .eq('stripe_locked',true).eq('provider','stripe').single()
  if(error||!p)return new Response(null,{status:503})
  if(!matchesPayment(pi,p))return new Response(null,{status:400})
  if(p.status==='succeeded'||p.status==='refunded')return new Response(null,{status:204})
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
